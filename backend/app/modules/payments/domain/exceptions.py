# backend/app/modules/payments/domain/exceptions.py

class PaymentError(Exception):
    """Base exception for payment domain errors."""
    pass

class PaymentGatewayError(PaymentError):
    """Raised when payment gateway provider returns an error."""
    pass

class PaymentVerificationError(PaymentError):
    """Raised when payment verification or hash signature fails."""
    pass

class PaymentTimeoutError(PaymentError):
    """Raised when payment gateway request times out."""
    pass

class InvalidPaymentStateError(PaymentError):
    """Raised when an invalid state transition is attempted."""
    pass

class DuplicateIdempotencyKeyError(PaymentError):
    """Raised when duplicate idempotency key is submitted."""
    pass
