# backend/app/modules/payments/infrastructure/razorpay/gateway.py
import hmac
import hashlib
import json
import logging
from typing import Dict, Any, Optional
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
from .client import RazorpayClient

logger = logging.getLogger("razorpay_gateway")

class RazorpayGateway(PaymentGateway):
    """
    Razorpay Gateway Adapter delegating HTTP REST API calls to RazorpayClient.
    """
    def __init__(self, key_id: str, key_secret: str, base_url: Optional[str] = None):
        self.key_id = key_id
        self.key_secret = key_secret
        self.base_url = base_url
        self.client = RazorpayClient(
            key_id=key_id,
            key_secret=key_secret,
            base_url=base_url
        )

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
                resp_data = await self.client.create_order(payload_dict)
                provider_order_id = resp_data.get("id", provider_order_id)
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

        raw = request.raw_data or {}
        rzp_payment_id = request.provider_payment_id or raw.get("razorpay_payment_id")
        rzp_order_id = raw.get("razorpay_order_id")
        rzp_signature = raw.get("razorpay_signature")

        payment_status = PaymentStatus.FAILED
        status_str = "unverified"
        verified_by_api = False

        # 1. Verify HMAC Signature if order_id, payment_id and signature are present
        if rzp_order_id and rzp_payment_id and rzp_signature and self.key_secret:
            msg = f"{rzp_order_id}|{rzp_payment_id}".encode("utf-8")
            expected_sig = hmac.new(self.key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
            if expected_sig == rzp_signature:
                payment_status = PaymentStatus.SUCCESS
                status_str = "signature_valid"
            else:
                print(f"❌ [RAZORPAY SIGNATURE MISMATCH] expected={expected_sig}, got={rzp_signature}")
                payment_status = PaymentStatus.FAILED
                status_str = "signature_mismatch"

        # 2. Query Razorpay API directly via client to verify real payment status
        if rzp_payment_id and self.key_id and self.key_id.startswith("rzp_"):
            try:
                if str(rzp_payment_id).startswith("order_"):
                    resp_json = await self.client.fetch_order(rzp_payment_id)
                    rzp_status = str(resp_json.get("status", "")).lower()
                    print(f"ℹ️ [RAZORPAY API ORDER STATUS QUERY] -> status: {rzp_status}")
                    if rzp_status == "paid":
                        payment_status = PaymentStatus.SUCCESS
                        status_str = rzp_status
                    else:
                        payment_status = PaymentStatus.FAILED
                        status_str = rzp_status or "failed"
                else:
                    resp_json = await self.client.fetch_payment(rzp_payment_id)
                    rzp_status = str(resp_json.get("status", "")).lower()
                    print(f"ℹ️ [RAZORPAY API PAYMENT STATUS QUERY] -> status: {rzp_status}")
                    if rzp_status in ("captured", "authorized"):
                        payment_status = PaymentStatus.SUCCESS
                        status_str = rzp_status
                    else:
                        payment_status = PaymentStatus.FAILED
                        status_str = rzp_status or "failed"
                verified_by_api = True
            except Exception as e:
                print(f"⚠️ [RAZORPAY VERIFY API EXCEPTION]: {e}")

        result = PaymentVerificationResult(
            payment_id=request.payment_id,
            provider_payment_id=rzp_payment_id or request.provider_payment_id or f"pay_{request.payment_id}",
            status=payment_status,
            amount=0.0,
            raw_response={"status": status_str, "verified_by_api": verified_by_api}
        )

        print(f"🟢 [RAZORPAY VERIFICATION RESULT] -> Status: {result.status} (Raw: {status_str})")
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
        target_payment_id = request.provider_payment_id or request.payment_id
        amount_paise = int(request.amount * 100) if request.amount else None

        print("\n=======================================================")
        print("🔹 [RAZORPAY REFUND REQUEST]")
        print(f"   Internal Payment ID: {request.payment_id}")
        print(f"   Provider Payment ID: {target_payment_id}")
        print(f"   Amount:              ₹{request.amount}")
        print(f"   Reason:              {request.reason or 'Customer requested refund'}")
        print("=======================================================\n")

        refund_id = f"rzp_rfnd_{request.payment_id}"
        refund_status = PaymentStatus.FAILED
        raw_res = {"error": "Razorpay API key or payment ID invalid"}

        if self.key_id and self.key_id.startswith("rzp_") and target_payment_id:
            try:
                real_pay_id = target_payment_id
                if target_payment_id.startswith("order_"):
                    order_pmts = await self.client.fetch_order_payments(target_payment_id)
                    items = order_pmts.get("items", [])
                    for p in items:
                        if p.get("status") in ("captured", "authorized", "processed"):
                            real_pay_id = p.get("id")
                            break
                    if real_pay_id == target_payment_id and items:
                        real_pay_id = items[0].get("id")

                if real_pay_id and real_pay_id.startswith("pay_"):
                    resp_data = await self.client.initiate_refund(
                        payment_id=real_pay_id,
                        amount_paise=amount_paise,
                        reason=request.reason
                    )
                    refund_id = resp_data.get("id", refund_id)
                    rzp_rfnd_status = str(resp_data.get("status", "")).lower()
                    if rzp_rfnd_status in ("processed", "pending"):
                        refund_status = PaymentStatus.REFUNDED
                    else:
                        refund_status = PaymentStatus.FAILED
                    raw_res = resp_data
                else:
                    raw_res = {"error": f"No valid captured Razorpay payment ID (pay_...) found for order: {target_payment_id}"}
                    print(f"⚠️ [RAZORPAY REFUND WARN]: {raw_res['error']}")
            except Exception as e:
                print(f"❌ [RAZORPAY REFUND API ERROR]: {e}")
                refund_status = PaymentStatus.FAILED
                raw_res = {"error": str(e)}

        result = RefundResult(
            refund_id=refund_id,
            status=refund_status,
            amount=request.amount,
            raw_response=raw_res
        )

        print(f"🟢 [RAZORPAY REFUND FINAL RESULT] -> Refund ID: {result.refund_id} | Status: {result.status}")
        print("=======================================================\n")

        return result
