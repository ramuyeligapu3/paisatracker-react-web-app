"""
Production Model Context Protocol (MCP) Server for PaisaTracker.

Exposes strictly read-only financial query & analytics operations via FastMCP,
reusing existing Beanie/MongoDB services and repositories without duplicating queries.

Transports supported:
1. Mounted into FastAPI at `/mcp` via `mcp.streamable_http_app()` (protected by JWT / MCP API Key).
2. Standalone `stdio` or MCP Inspector (`mcp dev backend/mcp_server.py`).
"""

import asyncio
from contextlib import asynccontextmanager
import contextvars
from datetime import datetime
import hmac
import logging
from pathlib import Path
import sys
from typing import Any, Dict, Optional

_REPO_ROOT = str(Path(__file__).resolve().parent.parent)
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from bson import ObjectId
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from backend.app.core.config import settings
from backend.app.core.database import client as mongo_client, init_db
from backend.app.core.exceptions import AppException
from backend.app.core.security import verify_token
from backend.app.models.models import TransactionModel
from backend.app.modules.budgets.repository import BudgetRepository
from backend.app.modules.budgets.service import BudgetService
from backend.app.modules.goals.repository import GoalRepository
from backend.app.modules.goals.service import GoalService
from backend.app.modules.transactions.repository import TransactionRepository
from backend.app.modules.transactions.service import TransactionService

logger = logging.getLogger("uvicorn.error")

# Per-request auth context populated by HTTP auth middleware (or defaults on stdio)
_mcp_auth_user_id: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar(
    "_mcp_auth_user_id", default=None
)
_mcp_service_caller: contextvars.ContextVar[bool] = contextvars.ContextVar(
    "_mcp_service_caller", default=True
)

_db_initialized = False
_db_init_lock: Optional[asyncio.Lock] = None

READ_ONLY_ANNOTATIONS = ToolAnnotations(
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)


async def ensure_db_initialized() -> None:
    """
    Initializes Beanie ODM idempotently if not already initialized by FastAPI lifespan
    (e.g., when running standalone via `stdio` or `mcp dev backend/mcp_server.py`).
    """
    global _db_initialized, _db_init_lock
    if _db_initialized or getattr(TransactionModel, "_motor_collection", None) is not None:
        _db_initialized = True
        return
    if _db_init_lock is None:
        _db_init_lock = asyncio.Lock()
    async with _db_init_lock:
        if _db_initialized or getattr(TransactionModel, "_motor_collection", None) is not None:
            _db_initialized = True
            return
        await init_db()
        _db_initialized = True


mcp = FastMCP(
    name="PaisaTracker",
    instructions=(
        "Read-only personal finance MCP server for PaisaTracker. "
        "Use these tools to inspect user transactions, monthly spending summaries, "
        "category budgets, and savings goals."
    ),
    streamable_http_path="/",
    stateless_http=True,
    json_response=True,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)


# ── Helpers: Tenant Isolation & Input Validation ──────────────────────────────

def _resolve_scoped_user_id(requested_user_id: Optional[str]) -> str:
    """
    Enforces multi-tenant access control and validates ObjectId syntax:
    - If authenticated via User JWT over HTTP, caller can only read their own `user_id`.
    - If authenticated via `MCP_API_KEY` or standalone `stdio`, caller must provide a valid `user_id`.
    """
    auth_uid = _mcp_auth_user_id.get()
    is_service = _mcp_service_caller.get()

    if auth_uid and not is_service:
        if requested_user_id and requested_user_id.strip() != auth_uid:
            raise ValueError("Forbidden: cannot query financial records belonging to another user.")
        target_uid = auth_uid
    else:
        target_uid = (requested_user_id or "").strip()

    if not target_uid:
        raise ValueError("user_id is required.")
    if not ObjectId.is_valid(target_uid):
        raise ValueError("Invalid user_id format. Expected a 24-character MongoDB ObjectId.")
    return target_uid


