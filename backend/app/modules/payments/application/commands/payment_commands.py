# backend/app/modules/payments/application/commands/payment_commands.py
from typing import Dict, Any, Optional
from pydantic import BaseModel
from ...domain.entities.payment import (
    CreatePaymentRequest,
    VerifyPaymentRequest,
    RefundRequest
)

class CreatePaymentCommand(BaseModel):
    request: CreatePaymentRequest

class VerifyPaymentCommand(BaseModel):
    request: VerifyPaymentRequest

class ProcessWebhookCommand(BaseModel):
    gateway_name: str
    payload: Dict[str, Any]
    headers: Dict[str, Any]
    raw_body: Optional[bytes] = None

class RefundPaymentCommand(BaseModel):
    request: RefundRequest
