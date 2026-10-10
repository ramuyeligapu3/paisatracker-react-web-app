"""Log/audit hygiene: never emit secrets or raw PII."""
import re
from typing import Any

_SENSITIVE = re.compile(
    r"(salt|secret|password|passwd|token|signature|authorization|api_?key|cvv|card_?num|hash)", re.I)
_PII = re.compile(r"(email|phone|firstname|vpa)", re.I)


def mask_email(value: str) -> str:
    if "@" not in value:
        return "***"
    local, _, domain = value.partition("@")
    return f"{local[:1]}***@{domain}"


def mask_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    return f"******{digits[-4:]}" if len(digits) >= 4 else "***"


def redact(obj: Any, *, mask_pii: bool = True) -> Any:
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            ks = str(k)
            if _SENSITIVE.search(ks):
                out[k] = "***"
            elif mask_pii and _PII.search(ks) and isinstance(v, str):
                out[k] = mask_email(v) if "mail" in ks.lower() else (
                    mask_phone(v) if "phone" in ks.lower() else "***")
            else:
                out[k] = redact(v, mask_pii=mask_pii)
        return out
    if isinstance(obj, list):
        return [redact(i, mask_pii=mask_pii) for i in obj]
    return obj
