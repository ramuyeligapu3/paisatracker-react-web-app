from typing import Optional, Dict, Any
from decimal import Decimal
from pydantic import BaseModel, Field
from ..domain.value_objects import PaymentStatus, PaymentMethod

class CreatePaymentDTO(BaseModel):
    order_id: str = Field(..., description="Unique merchant order ID")
    amount: Decimal = Field(..., gt=0, description="Payment amount")
    currency: str = Field("INR", description="Currency code (e.g. INR)")
    customer_id: str = Field(..., description="Customer ID")
    customer_name: str = Field(..., description="Customer full name")
    customer_email: str = Field(..., description="Customer email address")
    customer_phone: Optional[str] = Field(None, description="Customer phone number")
    payment_method: PaymentMethod = Field(PaymentMethod.CARD, description="Payment channel/method")
    gateway: str = Field("payu", description="Target gateway identifier (e.g. payu, razorpay)")
    return_url: str = Field(..., description="Merchant redirect URL")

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

class RefundPaymentDTO(BaseModel):
    amount: Decimal = Field(..., gt=0)
    reason: Optional[str] = None
