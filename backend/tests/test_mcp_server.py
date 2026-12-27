import asyncio
from datetime import datetime
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.core.security import create_access_token
from backend.mcp_server import (
    _mcp_auth_user_id,
    _mcp_service_caller,
    get_budgets_status,
    get_monthly_financial_summary,
    list_savings_goals,
    mcp,
    search_transactions,
)

SAMPLE_UID = "65f1234567890abcdef12345"
OTHER_UID = "65f1234567890abcdef99999"


def test_mcp_tool_registry_and_read_only_annotations():
    async def _check():
        tools = await mcp.list_tools()
        names = {t.name for t in tools}
        assert names == {
            "search_transactions",
            "get_monthly_financial_summary",
            "get_budgets_status",
            "list_savings_goals",
        }
        for tool in tools:
            assert tool.description and len(tool.description.strip()) > 30
            assert tool.annotations is not None
            assert tool.annotations.readOnlyHint is True
            assert tool.annotations.destructiveHint is False

    asyncio.run(_check())


def test_mcp_tools_reuse_services_and_enforce_validation():
    async def _run():
        with patch("backend.mcp_server.ensure_db_initialized", new=AsyncMock()), \
             patch("backend.app.modules.transactions.service.TransactionService.list_transactions", new=AsyncMock(return_value={
                 "total": 1,
                 "transactions": [{
                     "id": "tx1",
                     "date": datetime(2026, 12, 1, 10, 0),
                     "description": "Coffee",
                     "category": "Food & Dining",
                     "account": "Checking Account",
                     "amount": -150.0,
                 }],
             })) as mock_list, \
             patch("backend.app.modules.transactions.service.TransactionService.get_monthly_summary", new=AsyncMock(return_value={
                 "totalIncome": 50000.0, "totalExpenses": 12000.0, "netBalance": 38000.0
             })), \
             patch("backend.app.modules.transactions.service.TransactionService.get_current_month_category_distribution", new=AsyncMock(return_value=[
                 {"category": "Food & Dining", "totalAmount": -4500.0}
             ])), \
             patch("backend.app.modules.budgets.service.BudgetService.get_budgets_with_spent", new=AsyncMock(return_value=[
                 {"category": "Food & Dining", "budget_amount": 5000.0, "spent_amount": 4500.0, "alert_threshold": 80.0}
             ])), \
             patch("backend.app.modules.goals.service.GoalService.list_goals", new=AsyncMock(return_value=[
                 {"id": "g1", "name": "Emergency Fund", "target_amount": 50000.0, "current_amount": 20000.0, "deadline": None, "progress_pct": 40.0}
             ])):
            tx_res = await search_transactions(user_id=SAMPLE_UID, limit=999)
            assert tx_res["total"] == 1
            assert tx_res["limit"] == 50  # clamped
            assert tx_res["transactions"][0]["type"] == "expense"
            assert mock_list.await_args.kwargs["limit"] == 50

            sum_res = await get_monthly_financial_summary(user_id=SAMPLE_UID, month=12, year=2026)
            assert sum_res["summary"]["netBalance"] == 38000.0

            bud_res = await get_budgets_status(user_id=SAMPLE_UID, month=12, year=2026)
            assert bud_res["budgets"][0]["status"] == "warning"
            assert bud_res["budgets"][0]["remaining_amount"] == 500.0

            goal_res = await list_savings_goals(user_id=SAMPLE_UID)
            assert goal_res["count"] == 1

            # Invalid ObjectId rejected
            try:
                await list_savings_goals(user_id="not_an_object_id")
                assert False, "Expected ValueError for invalid ObjectId"
            except ValueError:
                pass

    asyncio.run(_run())


def test_mcp_tenant_isolation_for_jwt_caller():
    async def _run():
        tok_uid = _mcp_auth_user_id.set(SAMPLE_UID)
        tok_svc = _mcp_service_caller.set(False)
        try:
            with patch("backend.mcp_server.ensure_db_initialized", new=AsyncMock()):
                try:
                    await list_savings_goals(user_id=OTHER_UID)
                    assert False, "JWT user must not read another user's goals"
                except ValueError as exc:
                    assert "Forbidden" in str(exc)
        finally:
            _mcp_auth_user_id.reset(tok_uid)
            _mcp_service_caller.reset(tok_svc)

    asyncio.run(_run())


def test_fastapi_mcp_mount_auth_and_rest_isolation():
    with patch("backend.app.init_db", new=AsyncMock()), patch("backend.app.init_firebase"):
        from backend.main import app

        list_payload = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}
        headers = {"Accept": "application/json, text/event-stream"}

        with TestClient(app) as client:
            # Existing REST route still works untouched
            hello = client.get("/api/hello")
            assert hello.status_code == 200

            # In production mode, unauthenticated /mcp is rejected with 401
            with patch.object(settings, "ENVIRONMENT", "production"), patch.object(settings, "MCP_API_KEY", ""):
                unauth = client.post("/mcp", json=list_payload, headers=headers)
                assert unauth.status_code == 401

                # Valid user JWT succeeds
                jwt_token = create_access_token({"sub": SAMPLE_UID})
                authed = client.post(
                    "/mcp",
                    json=list_payload,
                    headers={**headers, "Authorization": f"Bearer {jwt_token}"},
                )
                assert authed.status_code == 200
                body = authed.json()
                assert len(body["result"]["tools"]) == 4

            # Service API key works on /mcp/ too
            with patch.object(settings, "ENVIRONMENT", "production"), patch.object(settings, "MCP_API_KEY", "prod-secret-mcp-key"):
                svc_resp = client.post(
                    "/mcp/",
                    json=list_payload,
                    headers={**headers, "X-MCP-API-Key": "prod-secret-mcp-key"},
                )
                assert svc_resp.status_code == 200


def test_ai_mcp_chat_service_and_router():
    from backend.app.modules.ai.service import AIService
    from backend.app.core.security import get_current_user

    async def _run():
        service = AIService()
        with patch("backend.mcp_server.ensure_db_initialized", new=AsyncMock()), \
             patch("backend.app.modules.budgets.service.BudgetService.get_budgets_with_spent", new=AsyncMock(return_value=[
                 {"category": "Food & Dining", "budget_amount": 5000.0, "spent_amount": 3200.0, "alert_threshold": 80.0}
             ])):
            # Force fallback path (no Gemini API key needed in CI)
            with patch.object(settings, "GEMINI_API_KEY", ""):
                res = await service.chat_with_mcp(SAMPLE_UID, "check my budget status")
                assert res["mcp_connected"] is True
                assert res["tool_called"] == "get_budgets_status"
                assert res["tool_result"]["budgets"][0]["category"] == "Food & Dining"

    asyncio.run(_run())

    with patch("backend.app.init_db", new=AsyncMock()), patch("backend.app.init_firebase"):
        from backend.main import app

        app.dependency_overrides[get_current_user] = lambda: SAMPLE_UID
        try:
            client = TestClient(app)
            with patch("backend.app.modules.ai.service.AIService.chat_with_mcp", new=AsyncMock(return_value={
                     "message": "Found 1 goal.",
                     "mcp_connected": True,
                     "tool_called": "list_savings_goals",
                     "tool_result": {"count": 1, "goals": [{"id": "g1", "name": "Emergency Fund"}]},
                 })):
                resp = client.post("/api/ai/mcp-chat", json={"prompt": "show savings goals"})
                assert resp.status_code == 200
                payload = resp.json()
                assert payload["success"] is True
                assert payload["data"]["mcp_connected"] is True
                assert payload["data"]["tool_called"] == "list_savings_goals"
        finally:
            app.dependency_overrides.clear()

