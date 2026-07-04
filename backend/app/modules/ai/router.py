from fastapi import APIRouter, Depends
from fastapi.responses import ORJSONResponse
from pydantic import BaseModel, Field
from typing import Optional, List
from backend.app.common.utils import response, get_current_user
from backend.app.modules.transactions.router import get_transaction_service
from backend.app.modules.transactions.service import TransactionService
from .service import AIService

ai_router = APIRouter()

class AIParseRequest(BaseModel):
    prompt: str = Field(..., description="The natural language description of the transaction.")

class TransactionParsedData(BaseModel):
    amount: float
    type: str
    description: str
    category: str
    account: str
    date: str
    is_greeting: bool = False
    greeting_response: Optional[str] = None

def get_ai_service() -> AIService:
    return AIService()

@ai_router.post("/ai/parse")
async def parse_prompt(
    request: AIParseRequest,
    current_user: str = Depends(get_current_user),
    ai_service: AIService = Depends(get_ai_service),
    tx_service: TransactionService = Depends(get_transaction_service)
):
    """
    Parses a natural language transaction description.
    Queries the user's custom categories and account list dynamically
    to contextualize the AI parsing instruction.
    """
    # Dynamically fetch user categories and accounts from the database
    user_categories = await tx_service.get_categories(current_user)
    
    raw_accounts = await tx_service.get_accounts(current_user)
    user_accounts = [acc["name"] for acc in raw_accounts] if raw_accounts else None

    financial_context = {}
    try:
        import datetime
        from backend.app.models.models import BudgetModel, SavingsGoalModel
        from bson import ObjectId
        
        uid = ObjectId(current_user)
        user_txs = await tx_service.repo.get_all_by_user(current_user)
        
        now = datetime.datetime.now()
        user_budgets = await BudgetModel.find(
            BudgetModel.user_id.id == uid,
            BudgetModel.month == now.month,
            BudgetModel.year == now.year
        ).to_list()
        
        user_goals = await SavingsGoalModel.find(
            SavingsGoalModel.user_id.id == uid
        ).to_list()
        this_month_txs = [t for t in user_txs if t.date.month == now.month and t.date.year == now.year]

        total_income = sum(t.amount for t in this_month_txs if t.amount > 0)
        total_expenses = abs(sum(t.amount for t in this_month_txs if t.amount < 0))

        category_totals = {}
        for t in this_month_txs:
            if t.amount < 0:
                category_totals[t.category] = category_totals.get(t.category, 0) + abs(t.amount)

        # Sort categories to find top expenses
        top_categories = sorted(category_totals.items(), key=lambda x: x[1], reverse=True)[:5]

        # Get last 5 transactions
        recent_txs = [
            {
                "description": t.description,
                "amount": f"₹{abs(t.amount):.2f}" if t.amount < 0 else f"₹{t.amount:.2f}",
                "type": "expense" if t.amount < 0 else "income",
                "category": t.category,
                "date": t.date.strftime("%Y-%m-%d")
            }
            for t in user_txs[:5]
        ]

        # Group all user transactions by year and month to build a historical summary
        monthly_stats = {}
        for t in user_txs:
            key = (t.date.year, t.date.month)
            if key not in monthly_stats:
                monthly_stats[key] = {"income": 0.0, "expenses": 0.0, "categories": {}}
            
            if t.amount > 0:
                monthly_stats[key]["income"] += t.amount
            else:
                amt = abs(t.amount)
                monthly_stats[key]["expenses"] += amt
                monthly_stats[key]["categories"][t.category] = monthly_stats[key]["categories"].get(t.category, 0.0) + amt

        # Format historical summaries for Gemini context
        historical_summaries = []
        import calendar
        sorted_keys = sorted(monthly_stats.keys(), reverse=True)
        for key in sorted_keys:
            yr, mth = key
            stats = monthly_stats[key]
            month_name = calendar.month_name[mth]
            
            # Get top 3 categories for this month
            top_cats_month = sorted(stats["categories"].items(), key=lambda x: x[1], reverse=True)[:3]
            
            historical_summaries.append({
                "month": f"{month_name} {yr}",
                "total_income": f"₹{stats['income']:.2f}",
                "total_expenses": f"₹{stats['expenses']:.2f}",
                "net_savings": f"₹{(stats['income'] - stats['expenses']):.2f}",
                "top_categories": [{"category": cat, "total": f"₹{amt:.2f}"} for cat, amt in top_cats_month]
            })

        financial_context = {
            "this_month_summary": {
                "total_income": f"₹{total_income:.2f}",
                "total_expenses": f"₹{total_expenses:.2f}",
                "net_savings": f"₹{(total_income - total_expenses):.2f}",
                "top_expense_categories": [
                    {"category": cat, "total": f"₹{amt:.2f}"} for cat, amt in top_categories
                ]
            },
            "historical_monthly_summaries": historical_summaries,
            "recent_transactions": recent_txs,
            "budgets": [
                {"category": b.category, "limit": f"₹{b.amount:.2f}"} for b in user_budgets
            ],
            "active_savings_goals": [
                {"name": g.name, "target": f"₹{g.target_amount:.2f}", "current": f"₹{g.current_amount:.2f}"}
                for g in user_goals
            ]
        }
    except Exception as e:
        import logging
        logging.getLogger("uvicorn.error").exception(f"[AI Router Context Compiling Error]: {e}")

    # Parse prompt with user-specific context
    parsed_data = await ai_service.parse_transaction(
        prompt=request.prompt,
        user_categories=user_categories,
        user_accounts=user_accounts,
        financial_context=financial_context
    )

    # Check if the query is a conversational insight or spending trend query to attach rich payloads
    # Only attach if no transaction amount was parsed (i.e. it is a conversational request, not a transaction entry)
    clean_p = request.prompt.lower().strip()
    if parsed_data.get("amount", 0.0) == 0.0 and not parsed_data.get("is_gemini", False):
        # 1. Top Expenses Only Check
        if any(w in clean_p for w in ["top expense", "top expenses", "top categories", "top expesss", "top expens", "highest expense", "highest expenses", "most spent"]):
            import datetime
            now = datetime.datetime.now()
            # Filter for this month's expense transactions
            this_month_expenses = [
                t for t in user_txs
                if t.amount < 0 and t.date.month == now.month and t.date.year == now.year
            ]
            # Fallback to all-time expenses if none this month
            if not this_month_expenses:
                this_month_expenses = [t for t in user_txs if t.amount < 0]
                
            top_expense_txs = sorted(this_month_expenses, key=lambda x: abs(x.amount), reverse=True)[:5]
            
            txs_list = []
            for t in top_expense_txs:
                txs_list.append({
                    "description": t.description,
                    "amount": f"₹{abs(t.amount):.2f}",
                    "category": t.category,
                    "date": t.date.strftime("%b %d")
                })
                
            parsed_data["top_expenses"] = {
                "transactions": txs_list
            }
            
        # 2. Monthly Breakdown Check
        elif any(w in clean_p for w in ["expense breakdown", "spending trend", "spending trends", "trends", "net savings", "total savings", "how much did i earn", "how much did i spend", "spending summary", "spending summaries", "speanigntrend", "speanigntrends", "spendingtrend", "spendingtrends"]):
            summary = financial_context.get("this_month_summary", {})
            income_str = summary.get("total_income", "₹0.00").replace("₹", "").replace(",", "")
            expense_str = summary.get("total_expenses", "₹0.00").replace("₹", "").replace(",", "")
            try:
                income_val = float(income_str)
                expense_val = float(expense_str)
            except ValueError:
                income_val = 0.0
                expense_val = 0.0
                
            net_savings = income_val - expense_val
            top_cats = summary.get("top_expense_categories", [])
            
            categories_list = []
            colors = ["#3B82F6", "#F97316", "#10B981", "#EF4444", "#8B5CF6"]
            
            total_cat_spending = 0.0
            for item in top_cats:
                try:
                    total_cat_spending += float(item["total"].replace("₹", "").replace(",", ""))
                except ValueError:
                    pass
                    
            for idx, item in enumerate(top_cats):
                try:
                    val = float(item["total"].replace("₹", "").replace(",", ""))
                except ValueError:
                    val = 0.0
                percentage = int((val / total_cat_spending * 100)) if total_cat_spending > 0 else 0
                categories_list.append({
                    "category": item["category"],
                    "amount": f"₹{val:.2f}",
                    "percentage": percentage,
                    "color": colors[idx % len(colors)]
                })
                
            import calendar
            now = datetime.datetime.now()
            date_range = f"{now.strftime('%B')} 1 – {now.strftime('%B')} {now.day}, {now.year}"
            
            parsed_data["monthly_breakdown"] = {
                "date_range": date_range,
                "spent": f"₹{expense_val:.2f}",
                "income": f"₹{income_val:.2f}",
                "saved": f"₹{net_savings:.2f}",
                "categories": categories_list
            }

        # 3. Insights/Tips Check
        if any(w in clean_p for w in ["insight", "insights", "tip", "tips", "advice", "isight", "isights", "insigh", "insighs", "how can i save", "save more"]):
            user_budgets = financial_context.get("budgets", [])
            user_goals = financial_context.get("active_savings_goals", [])
            
            tips = []
            # Tip 1: Budget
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
                    "description": "It helps users save an average of 15% on dining out.",
                    "color": "#10B981"
                })
                
            # Tip 2: Goals
            if user_goals:
                g = user_goals[0]
                tips.append({
                    "id": 2,
                    "title": f"Save for {g['name']}",
                    "description": f"Auto-saving weekly helps hit the target of {g['target']} faster.",
                    "color": "#3B82F6"
                })
            else:
                tips.append({
                    "id": 2,
                    "title": "Create a Savings Goal",
                    "description": "Setting a target like an Emergency Fund helps you save faster.",
                    "color": "#3B82F6"
                })
                
            # Tip 3: General Subscription/Auto-save tip
            tips.append({
                "id": 3,
                "title": "Auto-save ₹200/week",
                "description": "Small consistent transfers add up to ₹800 by month end.",
                "color": "#F59E0B"
            })
            
            parsed_data["insights_tips"] = tips
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, parsed_data, message="AI transaction parsing completed")
    )
