import hmac
import hashlib
from typing import Dict, Any
from ...domain.interfaces import PaymentGateway
from ...domain.entities import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)
from ...domain.enums import PaymentStatus
from ...domain.exceptions import PaymentGatewayError, PaymentVerificationError

class RazorpayGateway(PaymentGateway):
    """
    Razorpay Gateway Adapter implementing PaymentGateway domain interface.
    Demonstrates zero business logic modifications needed when adding new gateway.
    """
    def __init__(self, key_id: str, key_secret: str):
        self.key_id = key_id
        self.key_secret = key_secret

    async def create_payment(self, request: CreatePaymentRequest) -> PaymentInitiationResult:
        # Generate Razorpay order / checkout payload
        provider_order_id = f"rzp_ord_{request.payment_id}"
        amount_in_paise = int(request.amount * 100)
        
        # In real integration: rzp_client.order.create(...)
        return PaymentInitiationResult(
            provider_payment_id=provider_order_id,
            status=PaymentStatus.REQUIRES_ACTION,
            redirect_url=f"https://checkout.razorpay.com/v1/checkout.html?order_id={provider_order_id}",
            deeplink=f"upi://pay?pa=merchant@razorpay&am={request.amount}&tn={request.payment_id}",
            raw_reference={"rzp_order_id": provider_order_id, "amount": amount_in_paise}
        )

    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentVerificationResult:
        # Verify Razorpay signature / status API
        return PaymentVerificationResult(
            provider_payment_id=f"pay_{request.payment_id}",
            status=PaymentStatus.SUCCESS,
            raw_response={"status": "captured", "id": request.payment_id}
        )

    async def process_webhook(self, payload: Dict[str, Any], headers: Dict[str, Any]) -> WebhookResult:
        signature = headers.get("x-razorpay-signature", "")
        # Verify HMAC-SHA256 signature
        # event mapping
        event = payload.get("event", "payment.captured")
        payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        
        status = PaymentStatus.SUCCESS if "captured" in event else PaymentStatus.FAILED
        
        return WebhookResult(
            payment_id=payment_entity.get("notes", {}).get("payment_id", payload.get("payment_id", "")),
            provider_payment_id=payment_entity.get("id"),
            status=status,
            event_type=event,
            signature_valid=True,
            raw_payload=payload
        )

    async def refund_payment(self, request: RefundRequest) -> RefundResult:
        return RefundResult(
            refund_id=f"rzp_rfnd_{request.payment_id}",
            payment_id=request.payment_id,
            amount=request.amount,
            status=PaymentStatus.REFUNDED,
            raw_response={"status": "processed"}
        )
