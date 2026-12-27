"""
Production Enterprise AI Router.
Exposes clean, versioned, typed endpoints:
1. POST /ai/parse: Backwards-compatible intelligent transaction parser with UI card attachments.
2. POST /ai/chat: Autonomous function-calling agent taking financial actions.
3. POST /ai/chat/stream: High-throughput, real-time SSE streaming endpoint with buffering protection.
"""

from datetime import datetime
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, status
from fastapi.responses import ORJSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from backend.app.common.utils import response, get_current_user
from backend.app.modules.transactions.router import get_transaction_service
from backend.app.modules.transactions.service import TransactionService
from .context_builder import build_financial_context
from .service import AIService

logger = logging.getLogger("uvicorn.error")
ai_router = APIRouter()


# ── Request / Response Models ────────────────────────────────────────────────

class AIParseRequest(BaseModel):
    prompt: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="The natural language transaction or financial inquiry."
    )


class AIChatRequest(BaseModel):
    prompt: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="User message for autonomous agent or streaming advisor."
    )


def get_ai_service() -> AIService:
    return AIService()


# ── UI Presentation Card Generator (Clean Architecture Separation) ───────────

def attach_ui_presentation_cards(
    prompt: str,
    parsed_data: Dict[str, Any],
    financial_context: Dict[str, Any]
) -> None:
    """
    Decoupled presenter that enriches conversational responses with rich visual cards
    (Top Expenses, Monthly Breakdown, and Insight Tips) for frontend rendering.
    """
    clean_p = prompt.lower().strip()
    if parsed_data.get("amount", 0.0) != 0.0 or parsed_data.get("is_gemini", False):
        return

    # A. Top Expenses Card
    if any(w in clean_p for w in ["top expense", "top expenses", "top categories", "top expesss", "highest expense", "most spent"]):
        top_txs = financial_context.get("recent_transactions", [])
        parsed_data["top_expenses"] = {
            "transactions": [
                {
                    "description": t["description"],
                    "amount": t["amount"],
                    "category": t["category"],
                    "date": t["date"]
                }
                for t in top_txs if t.get("type") == "expense"
            ][:5]
        }

    # B. Monthly Spending Breakdown Card
    elif any(w in clean_p for w in ["expense breakdown", "spending trend", "spending trends", "trends", "net savings", "spending summary"]):
        summary = financial_context.get("this_month_summary", {})
        top_cats = summary.get("top_expense_categories", [])
        colors = ["#3B82F6", "#F97316", "#10B981", "#EF4444", "#8B5CF6"]

        categories_list = []
        for idx, item in enumerate(top_cats):
            categories_list.append({
                "category": item["category"],
                "amount": item["total"],
                "percentage": int(100 / max(len(top_cats), 1)),
                "color": colors[idx % len(colors)]
            })

        now = datetime.now()
        date_range = f"{now.strftime('%B')} 1 – {now.strftime('%B')} {now.day}, {now.year}"
        parsed_data["monthly_breakdown"] = {
            "date_range": date_range,
            "spent": summary.get("total_expenses", "₹0.00"),
            "income": summary.get("total_income", "₹0.00"),
            "saved": summary.get("net_savings", "₹0.00"),
            "categories": categories_list
        }

    # C. Financial Health & Savings Tips Card
    if any(w in clean_p for w in ["insight", "insights", "tip", "tips", "advice", "how can i save", "save more"]):
        user_budgets = financial_context.get("budgets", [])
        user_goals = financial_context.get("active_savings_goals", [])

        tips = []
        if user_budgets:
            b = user_budgets[0]
            tips.append({
                "id": 1,
                "title": f"Manage {b['category']} budget",
                "description": f"Keep an eye on spending to stay under the {b['limit']} limit.",
                "color": "#10B981"
            })
        else:
            tips.append({
                "id": 1,
                "title": "Set a Food & Dining budget",
                "description": "Helps users save an average of 15% on monthly dining expenses.",
                "color": "#10B981"
            })

        if user_goals:
            g = user_goals[0]
            tips.append({
                "id": 2,
                "title": f"Save for {g['name']}",
                "description": f"Target: {g['target']} | Saved so far: {g['current']}",
                "color": "#3B82F6"
            })
        else:
            tips.append({
                "id": 2,
                "title": "Create a Savings Goal",
                "description": "Setting an Emergency Fund goal helps you build wealth faster.",
                "color": "#3B82F6"
            })

        tips.append({
            "id": 3,
            "title": "Automate Micro-savings",
            "description": "Saving ₹200 every week automatically accumulates ₹800 by month end.",
            "color": "#F59E0B"
        })
        parsed_data["insights_tips"] = tips


