"""Gateway port. Adding a provider == implementing this class."""
from abc import ABC, abstractmethod

from .entities import (
    CreatePaymentRequest, PaymentInitiationResult, PaymentVerificationResult,
    RefundRequest, RefundResult, VerifyPaymentRequest, WebhookEnvelope, WebhookResult,
)


class PaymentGateway(ABC):
    name: str = ""

    @abstractmethod
    async def create_payment(self, request: CreatePaymentRequest) -> PaymentInitiationResult:
        """Start a payment session with the provider."""

    @abstractmethod
    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentVerificationResult:
        """Authoritative server-to-server status check. Must never infer FAILED
        from 'not paid yet'."""

    @abstractmethod
    async def parse_webhook(self, envelope: WebhookEnvelope) -> WebhookResult:
        """Verify authenticity (raise PaymentVerificationError) and normalise."""

    @abstractmethod
    async def refund_payment(self, request: RefundRequest) -> RefundResult:
        """Submit a (possibly partial) refund."""

    async def aclose(self) -> None:  # optional resource cleanup
        return None
