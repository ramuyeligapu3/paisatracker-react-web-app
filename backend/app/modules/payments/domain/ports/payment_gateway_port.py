# backend/app/modules/payments/domain/ports/payment_gateway_port.py
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional
from ..entities.payment import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)

class PaymentGateway(ABC):
    """
    Abstract Domain Port for Payment Gateway Providers (PayU, Razorpay, etc.).
    Follows Dependency Inversion Principle.
    """

    @abstractmethod
    async def create_payment(
        self,
        request: CreatePaymentRequest
    ) -> PaymentInitiationResult:
        """Initiates a payment session with the provider."""
        pass

    @abstractmethod
    async def verify_payment(
        self,
        request: VerifyPaymentRequest,
    ) -> PaymentVerificationResult:
        """Performs server-side verification of payment status."""
        pass

    @abstractmethod
    async def process_webhook(
        self,
        payload: Dict[str, Any],
        headers: Dict[str, Any],
        raw_body: Optional[bytes] = None
    ) -> WebhookResult:
        """Validates signature and normalizes webhook payload."""
        pass

    @abstractmethod
    async def refund_payment(
        self,
        request: RefundRequest,
    ) -> RefundResult:
        """Executes a refund for a successful payment."""
        pass
