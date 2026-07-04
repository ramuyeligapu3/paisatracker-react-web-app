import os
from datetime import datetime
from typing import Optional

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from beanie import Document, init_beanie, Link
from pymongo import IndexModel, ASCENDING, DESCENDING

# ---------------- Models ----------------

class UserModel(Document):
    email: EmailStr
    password_hash: str
    reset_token: Optional[str] = None
    reset_token_expires: Optional[datetime] = None
    display_name: Optional[str] = None
    currency: Optional[str] = "INR"
    email_digest: Optional[bool] = True
    role: str = "user"  # "user" or "admin"
    fcm_tokens: Optional[list[str]] = []

    class Settings:
        name = "users"
        indexes = [
            IndexModel([("email", ASCENDING)], unique=True)
        ]


class TransactionModel(Document):
    user_id: Link[UserModel]
    amount: float
    category: str
    account: Optional[str] = None
    date: datetime
    description: Optional[str] = None

    class Settings:
        name = "transactions"
        indexes = [
            IndexModel([("user_id", ASCENDING)]),
            IndexModel([("date", DESCENDING)]),
            IndexModel([("category", ASCENDING)]),
            IndexModel([("user_id", ASCENDING), ("date", DESCENDING)])
        ]


class BudgetModel(Document):
    user_id: Link[UserModel]
    category: str
    month: int
    year: int
    amount: float
    alert_threshold: float = 80.0

    class Settings:
        name = "budgets"
        indexes = [
            IndexModel([
                ("user_id", ASCENDING),
                ("month", ASCENDING),
                ("year", ASCENDING),
                ("category", ASCENDING)
            ], unique=True)
        ]


class SavingsGoalModel(Document):
    user_id: Link[UserModel]
    name: str
    target_amount: float
    current_amount: float = 0.0
    deadline: Optional[datetime] = None

    class Settings:
        name = "savings_goals"
        indexes = [
            IndexModel([("user_id", ASCENDING)])
        ]


class RecurringTransactionModel(Document):
    user_id: Link[UserModel]
    description: str
    amount: float
    category: str
    account: Optional[str] = None
    frequency: str
    next_date: datetime
    is_active: bool = True

    class Settings:
        name = "recurring_transactions"
        indexes = [
            IndexModel([("user_id", ASCENDING)])
        ]


class NotificationModel(Document):
    user_id: Link[UserModel]
    title: str
    body: str
    is_read: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    type: str = "general"  # "general", "transaction", "budget", "system"

    class Settings:
        name = "notifications"
        indexes = [
            IndexModel([("user_id", ASCENDING)]),
            IndexModel([("created_at", DESCENDING)]),
            IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)])
        ]


class AppSettingsModel(Document):
    key: str = "global"
    apk_url: Optional[str] = None

    class Settings:
        name = "app_settings"


class AIInsightsCacheModel(Document):
    user_id: Link[UserModel]
    cached_insights: dict
    last_requested_date: str  # YYYY-MM-DD
    request_count_today: int = 0

    class Settings:
        name = "ai_insights_cache"
        indexes = [
            IndexModel([("user_id", ASCENDING)]),
            IndexModel([("user_id", ASCENDING), ("last_requested_date", ASCENDING)], unique=True)
        ]


# ✅ Register Beanie models
document_models = [
    UserModel,
    TransactionModel,
    BudgetModel,
    SavingsGoalModel,
    RecurringTransactionModel,
    NotificationModel,
    AppSettingsModel,
    AIInsightsCacheModel,
]
