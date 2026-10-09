# backend/app/modules/payments/bootstrap/dependencies.py
from .provider_factory import gateway_registry
from ..adapters.outbound.persistence.payment_repository import PaymentRepository
from ..application.services.payment_service import PaymentService

def get_payment_service() -> PaymentService:
    repository = PaymentRepository()
    return PaymentService(gateway_registry=gateway_registry, payment_repository=repository)
