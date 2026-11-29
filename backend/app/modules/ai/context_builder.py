"""
Production Enterprise AI Financial Context Builder.
Implements:
1. Native MongoDB $facet aggregation pipeline (single DB roundtrip).
2. Strongly-typed Pydantic schemas (FinancialContext) ensuring schema integrity.
3. Defensive ObjectId validation to prevent unhandled 500 crashes.
4. Strict token-budget bounds to prevent prompt window bloat.
5. Concurrent asyncio.gather for parallel sub-collections (budgets + goals).
"""

import asyncio
import calendar
from datetime import datetime, timedelta
import logging
from typing import Any, Dict, List, Optional
from bson import ObjectId
from pydantic import BaseModel, Field

from backend.app.models.models import TransactionModel, BudgetModel, SavingsGoalModel

logger = logging.getLogger("uvicorn.error")


# ── 1. Strongly Typed Domain Schemas for AI Context ──────────────────────────

class TransactionContextItem(BaseModel):
    description: str
    amount: str
    type: str
    category: str
    date: str


class CategoryExpenseItem(BaseModel):
    category: str
    total: str


class CurrentMonthSummary(BaseModel):
    total_income: str = "₹0.00"
    total_expenses: str = "₹0.00"
    net_savings: str = "₹0.00"
    top_expense_categories: List[CategoryExpenseItem] = Field(default_factory=list)


class HistoricalMonthItem(BaseModel):
    month: str
    total_income: str
    total_expenses: str
    net_savings: str
    top_categories: List[CategoryExpenseItem] = Field(default_factory=list)


class BudgetContextItem(BaseModel):
    category: str
    limit: str


class GoalContextItem(BaseModel):
    name: str
    target: str
    current: str


class FinancialContext(BaseModel):
    this_month_summary: CurrentMonthSummary = Field(default_factory=CurrentMonthSummary)
    historical_monthly_summaries: List[HistoricalMonthItem] = Field(default_factory=list)
    recent_transactions: List[TransactionContextItem] = Field(default_factory=list)
    budgets: List[BudgetContextItem] = Field(default_factory=list)
    active_savings_goals: List[GoalContextItem] = Field(default_factory=list)


# ── 2. Aggregation Pipeline & Pipeline Runner ────────────────────────────────

