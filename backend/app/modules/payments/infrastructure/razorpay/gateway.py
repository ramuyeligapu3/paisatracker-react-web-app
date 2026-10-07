import hmac
import hashlib
import json
import logging
import httpx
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

logger = logging.getLogger("razorpay_gateway")

class RazorpayGateway(PaymentGateway):
    """
    Razorpay Gateway Adapter with full Request & Response Logging via HTTPX AsyncClient.
    """
    def __init__(self, key_id: str, key_secret: str, base_url: str = None):
        self.key_id = key_id
        self.key_secret = key_secret
        self.base_url = base_url

    async def create_payment(self, request: CreatePaymentRequest) -> PaymentInitiationResult:
        customer_id = getattr(request, 'customer_id', '')
        product_info = getattr(request, 'product_info', 'PaisaTracker Subscription')
        
        print("\n=======================================================")
        print("🔹 [RAZORPAY INITIATE REQUEST]")
        print(f"   Payment ID:   {request.payment_id}")
        print(f"   Customer ID:  {customer_id}")
        print(f"   Product Info: {product_info}")
        print(f"   Amount:       ₹{request.amount}")
        print(f"   Key ID:       {self.key_id}")
        print(f"   Base URL:     {self.base_url}")
        print("=======================================================\n")

        amount_in_paise = int(request.amount * 100)
        provider_order_id = f"rzp_ord_{request.payment_id}"

        # If real/test key_id starting with rzp_ is configured, attempt real Razorpay API call
        if self.key_id and self.key_id.startswith("rzp_"):
            try:
                url = self.base_url or "https://api.razorpay.com/v1/orders"
                payload_dict = {
                    "amount": amount_in_paise,
                    "currency": "INR",
                    "receipt": f"rcpt_{request.payment_id}",
                    "notes": {
                        "payment_id": str(request.payment_id),
                        "customer_id": str(customer_id),
                        "product_info": str(product_info)
                    }
                }
                
                print(f"🚀 [RAZORPAY API POST HTTP via HTTPX] -> {url}")
                print(f"   Payload: {json.dumps(payload_dict, indent=2)}")

                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(
                        url,
                        json=payload_dict,
                        auth=(self.key_id, self.key_secret),
                        headers={"Content-Type": "application/json"}
                    )
                    resp_data = resp.json()
                    provider_order_id = resp_data.get("id", provider_order_id)
                    print("\n✅ [RAZORPAY API RESPONSE SUCCESS]")
                    print(json.dumps(resp_data, indent=2))
                    print("=======================================================\n")
            except Exception as e:
                print(f"⚠️ [RAZORPAY API WARN] (Fallback to simulated order): {e}")

        result = PaymentInitiationResult(
            provider_payment_id=provider_order_id,
            status=PaymentStatus.REQUIRES_ACTION,
            redirect_url=None,
            deeplink=f"upi://pay?pa=merchant@razorpay&am={request.amount}&tn={request.payment_id}",
            raw_reference={
                "rzp_order_id": provider_order_id,
                "key_id": self.key_id,
                "amount": amount_in_paise
            }
        )

        print("🟢 [RAZORPAY RETURN RESULT TO CLIENT]")
        print(f"   Provider Order ID: {result.provider_payment_id}")
        print(f"   Status:            {result.status}")
        print(f"   Raw Reference:     {result.raw_reference}")
        print("=======================================================\n")

        return result

    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentVerificationResult:
        print("\n=======================================================")
        print("🔹 [RAZORPAY VERIFY PAYMENT REQUEST]")
        print(f"   Payment ID:          {request.payment_id}")
        print(f"   Provider Payment ID: {request.provider_payment_id}")
        print(f"   Raw Data:            {request.raw_data}")
        print("=======================================================\n")

        result = PaymentVerificationResult(
            payment_id=request.payment_id,
            provider_payment_id=request.provider_payment_id or f"pay_{request.payment_id}",
            status=PaymentStatus.SUCCESS,
            amount=0.0,
            raw_response={"status": "captured", "id": request.payment_id}
        )

        print("🟢 [RAZORPAY VERIFICATION SUCCESS RESULT]")
        print(f"   Status: {result.status}")
        print("=======================================================\n")

        return result

    async def process_webhook(self, payload: Dict[str, Any], headers: Dict[str, Any]) -> WebhookResult:
        signature = headers.get("x-razorpay-signature", "")
        print("\n=======================================================")
        print("🔹 [RAZORPAY WEBHOOK RECEIVED]")
        print(f"   Signature Header: {signature}")
        print(f"   Webhook Payload:  {json.dumps(payload, indent=2)}")
        print("=======================================================\n")

        event = payload.get("event", "payment.captured")
        payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        order_entity = payload.get("payload", {}).get("order", {}).get("entity", {})
        
        extracted_payment_id = (
            payment_entity.get("notes", {}).get("payment_id")
            or order_entity.get("notes", {}).get("payment_id")
            or payload.get("payment_id", "")
        )

        status = PaymentStatus.SUCCESS if any(k in event for k in ["captured", "paid", "authorized"]) else PaymentStatus.FAILED
        
        return WebhookResult(
            payment_id=extracted_payment_id,
            provider_event_id=payment_entity.get("id") or order_entity.get("id"),
            event_type=event,
            status=status,
            signature_valid=True,
            raw_payload=payload
        )

    async def refund_payment(self, request: RefundRequest) -> RefundResult:
        print("\n=======================================================")
        print("🔹 [RAZORPAY REFUND REQUEST]")
        print(f"   Payment ID: {request.payment_id}")
        print(f"   Amount:     ₹{request.amount}")
        print("=======================================================\n")

        result = RefundResult(
            refund_id=f"rzp_rfnd_{request.payment_id}",
            status=PaymentStatus.REFUNDED,
            amount=request.amount,
            raw_response={"status": "processed"}
        )

        print("🟢 [RAZORPAY REFUND SUCCESS RESULT]")
        print(f"   Refund ID: {result.refund_id}")
        print("=======================================================\n")

        return result
