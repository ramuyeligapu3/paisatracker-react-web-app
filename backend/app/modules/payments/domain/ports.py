"""Ports (hexagonal architecture): what the application layer needs from the
outside world. Implementations live in repositories/ and infrastructure/."""
import asyncio
from abc import ABC, abstractmethod
from datetime import datetime
from typing import Any, AbstractSet, Dict, List, Optional, Protocol

from .entities import CustomerProfile, NewPayment, PaymentRecord, PlanInfo
from .enums import PaymentStatus
from .interfaces import PaymentGateway


class GatewayResolver(Protocol):
    async def get(self, name: str) -> PaymentGateway: ...


class EventPublisher(Protocol):
    async def publish(self, event: Any) -> None: ...


class PaymentRepositoryPort(ABC):
    @abstractmethod
    async def create(self, new: NewPayment) -> PaymentRecord:
        """Insert in CREATED. Raise DuplicateIdempotencyKeyError on key clash."""

    @abstractmethod
    async def get(self, payment_id: str) -> Optional[PaymentRecord]: ...

    @abstractmethod
    async def get_by_idempotency_key(self, customer_id: str, key: str) -> Optional[PaymentRecord]: ...

    @abstractmethod
    async def get_by_provider_payment_id(self, gateway: str, provider_payment_id: str) -> Optional[PaymentRecord]: ...

    @abstractmethod
    async def transition(
        self, payment_id: str, target: PaymentStatus, *,
        allowed_from: AbstractSet[PaymentStatus],
        provider_payment_id: Optional[str] = None,
        raw_gateway_data: Optional[Dict[str, Any]] = None,
        failure_code: Optional[str] = None,
        failure_message: Optional[str] = None,
    ) -> Optional[PaymentRecord]:
        """Atomic compare-and-set. Returns the updated record, or None if the
        current status was not in `allowed_from` (someone else won the race)."""

    @abstractmethod
    async def set_gateway_reference(
        self, payment_id: str, *, provider_payment_id: Optional[str] = None,
        raw_gateway_data: Optional[Dict[str, Any]] = None,
    ) -> Optional[PaymentRecord]: ...

    @abstractmethod
    async def record_refund(self, payment_id: str, refund_id: str, amount_minor: int) -> Optional[PaymentRecord]:
        """Atomically add a refund. Returns None if refund_id already recorded."""

    @abstractmethod
    async def log_event(self, *, payment_id: str, gateway: str, event_type: str,
                        event_key: str, payload: Dict[str, Any],
                        signature_valid: bool, event_status: str) -> bool:
        """Append audit event. Returns False if (gateway, event_key) already exists."""

    @abstractmethod
    async def set_entitlement_state(self, payment_id: str, state: str) -> None: ...

    @abstractmethod
    async def find_stale_open(self, *, updated_before: datetime, limit: int) -> List[PaymentRecord]: ...

    @abstractmethod
    async def find_entitlement_pending(self, *, updated_after: datetime,
                                       updated_before: datetime, limit: int) -> List[PaymentRecord]: ...

    @abstractmethod
    async def list_by_customer(self, customer_id: str, limit: int = 50) -> List[PaymentRecord]: ...

    @abstractmethod
    async def list_all(self, page: int = 1, limit: int = 20, status: Optional[str] = None) -> List[PaymentRecord]: ...

    @abstractmethod
    async def count_all(self, status: Optional[str] = None) -> int: ...


class PlanCatalogPort(ABC):
    @abstractmethod
    async def get_plan(self, plan_id: str) -> Optional[PlanInfo]: ...


class CustomerDirectoryPort(ABC):
    @abstractmethod
    async def get_customer(self, customer_id: str) -> Optional[CustomerProfile]: ...

    async def get_customers(self, ids: List[str]) -> Dict[str, CustomerProfile]:
        """Batch lookup (de-duplicated, concurrent) for list screens."""
        unique = list(dict.fromkeys(str(i) for i in ids if i))
        found = await asyncio.gather(*(self.get_customer(i) for i in unique))
        return {i: c for i, c in zip(unique, found) if c is not None}


class EntitlementPort(ABC):
    @abstractmethod
    async def grant(self, customer_id: str, plan_id: str, payment_id: str) -> None:
        """Idempotently give the customer the plan. Raise EntitlementError on failure."""

    @abstractmethod
    async def revoke(self, customer_id: str, plan_id: str, payment_id: str) -> None:
        """Idempotently remove the plan *only if it is still the customer's plan*."""
