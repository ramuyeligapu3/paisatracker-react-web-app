# backend/app/modules/payments/domain/entities/payment.py
from decimal import Decimal
from typing import Optional, Dict, Any
from pydantic import BaseModel
from ..value_objects.enums import PaymentStatus, PaymentMethod

class CreatePaymentRequest(BaseModel):
    payment_id: Optional[str] = None
    order_id: str
    amount: float
    currency: str = "INR"
    customer_id: str
    customer_name: str
    customer_email: str
    customer_phone: Optional[str] = "9999999999"
    payment_method: PaymentMethod = PaymentMethod.UPI
    gateway: str = "payu"
    return_url: str
    webhook_url: Optional[str] = None
    product_info: str = "PaisaTracker Subscription"
    idempotency_key: Optional[str] = None
    upi_app: Optional[str] = None

class PaymentInitiationResult(BaseModel):
    provider_payment_id: Optional[str] = None
    status: PaymentStatus
    redirect_url: Optional[str] = None
    deeplink: Optional[str] = None
    qr_data: Optional[str] = None
    raw_reference: Optional[Dict[str, Any]] = None
    payload_form: Optional[Dict[str, Any]] = None

class VerifyPaymentRequest(BaseModel):
    payment_id: str
    provider_payment_id: Optional[str] = None
    raw_data: Optional[Dict[str, Any]] = None

class PaymentVerificationResult(BaseModel):
    payment_id: str
    provider_payment_id: str
    status: PaymentStatus
    amount: float
    raw_response: Dict[str, Any]
    error_code: Optional[str] = None
    error_message: Optional[str] = None

class WebhookResult(BaseModel):
    payment_id: str
    provider_event_id: Optional[str] = None
    event_type: str
    status: PaymentStatus
    signature_valid: bool
    raw_payload: Dict[str, Any]

class RefundRequest(BaseModel):
    payment_id: str
    provider_payment_id: Optional[str] = None
    amount: float
    reason: Optional[str] = None

class RefundResult(BaseModel):
    refund_id: str
    status: PaymentStatus
    amount: float
    raw_response: Dict[str, Any]

def resolve_plan_code(order_id: str) -> str:
    """
    Safely resolves plan_code from order_id format.
    Examples:
        'plan_pro_monthly_abc123' -> 'pro_monthly'
        'Order_pro_xyz'           -> 'pro'
        'plan_pro_12345678'       -> 'pro'
    """
    if not order_id:
        return "pro"
    parts = order_id.split('_')
    if len(parts) >= 3 and parts[0] == "plan" and parts[1] in ("pro", "enterprise", "premium"):
        return f"{parts[1]}_{parts[2]}"
    if len(parts) >= 2:
        return parts[1] if parts[0] != "Order" else (parts[2] if len(parts) > 2 else parts[1])
    return "pro"
