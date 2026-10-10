"""Composition root: the one place where concrete classes are wired together."""
from functools import lru_cache
from typing import Optional

from .application.checkout_service import CheckoutService
from .application.entitlement_handler import EntitlementSubscriber
from .application.event_bus import InProcessEventBus
from .application.payment_service import PaymentService
from .application.reconciliation import ReconciliationService
from .infrastructure.http import HttpxTransport
from .infrastructure.provider import GatewayProvider
from .infrastructure.registry import gateway_registry


class PaymentsContainer:
    def __init__(self, *, repository, config_source, plans, customers, entitlements,
                 transport=None, registry=None, gateway_ttl: float = 60.0):
        self.transport = transport or HttpxTransport()
        self.provider = GatewayProvider(config_source, registry or gateway_registry,
                                        self.transport, ttl_seconds=gateway_ttl)
        self.repository = repository
        self.customers = customers
        self.events = InProcessEventBus()
        EntitlementSubscriber(entitlements, repository).register(self.events)
        self.payments = PaymentService(self.provider, repository, self.events)
        self.checkout = CheckoutService(self.payments, plans, customers)
        self.reconciler = ReconciliationService(self.payments, repository)

    async def aclose(self) -> None:
        await self.provider.aclose()


_override: Optional[PaymentsContainer] = None


@lru_cache(maxsize=1)
def _default() -> PaymentsContainer:
    from .infrastructure.app_adapters import (
        BeanieCustomerDirectory, BeanieEntitlements, BeanieGatewayConfigSource, BeaniePlanCatalog)
    from .repositories.payment_repository import PaymentRepository
    return PaymentsContainer(
        repository=PaymentRepository(), config_source=BeanieGatewayConfigSource(),
        plans=BeaniePlanCatalog(), customers=BeanieCustomerDirectory(),
        entitlements=BeanieEntitlements())


def get_container() -> PaymentsContainer:
    return _override or _default()


def set_container(container: Optional[PaymentsContainer]) -> None:
    """Tests / alternative wiring."""
    global _override
    _override = container


async def shutdown_payments() -> None:
    """Call from the FastAPI shutdown/lifespan hook to close pooled HTTP clients."""
    if _override is not None:
        await _override.aclose()
    elif _default.cache_info().currsize:
        await _default().aclose()
