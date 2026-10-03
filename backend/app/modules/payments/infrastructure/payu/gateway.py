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
from ...domain.enums import PaymentStatus, PaymentMethod
from ...domain.exceptions import PaymentGatewayError, PaymentVerificationError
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
        # Prepare PayU request fields
        productinfo = f"Order_{request.order_id}"
        firstname = request.customer_name or "Customer"
        email = request.customer_email or "customer@example.com"
        amount_str = f"{float(request.amount):.2f}"
        
        # Calculate SHA-512 PayU hash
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
            "hash": hash_val,
            "service_provider": "payu_paisa"
        }

        # Add UPI specific parameters per official PayU docs
        if request.payment_method == PaymentMethod.UPI:
            payu_payload["pg"] = "UPI"
            payu_payload["bankcode"] = "UPI"

        # Send request / get checkout config
        init_data = await self.client.initiate_payment(payu_payload)
        return PayUMapper.map_initiation_response(init_data, request.payment_id)

    async def verify_payment(
        self,
        request: VerifyPaymentRequest
    ) -> PaymentVerificationResult:
        # Calculate verification hash for command verify_payment
        verify_hash = self.hash_service.generate_command_hash(
            command="verify_payment",
            var1=request.payment_id
        )
        raw_res = await self.client.verify_payment(request.payment_id, verify_hash)
        return PayUMapper.map_verification_response(raw_res)

    async def process_webhook(
        self,
        payload: Dict[str, Any],
        headers: Dict[str, Any]
    ) -> WebhookResult:
        # Verify PayU reverse hash from webhook / callback payload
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
            udf1=payload.get("udf1", ""),
            udf2=payload.get("udf2", ""),
            udf3=payload.get("udf3", ""),
            udf4=payload.get("udf4", ""),
            udf5=payload.get("udf5", ""),
            additional_charges=additional_charges
        )

        if not is_valid:
            raise PaymentVerificationError("PayU response hash signature verification failed.")

        mapped_status = PayUMapper.map_status(status)
        
        return WebhookResult(
            payment_id=txnid,
            provider_payment_id=str(payload.get("mihpayid") or txnid),
            status=mapped_status,
            event_type=f"payu.payment.{status.lower()}",
            signature_valid=True,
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
        res = await self.client.initiate_refund(
            txnid=request.payment_id,
            amount=amount_str,
            hash_value=refund_hash
        )
        
        status_val = res.get("status")
        success = str(status_val) == "1" or str(status_val).lower() == "success"
        
        return RefundResult(
            refund_id=res.get("request_id") or f"ref_{request.payment_id}",
            payment_id=request.payment_id,
            amount=request.amount,
            status=PaymentStatus.REFUNDED if success else PaymentStatus.FAILED,
            raw_response=res
        )