async def build_financial_context(user_id: str) -> Dict[str, Any]:
    """
    Fetches the user's financial profile into a strongly-typed, token-bounded context:
    - Recent transactions (limit 5)
    - Current month income, expenses & category distribution
    - 6-month historical monthly breakdown
    - Current month budgets & active savings goals
    
    Uses native MongoDB $facet aggregation for sub-millisecond query performance.
    """
    # Defensive ObjectId validation
    if not user_id or not ObjectId.is_valid(user_id):
        logger.warning(f"[ContextBuilder] Invalid user_id provided: '{user_id}'. Returning empty context.")
        return FinancialContext().model_dump()

    uid = ObjectId(user_id)
    now = datetime.now()
    start_of_current_month = datetime(now.year, now.month, 1)
    
    if now.month == 12:
        end_of_current_month = datetime(now.year + 1, 1, 1)
    else:
        end_of_current_month = datetime(now.year, now.month + 1, 1)

    six_months_ago = start_of_current_month - timedelta(days=180)

    user_match = {
        "$or": [
            {"user_id.$id": uid},
            {"user_id": uid}
        ]
    }

    pipeline = [
        {"$match": user_match},
        {
            "$facet": {
                # 1. Bounded recent transactions
                "recent_transactions": [
                    {"$sort": {"date": -1}},
                    {"$limit": 5},
                    {
                        "$project": {
                            "_id": 0,
                            "description": {"$ifNull": ["$description", "Transaction"]},
                            "amount": "$amount",
                            "category": "$category",
                            "date": "$date"
                        }
                    }
                ],
                # 2. Current month category rollup
                "current_month_by_category": [
                    {
                        "$match": {
                            "date": {
                                "$gte": start_of_current_month,
                                "$lt": end_of_current_month
                            }
                        }
                    },
                    {
                        "$group": {
                            "_id": "$category",
                            "income": {
                                "$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}
                            },
                            "expenses": {
                                "$sum": {"$cond": [{"$lt": ["$amount", 0]}, {"$abs": "$amount"}, 0]}
                            }
                        }
                    },
                    {"$sort": {"expenses": -1}},
                    {"$limit": 10}
                ],
                # 3. 6-Month historical rollup
                "historical_monthly_raw": [
                    {
                        "$match": {
                            "date": {"$gte": six_months_ago}
                        }
                    },
                    {
                        "$group": {
                            "_id": {
                                "year": {"$year": "$date"},
                                "month": {"$month": "$date"},
                                "category": "$category"
                            },
                            "income": {
                                "$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}
                            },
                            "expenses": {
                                "$sum": {"$cond": [{"$lt": ["$amount", 0]}, {"$abs": "$amount"}, 0]}
                            }
                        }
                    },
                    {"$sort": {"_id.year": -1, "_id.month": -1, "expenses": -1}}
                ]
            }
        }
    ]

    try:
        collection = TransactionModel.get_pymongo_collection()
        
        # Parallelize facet aggregation + budgets + goals query
        facet_task = collection.aggregate(pipeline).to_list(length=1)
        budgets_task = BudgetModel.find(
            BudgetModel.user_id.id == uid,
            BudgetModel.month == now.month,
            BudgetModel.year == now.year
        ).limit(10).to_list()
        goals_task = SavingsGoalModel.find(
            SavingsGoalModel.user_id.id == uid
        ).limit(5).to_list()

        facet_res, user_budgets, user_goals = await asyncio.gather(
            facet_task, budgets_task, goals_task, return_exceptions=True
        )

        facet_data = (
            facet_res[0] if (not isinstance(facet_res, Exception) and facet_res)
            else {"recent_transactions": [], "current_month_by_category": [], "historical_monthly_raw": []}
        )
        safe_budgets = user_budgets if not isinstance(user_budgets, Exception) else []
        safe_goals = user_goals if not isinstance(user_goals, Exception) else []

        # Format Recent Transactions
        formatted_recent: List[TransactionContextItem] = []
        for t in facet_data.get("recent_transactions", []):
            amt = t.get("amount", 0.0)
            dt = t.get("date")
            date_str = dt.strftime("%Y-%m-%d") if isinstance(dt, datetime) else str(dt)[:10]
            formatted_recent.append(TransactionContextItem(
                description=t.get("description", "Transaction"),
                amount=f"₹{abs(amt):.2f}" if amt < 0 else f"₹{amt:.2f}",
                type="expense" if amt < 0 else "income",
                category=t.get("category", "Other"),
                date=date_str
            ))

        # Format Current Month Rollup
        cm_categories = facet_data.get("current_month_by_category", [])
        total_income = sum(c.get("income", 0.0) for c in cm_categories)
        total_expenses = sum(c.get("expenses", 0.0) for c in cm_categories)
        net_savings = total_income - total_expenses

        top_categories = [
            CategoryExpenseItem(category=c.get("_id", "Other"), total=f"₹{c.get('expenses', 0.0):.2f}")
            for c in cm_categories if c.get("expenses", 0.0) > 0
        ][:5]

        this_month_summary = CurrentMonthSummary(
            total_income=f"₹{total_income:.2f}",
            total_expenses=f"₹{total_expenses:.2f}",
            net_savings=f"₹{net_savings:.2f}",
            top_expense_categories=top_categories
        )

        # Format Historical Rollup
        hist_raw = facet_data.get("historical_monthly_raw", [])
        hist_grouped: Dict[tuple, Dict[str, Any]] = {}
        for row in hist_raw:
            yr = row["_id"]["year"]
            mth = row["_id"]["month"]
            cat = row["_id"]["category"]
            key = (yr, mth)
            if key not in hist_grouped:
                hist_grouped[key] = {"income": 0.0, "expenses": 0.0, "categories": []}
            
            inc = row.get("income", 0.0)
            exp = row.get("expenses", 0.0)
            hist_grouped[key]["income"] += inc
            hist_grouped[key]["expenses"] += exp
            if exp > 0 and len(hist_grouped[key]["categories"]) < 3:
                hist_grouped[key]["categories"].append(
                    CategoryExpenseItem(category=cat, total=f"₹{exp:.2f}")
                )

        historical_summaries: List[HistoricalMonthItem] = []
        for (yr, mth), data in sorted(hist_grouped.items(), reverse=True):
            month_name = calendar.month_name[mth]
            historical_summaries.append(HistoricalMonthItem(
                month=f"{month_name} {yr}",
                total_income=f"₹{data['income']:.2f}",
                total_expenses=f"₹{data['expenses']:.2f}",
                net_savings=f"₹{(data['income'] - data['expenses']):.2f}",
                top_categories=data["categories"]
            ))

        # Format Budgets and Goals
        budget_items = [
            BudgetContextItem(category=b.category, limit=f"₹{b.amount:.2f}")
            for b in safe_budgets
        ]
        goal_items = [
            GoalContextItem(name=g.name, target=f"₹{g.target_amount:.2f}", current=f"₹{g.current_amount:.2f}")
            for g in safe_goals
        ]

        context = FinancialContext(
            this_month_summary=this_month_summary,
            historical_monthly_summaries=historical_summaries[:6],
            recent_transactions=formatted_recent,
            budgets=budget_items,
            active_savings_goals=goal_items
        )

        return context.model_dump()

    except Exception as e:
        logger.exception(f"[ContextBuilder] Unexpected error building financial context: {e}")
        return FinancialContext().model_dump()
