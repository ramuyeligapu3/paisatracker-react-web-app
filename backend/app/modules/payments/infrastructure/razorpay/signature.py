import hashlib
import hmac


def _hmac(secret: str, message: bytes) -> str:
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_checkout_signature(key_secret: str, order_id: str, payment_id: str, signature: str) -> bool:
    """Checkout success callback: HMAC_SHA256(order_id|payment_id) with the API key secret."""
    if not (key_secret and order_id and payment_id and signature):
        return False
    return hmac.compare_digest(_hmac(key_secret, f"{order_id}|{payment_id}".encode()), signature)


def verify_webhook_signature(webhook_secret: str, raw_body: bytes, signature: str) -> bool:
    """Webhook: HMAC_SHA256(raw body) with the *webhook* secret (different from API secret)."""
    if not (webhook_secret and signature):
        return False
    return hmac.compare_digest(_hmac(webhook_secret, raw_body), signature)
