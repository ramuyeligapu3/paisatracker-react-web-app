# backend/app/modules/payments/adapters/outbound/providers/payu/gateway.py
from typing import Dict, Any, Optional
from .....domain.ports.payment_gateway_port import PaymentGateway
from .....domain.entities.payment import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)
from .....domain.value_objects.enums import PaymentStatus, PaymentMethod
from .....domain.errors import PaymentGatewayError, PaymentVerificationError
from .hash import PayUHashService
from .client import PayUClient
from .mapper import PayUMapper

class PayUGateway(PaymentGateway):
    """
    PayU Gateway Adapter satisfying domain PaymentGateway interface.
    Encapsulates key, salt, txnid, hash generation, reverse hash check, and PayU APIs.
    """
    def __init__(
        self,
        key: str,
        salt: str,
        environment: str = "test",
        base_url: str = None,
        info_url: str = None
    ):
        self.key = key
        self.salt = salt
        self.hash_service = PayUHashService(key=key, salt=salt)
        self.client = PayUClient(
            key=key,
            salt=salt,
            environment=environment,
            base_url=base_url,
            info_url=info_url
        )

    async def create_payment(
        self,
        request: CreatePaymentRequest
    ) -> PaymentInitiationResult:
        productinfo = f"Order_{request.order_id}"
        firstname = request.customer_name or "Customer"
        email = request.customer_email or "customer@example.com"
        amount_str = f"{float(request.amount):.2f}"
        
        hash_val = self.hash_service.generate_payment_hash(
            txnid=request.payment_id,
            amount=amount_str,
            productinfo=productinfo,
            firstname=firstname,
            email=email
        )
        
        payu_payload = {
            "key": self.key,
            "txnid": request.payment_id,
            "amount": amount_str,
            "productinfo": productinfo,
            "firstname": firstname,
            "email": email,
            "phone": request.customer_phone or "9999999999",
            "surl": request.return_url,
            "furl": request.return_url,
            "hash": hash_val
        }

        if request.upi_app and request.upi_app not in ("payu_web", "payu", "web"):
            payu_payload.update({
                "pg": "UPI",
                "bankcode": "INTENT",
                "txn_s2s_flow": "4",
                "upiAppName": request.upi_app
            })

        init_data = await self.client.initiate_payment(payu_payload)
        return PayUMapper.map_initiation_response(init_data, request.payment_id)

    async def verify_payment(
        self,
        request: VerifyPaymentRequest
    ) -> PaymentVerificationResult:
        verify_hash = self.hash_service.generate_command_hash(
            command="verify_payment",
            var1=request.payment_id
        )
        raw_res = await self.client.verify_payment(request.payment_id, verify_hash)
        return PayUMapper.map_verification_response(raw_res, payment_id=request.payment_id)

    async def process_webhook(
        self,
        payload: Dict[str, Any],
        headers: Dict[str, Any],
        raw_body: Optional[bytes] = None
    ) -> WebhookResult:
        received_hash = payload.get("hash", "")
        status = payload.get("status", "")
        txnid = payload.get("txnid", payload.get("payment_id", ""))
        amount = payload.get("amount", "0.00")
        productinfo = payload.get("productinfo", "")
        firstname = payload.get("firstname", "")
        email = payload.get("email", "")
        additional_charges = payload.get("additionalCharges")

        is_valid = self.hash_service.verify_response_hash(
            received_hash=received_hash,
            status=status,
            txnid=txnid,
            amount=amount,
            productinfo=productinfo,
            firstname=firstname,
            email=email,
            additional_charges=additional_charges,
            response_dict=payload
        )

        domain_status = PayUMapper.map_status(status)

        return WebhookResult(
            payment_id=txnid,
            provider_event_id=payload.get("mihpayid") or payload.get("payuMoneyId"),
            event_type=f"payu.webhook.{status}",
            status=domain_status,
            signature_valid=is_valid,
            raw_payload=payload
        )

    async def refund_payment(
        self,
        request: RefundRequest
    ) -> RefundResult:
        refund_hash = self.hash_service.generate_command_hash(
            command="cancel_refund_transaction",
            var1=request.payment_id
        )
        amount_str = f"{float(request.amount):.2f}"
        raw_res = await self.client.initiate_refund(
            txnid=request.payment_id,
            amount=amount_str,
            hash_value=refund_hash
        )
        
        status_val = raw_res.get("status", 0)
        is_success = str(status_val) == "1" or str(status_val).lower() == "success"
        
        return RefundResult(
            refund_id=str(raw_res.get("request_id") or raw_res.get("mihpayid") or f"ref_{request.payment_id}"),
            status=PaymentStatus.REFUNDED if is_success else PaymentStatus.FAILED,
            amount=request.amount,
            raw_response=raw_res
        )
