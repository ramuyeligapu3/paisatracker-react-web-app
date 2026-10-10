"""HTTP boundary models (pydantic). Domain objects never leave the API raw."""
from decimal import Decimal
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field

from ..domain.enums import PaymentMethod, PaymentStatus


class CreatePaymentDTO(BaseModel):
    """Legacy generic create. `amount`, `customer_*` and `order_id` are accepted
    for backward compatibility but IGNORED: price/identity are resolved server-side."""
    plan_id: Optional[str] = Field(None, description="Plan to purchase (preferred)")
    order_id: Optional[str] = Field(None, description="Legacy: 'plan_<plan_id>_<suffix>'")
    amount: Optional[Decimal] = Field(None, description="Ignored. Server-priced.")
    currency: str = "INR"
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    customer_email: Optional[str] = None
    customer_phone: Optional[str] = None
    payment_method: PaymentMethod = PaymentMethod.CARD
    gateway: str = "payu"
    return_url: Optional[str] = None
    upi_app: Optional[str] = None


class BuyPlanDTO(BaseModel):
    plan_id: str
    gateway: str = "payu"
    return_url: Optional[str] = None
    upi_app: Optional[str] = Field(None, description="gpay | phonepe | paytm | amazonpay | bhim")


class PaymentResponseDTO(BaseModel):
    success: bool = True
    payment_id: str
    order_id: str
    gateway: str
    status: PaymentStatus
    provider_payment_id: Optional[str] = None
    redirect_url: Optional[str] = None
    deeplink: Optional[str] = None
    qr_data: Optional[str] = None
    raw_reference: Optional[Dict[str, Any]] = None
    idempotent_replay: bool = False


class RefundPaymentDTO(BaseModel):
    amount: Decimal = Field(..., gt=0)
    reason: Optional[str] = Field(None, max_length=200)


class BenchmarkDTO(BaseModel):
    num_users: int = Field(10, ge=1, le=100, description="Number of concurrent simulated users (1-100)")
    sandbox: bool = Field(True, description="Run test in Sandbox mode")

