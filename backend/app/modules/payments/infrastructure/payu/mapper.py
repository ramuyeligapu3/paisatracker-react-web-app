from typing import Any, Dict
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

class PayUMapper:
    @staticmethod
    def map_status(payu_status: str) -> PaymentStatus:
        status = str(payu_status or "").lower().strip()
        if status in ("success", "captured", "1"):
            return PaymentStatus.SUCCESS
        elif status in ("pending", "in_progress", "in progress", "initiated", "unknown", "requires_action"):
            return PaymentStatus.PENDING
        elif status in ("failure", "failed", "bounced", "error"):
            return PaymentStatus.FAILED
        elif status in ("cancelled", "user_cancelled"):
            return PaymentStatus.CANCELLED
        elif status in ("expired"):
            return PaymentStatus.EXPIRED
        elif status in ("refunded", "refund"):
            return PaymentStatus.REFUNDED
        return PaymentStatus.PENDING  # Default to PENDING for unknown/in-progress gateway states

    @staticmethod
    def map_initiation_response(
        raw_response: Dict[str, Any],
        payment_id: str
    ) -> PaymentInitiationResult:
        # PayU returns redirect form parameters or checkout URL / deeplink
        redirect_url = raw_response.get("redirect_url")
        deeplink = raw_response.get("deeplink") or raw_response.get("intentURIData")
        qr_data = raw_response.get("qr_data")
        provider_txn_id = raw_response.get("mihpayid") or raw_response.get("payu_id") or payment_id
        payload_form = raw_response.get("form_params")

        return PaymentInitiationResult(
            provider_payment_id=str(provider_txn_id) if provider_txn_id else None,
            status=PaymentStatus.REQUIRES_ACTION if (redirect_url or deeplink or qr_data) else PaymentStatus.PENDING,
            redirect_url=redirect_url,
            deeplink=deeplink,
            qr_data=qr_data,
            raw_reference=raw_response,
            payload_form=payload_form
        )

    @staticmethod
    def map_verification_response(
        raw_response: Dict[str, Any],
        payment_id: str = ""
    ) -> PaymentVerificationResult:
        # Extract transaction status from verify API response
        txns = raw_response.get("transaction_details", {})
        txn_data = next(iter(txns.values()), {}) if isinstance(txns, dict) and txns else raw_response
        
        unmapped = str(txn_data.get("unmappedstatus") or raw_response.get("unmappedstatus") or "").lower().strip()
        status_str = str(txn_data.get("status") or raw_response.get("status") or "pending").lower().strip()

        if unmapped in ("captured", "success"):
            status_str = "captured"
        elif unmapped in ("in progress", "in_progress", "initiated", "pending"):
            status_str = "pending"

        domain_status = PayUMapper.map_status(status_str)
        amount_val = float(txn_data.get("transaction_amount") or txn_data.get("amt") or 0.0)
        
        return PaymentVerificationResult(
            payment_id=payment_id or str(txn_data.get("txnid") or ""),
            provider_payment_id=str(txn_data.get("mihpayid") or txn_data.get("payuid") or ""),
            status=domain_status,
            amount=amount_val,
            raw_response=raw_response
        )
