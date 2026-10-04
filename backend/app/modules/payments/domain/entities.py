# backend/app/modules/payments/domain/entities.py
from decimal import Decimal
from typing import Optional, Dict, Any
from pydantic import BaseModel
from .enums import PaymentStatus, PaymentMethod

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
    payload_form: Optional[Dict[str, Any]] = None  # Form fields if gateway uses POST redirect (e.g. PayU)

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
