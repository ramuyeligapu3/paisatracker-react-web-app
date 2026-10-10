from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Optional

from .clock import utcnow
from .enums import PaymentStatus


@dataclass(frozen=True)
class DomainEvent:
    occurred_at: datetime = field(default_factory=utcnow)


@dataclass(frozen=True)
class PaymentSucceeded(DomainEvent):
    payment_id: str = ""
    customer_id: str = ""
    order_id: str = ""
    gateway: str = ""
    amount: Decimal = Decimal(0)
    currency: str = "INR"
    plan_id: Optional[str] = None


@dataclass(frozen=True)
class PaymentFailed(DomainEvent):
    payment_id: str = ""
    customer_id: str = ""
    status: PaymentStatus = PaymentStatus.FAILED
    reason: Optional[str] = None


@dataclass(frozen=True)
class PaymentRefunded(DomainEvent):
    payment_id: str = ""
    customer_id: str = ""
    plan_id: Optional[str] = None
    amount: Decimal = Decimal(0)
    full: bool = False   # only a full refund should revoke entitlements