def _parse_optional_iso_date(value: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not value or not value.strip():
        return None
    raw = value.strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(raw)
        if end_of_day and len(value.strip()) <= 10:
            dt = dt.replace(hour=23, minute=59, second=59, microsecond=999999)
        return dt
    except ValueError as exc:
        raise ValueError(f"Invalid date '{value}'. Expected YYYY-MM-DD or ISO-8601 format.") from exc


def _validate_month_year(month: Optional[int], year: Optional[int]) -> tuple[int, int]:
    now = datetime.now()
    m = month if month is not None else now.month
    y = year if year is not None else now.year
    if m < 1 or m > 12:
        raise ValueError("month must be between 1 and 12.")
    if y < 2000 or y > 2100:
        raise ValueError("year must be between 2000 and 2100.")
    return m, y


# ── Read-Only MCP Tools Reusing Existing Service Layer ────────────────────────

@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
async def search_transactions(
    user_id: Optional[str] = None,
    search: str = "",
    category: str = "",
    account: str = "",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """
    Search and filter a user's financial transactions (read-only).

    Use this tool when the user asks to view recent expenses/income, search by description,
    or filter transactions by category, wallet/account, or date range.

    Args:
        user_id: User's 24-char MongoDB ObjectId (auto-filled when using User JWT over HTTP).
        search: Case-insensitive substring match against transaction description.
        category: Optional exact category filter (e.g., "Food & Dining", "Groceries").
        account: Optional account filter (e.g., "Checking Account", "Credit Card").
        start_date: Optional inclusive start date in YYYY-MM-DD format.
        end_date: Optional inclusive end date in YYYY-MM-DD format.
        page: 1-based pagination page index (default: 1).
        limit: Number of records per page, clamped between 1 and 50 (default: 20).
    """
    await ensure_db_initialized()
    uid = _resolve_scoped_user_id(user_id)
    start_dt = _parse_optional_iso_date(start_date, end_of_day=False)
    end_dt = _parse_optional_iso_date(end_date, end_of_day=True)
    safe_page = max(1, page)
    safe_limit = max(1, min(50, limit))

    service = TransactionService(TransactionRepository())
    data = await service.list_transactions(
        user_id=uid,
        search=(search or "").strip()[:100],
        category=(category or "").strip()[:60],
        account=(account or "").strip()[:60],
        start_date=start_dt,
        end_date=end_dt,
        page=safe_page,
        limit=safe_limit,
    )

    serialized_txs = [
        {
            "id": tx["id"],
            "date": tx["date"].isoformat() if isinstance(tx["date"], datetime) else str(tx["date"]),
            "description": tx.get("description") or "",
            "category": tx.get("category") or "Other",
            "account": tx.get("account") or "",
            "amount": float(tx.get("amount") or 0.0),
            "type": "expense" if (tx.get("amount") or 0.0) < 0 else "income",
        }
        for tx in data.get("transactions", [])
    ]

    return {
        "user_id": uid,
        "page": safe_page,
        "limit": safe_limit,
        "total": data.get("total", 0),
        "transactions": serialized_txs,
    }


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
async def get_monthly_financial_summary(
    user_id: Optional[str] = None,
    month: Optional[int] = None,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Retrieve aggregated monthly income, expenses, net balance, month-over-month % changes,
    and category-level spending distribution (read-only).

    Use this tool when the user asks how much they earned or spent in a month,
    what their top spending categories are, or how spending compares to the prior month.

    Args:
        user_id: User's 24-char MongoDB ObjectId (auto-filled when using User JWT over HTTP).
        month: Calendar month (1-12). Defaults to the current month.
        year: 4-digit year (e.g., 2026). Defaults to the current year.
    """
    await ensure_db_initialized()
    uid = _resolve_scoped_user_id(user_id)
    target_month, target_year = _validate_month_year(month, year)

    service = TransactionService(TransactionRepository())
    summary = await service.get_monthly_summary(uid, target_month, target_year)
    categories = await service.get_current_month_category_distribution(uid, target_month, target_year)

    return {
        "user_id": uid,
        "month": target_month,
        "year": target_year,
        "summary": summary,
        "category_distribution": categories or [],
    }


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
async def get_budgets_status(
    user_id: Optional[str] = None,
    month: Optional[int] = None,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Retrieve monthly category budgets compared against actual spending and alert thresholds (read-only).

    Use this tool when the user asks whether they are within budget, how much budget
    remains for categories like Food or Shopping, or which categories exceeded their limits.

    Args:
        user_id: User's 24-char MongoDB ObjectId (auto-filled when using User JWT over HTTP).
        month: Calendar month (1-12). Defaults to the current month.
        year: 4-digit year (e.g., 2026). Defaults to the current year.
    """
    await ensure_db_initialized()
    uid = _resolve_scoped_user_id(user_id)
    target_month, target_year = _validate_month_year(month, year)

    service = BudgetService(BudgetRepository(), TransactionRepository())
    items = await service.get_budgets_with_spent(uid, target_month, target_year)

    enriched = []
    for item in items:
        limit_amt = float(item.get("budget_amount") or 0.0)
        spent_amt = float(item.get("spent_amount") or 0.0)
        threshold = float(item.get("alert_threshold") or 80.0)
        pct_used = round((spent_amt / limit_amt) * 100, 1) if limit_amt > 0 else 0.0
        status = "exceeded" if (limit_amt > 0 and spent_amt > limit_amt) else (
            "warning" if pct_used >= threshold else "ok"
        )
        enriched.append({
            **item,
            "remaining_amount": round(limit_amt - spent_amt, 2),
            "percent_used": pct_used,
            "status": status,
        })

    return {
        "user_id": uid,
        "month": target_month,
        "year": target_year,
        "count": len(enriched),
        "budgets": enriched,
    }


@mcp.tool(annotations=READ_ONLY_ANNOTATIONS)
async def list_savings_goals(user_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Retrieve all savings goals with target amounts, current saved amounts, deadlines,
    and completion percentages (read-only).

    Use this tool when the user asks about their savings targets, progress toward
    a financial goal, or remaining amounts needed.

    Args:
        user_id: User's 24-char MongoDB ObjectId (auto-filled when using User JWT over HTTP).
    """
    await ensure_db_initialized()
    uid = _resolve_scoped_user_id(user_id)

    service = GoalService(GoalRepository())
    goals = await service.list_goals(uid)

    return {
        "user_id": uid,
        "count": len(goals),
        "goals": goals,
    }


# ── Production HTTP Auth & ASGI Wrapper ───────────────────────────────────────

class MCPAuthMiddleware:
    """
    ASGI authentication middleware protecting `/mcp` over HTTP.
    - Accepts `Authorization: Bearer <JWT>` (scoped strictly to that user's `user_id`)
      OR `X-MCP-API-Key: <MCP_API_KEY>` / `Authorization: Bearer <MCP_API_KEY>` (service access).
    - Requires valid auth whenever `ENVIRONMENT=production` or `MCP_API_KEY` is configured.
    - Allows unauthenticated local inspection in `development` when `MCP_API_KEY` is unset.
    """

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        auth_header = headers.get("authorization", "")
        api_key_header = headers.get("x-mcp-api-key", "").strip()
        bearer_token = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""

        configured_api_key = (settings.MCP_API_KEY or "").strip()
        candidate_key = api_key_header or bearer_token

        tok_uid = _mcp_auth_user_id.set(None)
        tok_svc = _mcp_service_caller.set(False)

        try:
            # 1. Service-level MCP API Key
            if configured_api_key and candidate_key and hmac.compare_digest(candidate_key, configured_api_key):
                _mcp_service_caller.set(True)
                await self.app(scope, receive, send)
                return

            # 2. User JWT Bearer Token
            if bearer_token:
                try:
                    payload = verify_token(bearer_token)
                    user_id = payload.get("sub")
                    if not user_id:
                        raise AppException(message="Invalid token subject", status_code=401)
                    _mcp_auth_user_id.set(str(user_id))
                    _mcp_service_caller.set(False)
                    await self.app(scope, receive, send)
                    return
                except AppException as exc:
                    resp = JSONResponse({"error": exc.message}, status_code=exc.status_code)
                    await resp(scope, receive, send)
                    return

            # 3. Unauthenticated request policy
            if settings.is_production or configured_api_key:
                resp = JSONResponse(
                    {"error": "Unauthorized: valid Bearer JWT or X-MCP-API-Key required for /mcp"},
                    status_code=401,
                )
                await resp(scope, receive, send)
                return

            # Local development mode without MCP_API_KEY: allow MCP Inspector testing
            _mcp_service_caller.set(True)
            await self.app(scope, receive, send)
        finally:
            _mcp_auth_user_id.reset(tok_uid)
            _mcp_service_caller.reset(tok_svc)


class _RootPathAdapter:
    """Normalizes exact `/mcp` requests so FastMCP handles both `/mcp` and `/mcp/` without 307/405."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            normalized = dict(scope)
            normalized["path"] = "/"
            normalized["raw_path"] = b"/"
            await self.app(normalized, receive, send)
            return
        await self.app(scope, receive, send)


def build_mcp_http_app() -> ASGIApp:
    """Builds the authenticated Streamable HTTP MCP ASGI app ready to mount at `/mcp`."""
    return MCPAuthMiddleware(mcp.streamable_http_app())


def mount_mcp_server(fastapi_app: Any) -> None:
    """Mounts MCP onto `/mcp` (handling both `/mcp` and `/mcp/`) without disrupting REST/SPA routes."""
    mcp_asgi = build_mcp_http_app()
    fastapi_app.add_route(
        "/mcp",
        _RootPathAdapter(mcp_asgi),
        methods=["GET", "POST", "DELETE", "OPTIONS"],
        include_in_schema=False,
    )
    fastapi_app.mount("/mcp", mcp_asgi)


if __name__ == "__main__":
    try:
        mcp.run()
    finally:
        mongo_client.close()
