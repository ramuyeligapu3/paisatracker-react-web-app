# backend/app/modules/payments/domain/interfaces.py
from abc import ABC, abstractmethod
from typing import Dict, Any
from .entities import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)

class PaymentGateway(ABC):

    @abstractmethod
    async def create_payment(
        self,
        request: CreatePaymentRequest,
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