# ── 1. Fast Transaction Parser Endpoint (/ai/parse) ─────────────────────────────

@ai_router.post("/ai/parse")
async def parse_prompt(
    request: AIParseRequest,
    current_user: str = Depends(get_current_user),
    ai_service: AIService = Depends(get_ai_service),
    tx_service: TransactionService = Depends(get_transaction_service)
):
    """
    Parses natural language transaction descriptions into structured records.
    Single-trip MongoDB facet context + pre-execution guardrails.
    Maintains 100% backwards compatibility with existing AiChatPage.jsx.
    """
    user_categories = await tx_service.get_categories(current_user)
    raw_accounts = await tx_service.get_accounts(current_user)
    user_accounts = [acc["name"] for acc in raw_accounts] if raw_accounts else None

    # Native MongoDB $facet context
    financial_context = await build_financial_context(current_user)

    parsed_data = await ai_service.parse_transaction(
        prompt=request.prompt,
        user_categories=user_categories,
        user_accounts=user_accounts,
        financial_context=financial_context
    )

    attach_ui_presentation_cards(request.prompt, parsed_data, financial_context)

    return ORJSONResponse(
        status_code=status.HTTP_200_OK,
        content=response(True, parsed_data, message="AI transaction parsing completed")
    )


# ── 2. Dedicated Autonomous Agent Endpoint (/ai/chat) ──────────────────────────

@ai_router.post("/ai/chat")
async def chat_with_agent_endpoint(
    request: AIChatRequest,
    current_user: str = Depends(get_current_user),
    ai_service: AIService = Depends(get_ai_service)
):
    """
    Autonomous Financial Agent Endpoint.
    Uses Gemini Function Calling to execute actions:
    - log_transaction
    - set_budget
    - create_savings_goal
    - query_expense_history
    Includes reflection feedback loop on tool outcomes.
    """
    financial_context = await build_financial_context(current_user)
    agent_result = await ai_service.chat_with_agent(
        user_id=current_user,
        prompt=request.prompt,
        financial_context=financial_context
    )
    return ORJSONResponse(
        status_code=status.HTTP_200_OK,
        content=response(True, agent_result, message="AI agent response generated successfully")
    )


@ai_router.post("/ai/mcp-chat")
async def mcp_chat_endpoint(
    request: AIChatRequest,
    current_user: str = Depends(get_current_user),
    ai_service: AIService = Depends(get_ai_service)
):
    """
    MCP-Backed Chat Endpoint (triggered when user uses `/mcp` in React Chat).
    Discovers tools from `FastMCP`, executes read-only MCP queries scoped to `current_user`,
    and summarizes results naturally via Gemini.
    """
    mcp_result = await ai_service.chat_with_mcp(
        user_id=current_user,
        prompt=request.prompt,
    )
    return ORJSONResponse(
        status_code=status.HTTP_200_OK,
        content=response(True, mcp_result, message="MCP agent response generated successfully")
    )


# ── 3. Real-Time SSE Streaming Endpoint (/ai/chat/stream) ──────────────────────

@ai_router.post("/ai/chat/stream")
async def stream_chat_endpoint(
    request: AIChatRequest,
    current_user: str = Depends(get_current_user),
    ai_service: AIService = Depends(get_ai_service)
):
    """
    Real-Time Server-Sent Events (SSE) Streaming Endpoint.
    Streams AI tokens with proxy-buffering disable headers (X-Accel-Buffering: no).
    """
    financial_context = await build_financial_context(current_user)
    headers = {
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no"
    }
    return StreamingResponse(
        ai_service.stream_chat(
            prompt=request.prompt,
            financial_context=financial_context
        ),
        media_type="text/event-stream",
        headers=headers
    )
