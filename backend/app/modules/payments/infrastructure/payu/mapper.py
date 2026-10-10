import re
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, Optional

from ...domain.entities import PaymentInitiationResult, PaymentVerificationResult
from ...domain.enums import PaymentStatus

_SUCCESS = {"success", "captured", "1"}
_FAILED = {"failure", "failed", "bounced", "error"}
_CANCELLED = {"cancelled", "canceled", "usercancelled", "user cancelled", "user_cancelled"}
_EXPIRED = {"expired"}


def _dec(v: Any) -> Optional[Decimal]:
    try:
        return Decimal(str(v)) if v not in (None, "") else None
    except InvalidOperation:
        return None


class PayUMapper:
    @staticmethod
    def map_status(raw: Any) -> PaymentStatus:
        s = str(raw or "").lower().strip()
        if s in _SUCCESS:
            return PaymentStatus.SUCCESS
        if s in _FAILED:
            return PaymentStatus.FAILED
        if s in _CANCELLED:
            return PaymentStatus.CANCELLED
        if s in _EXPIRED:
            return PaymentStatus.EXPIRED
        return PaymentStatus.PENDING  # pending/in progress/auth/unknown: stay undecided

    @staticmethod
    def extract_intent_uri(response_json: Any, response_text: str = "") -> Optional[str]:
        if isinstance(response_json, dict):
            found = (response_json.get("intentURIData")
                     or (response_json.get("result") or {}).get("intentURIData")
                     or response_json.get("deeplink"))
            if found:
                return str(found)
        m = re.search(r'intentURIData["\']?\s*[:=]\s*["\']([^"\']+)["\']', response_text or "")
        if m:
            return m.group(1)
        m = re.search(r'(upi://pay\?[^\s"\'<>]+)', response_text or "")
        return m.group(1) if m else None

    @staticmethod
    def map_initiation(*, redirect_url: str, form_params: Dict[str, Any],
                       deeplink: Optional[str], raw: Optional[Dict[str, Any]],
                       payment_id: str) -> PaymentInitiationResult:
        reference = {"redirect_url": redirect_url, "form_params": form_params,
                     "deeplink": deeplink}
        if raw:
            reference["s2s_response"] = raw
        return PaymentInitiationResult(
            status=PaymentStatus.REQUIRES_ACTION,
            provider_payment_id=payment_id,  # placeholder until mihpayid arrives
            redirect_url=redirect_url, deeplink=deeplink,
            raw_reference=reference, payload_form=form_params)

    @staticmethod
    def map_verification(raw: Dict[str, Any], payment_id: str) -> PaymentVerificationResult:
        txns = raw.get("transaction_details")
        txn = next(iter(txns.values()), {}) if isinstance(txns, dict) and txns else {}
        if not isinstance(txn, dict):
            txn = {}
        unmapped = str(txn.get("unmappedstatus") or "").lower().strip()
        status_raw = unmapped if unmapped in ("captured", "usercancelled", "failed", "bounced") \
            else str(txn.get("status") or "pending")
        mihpayid = txn.get("mihpayid")
        return PaymentVerificationResult(
            payment_id=payment_id,
            status=PayUMapper.map_status(status_raw),
            provider_payment_id=str(mihpayid) if mihpayid and str(mihpayid).lower() != "not found" else None,
            amount=_dec(txn.get("transaction_amount") or txn.get("amt")),
            raw_response=raw,
            error_code=(txn.get("error_code") or None),
            error_message=(txn.get("error_Message") or None))
