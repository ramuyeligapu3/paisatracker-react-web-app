from pydantic import BaseModel
from typing import Optional, List


class BudgetSet(BaseModel):
    category: str
    month: int
    year: int
    amount: float


class BudgetWithSpent(BaseModel):
    category: str
    budget_amount: float
    spent_amount: float


class BulkBudgetEntry(BaseModel):
    category: str
    amount: float


class BulkBudgetSet(BaseModel):
    month: int
    year: int
    budgets: List[BulkBudgetEntry]
