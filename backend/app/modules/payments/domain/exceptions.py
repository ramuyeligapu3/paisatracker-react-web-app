"""Domain exception hierarchy. Each error carries a stable machine code and a
`retryable` hint so callers (API layer, workers) never parse message strings."""
from typing import Optional


class PaymentError(Exception):
    default_code = "payment_error"
    default_retryable = False

    def __init__(self, message: str = "", *, code: Optional[str] = None,
                 retryable: Optional[bool] = None):
        super().__init__(message)
        self.message = message
        self.code = code or self.default_code
        self.retryable = self.default_retryable if retryable is None else retryable


class PaymentValidationError(PaymentError):
    default_code = "validation_error"


class PaymentNotFoundError(PaymentError):
    default_code = "payment_not_found"


class PaymentGatewayError(PaymentError):
    """Provider returned an error / was unreachable."""
    default_code = "gateway_error"


class GatewayUnavailableError(PaymentGatewayError):
    """Gateway not enabled / not configured. Operator problem, not user's."""
    default_code = "gateway_unavailable"


class PaymentTimeoutError(PaymentGatewayError):
    default_code = "gateway_timeout"
    default_retryable = True


class PaymentVerificationError(PaymentError):
    """Signature / hash verification failed. Treat the input as hostile."""
    default_code = "verification_failed"


class InvalidPaymentStateError(PaymentError):
    default_code = "invalid_state"


class DuplicateIdempotencyKeyError(PaymentError):
    default_code = "idempotency_conflict"


class PaymentAmountMismatchError(PaymentError):
    default_code = "amount_mismatch"


class RefundNotAllowedError(PaymentError):
    default_code = "refund_not_allowed"


class EntitlementError(PaymentError):
    default_code = "entitlement_error"
    default_retryable = True
