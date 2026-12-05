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
    plan_id: Optional[str] = "free"
    plan_name: Optional[str] = "Free Plan"
    role: str = "user"  # "user" or "admin" or "super_admin"
    two_factor_enabled: Optional[bool] = False
    two_factor_secret: Optional[str] = None
    two_factor_backup_codes: Optional[list[str]] = []
    fcm_tokens: Optional[list[str]] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)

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


class BannerModel(Document):
    title: str
    subtitle: Optional[str] = None
    image_url: Optional[str] = None
    s3_key: Optional[str] = None
    mime_type: Optional[str] = None
    file_size_bytes: Optional[int] = None
    width: Optional[int] = None
    height: Optional[int] = None
    platform: str = "both"  # "both", "web", "mobile"
    placement: str = "dashboard"  # "dashboard", "plans", "home_top"
    action_type: str = "none"  # "none", "internal_route", "external_url"
    action_value: Optional[str] = None
    display_order: int = 0
    is_active: bool = True
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    created_by: Optional[str] = None
    updated_by: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "banners"
        indexes = [
            IndexModel([("is_active", ASCENDING), ("platform", ASCENDING), ("display_order", ASCENDING)]),
            IndexModel([("placement", ASCENDING), ("is_active", ASCENDING)]),
            IndexModel([("created_at", DESCENDING)]),
        ]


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


class IntegrationSettingsModel(Document):
    provider: str  # "payu", "razorpay", "stripe", "twilio", "openai"
    enabled: bool = False
    environment: str = "sandbox"  # "sandbox" or "live"
    credentials: dict = {}

    class Settings:
        name = "integration_settings"
        indexes = [
            IndexModel([("provider", ASCENDING)], unique=True)
        ]


class PlanModel(Document):
    plan_id: str  # "free", "starter", "pro", "enterprise"
    name: str
    price: float
    billing_cycle: str = "monthly"  # "monthly", "yearly", "lifetime"
    features: list[str] = []
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "subscription_plans"
        indexes = [
            IndexModel([("plan_id", ASCENDING)], unique=True)
        ]


class PaymentRecordModel(Document):
    payment_id: str  # Unique internal payment ID
    order_id: str
    customer_id: str
    gateway: str  # e.g. "payu", "razorpay", "stripe"
    integration_id: Optional[str] = None  # Reference to IntegrationSettingsModel _id
    provider_payment_id: Optional[str] = None
    amount: float
    currency: str = "INR"
    payment_method: str = "upi"
    status: str = "created"  # PaymentStatus enum string
    failure_code: Optional[str] = None
    failure_message: Optional[str] = None
    idempotency_key: Optional[str] = None
    raw_gateway_data: Optional[dict] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    expires_at: Optional[datetime] = None

    class Settings:
        name = "payments"
        indexes = [
            IndexModel([("payment_id", ASCENDING)], unique=True),
            IndexModel([("idempotency_key", ASCENDING)], unique=True, sparse=True),
            IndexModel([("order_id", ASCENDING)]),
            IndexModel([("customer_id", ASCENDING)]),
            IndexModel([("gateway", ASCENDING)]),
            IndexModel([("status", ASCENDING)]),
        ]


class PaymentEventRecordModel(Document):
    payment_id: str
    gateway: str
    provider_event_id: Optional[str] = None
    event_type: str
    event_key: Optional[str] = None
    event_status: Optional[str] = "received"
    payload: dict
    signature_valid: bool = True
    processed: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "payment_events"
        indexes = [
            IndexModel([("payment_id", ASCENDING)]),
            IndexModel([("gateway", ASCENDING)]),
            IndexModel([("provider_event_id", ASCENDING)]),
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
    BannerModel,
    AIInsightsCacheModel,
    IntegrationSettingsModel,
    PlanModel,
    PaymentRecordModel,
    PaymentEventRecordModel,
]
