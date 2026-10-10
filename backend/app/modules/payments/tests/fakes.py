"""Test doubles. InMemoryRepository mirrors the Mongo repository's atomic
semantics (status-guarded CAS, unique keys) and yields to the event loop so
concurrency tests really interleave."""
import asyncio
from dataclasses import replace
from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional

from ..domain.clock import utcnow
from ..domain.entities import (
    CustomerProfile, NewPayment, PaymentInitiationResult, PaymentRecord, PaymentVerificationResult,
    PlanInfo, RefundResult, WebhookResult,
)
from ..domain.enums import OPEN_STATUSES, PaymentStatus
from ..domain.exceptions import DuplicateIdempotencyKeyError, EntitlementError, PaymentGatewayError
from ..domain.interfaces import PaymentGateway
from ..domain.ports import (
    CustomerDirectoryPort, EntitlementPort, PaymentRepositoryPort, PlanCatalogPort,
)
from ..infrastructure.http import HttpResponse


class InMemoryRepository(PaymentRepositoryPort):
    def __init__(self) -> None:
        self.records: Dict[str, PaymentRecord] = {}
        self.events: Dict[tuple, dict] = {}

    async def create(self, new: NewPayment) -> PaymentRecord:
        await asyncio.sleep(0)
        if new.idempotency_key and any(
                r.customer_id == new.customer_id and r.idempotency_key == new.idempotency_key
                for r in self.records.values()):
            raise DuplicateIdempotencyKeyError("dup")
        now = utcnow()
        rec = PaymentRecord(
            payment_id=new.payment_id, order_id=new.order_id, customer_id=new.customer_id,
            gateway=new.gateway, amount=new.amount, currency=new.currency,
            status=PaymentStatus.CREATED, payment_method=new.payment_method,
            idempotency_key=new.idempotency_key, metadata=dict(new.metadata),
            created_at=now, updated_at=now)
        self.records[new.payment_id] = rec
        return rec

    async def get(self, payment_id):
        return self.records.get(payment_id)

    async def get_by_idempotency_key(self, customer_id, key):
        return next((r for r in self.records.values()
                     if r.customer_id == customer_id and r.idempotency_key == key), None)

    async def get_by_provider_payment_id(self, gateway, provider_payment_id):
        return next((r for r in self.records.values()
                     if r.gateway == gateway and r.provider_payment_id == provider_payment_id), None)

    async def transition(self, payment_id, target, *, allowed_from, provider_payment_id=None,
                         raw_gateway_data=None, failure_code=None, failure_message=None):
        await asyncio.sleep(0)  # yield BEFORE the atomic check-and-set
        rec = self.records.get(payment_id)
        if rec is None or rec.status not in allowed_from:
            return None
        changes: Dict[str, Any] = {"status": target, "updated_at": utcnow()}
        if provider_payment_id:
            changes["provider_payment_id"] = provider_payment_id
        if raw_gateway_data is not None:
            changes["raw_gateway_data"] = raw_gateway_data
        if failure_code:
            changes["failure_code"] = failure_code
        if failure_message:
            changes["failure_message"] = failure_message
        self.records[payment_id] = replace(rec, **changes)
        return self.records[payment_id]

    async def set_gateway_reference(self, payment_id, *, provider_payment_id=None, raw_gateway_data=None):
        rec = self.records.get(payment_id)
        if rec is None:
            return None
        changes: Dict[str, Any] = {}
        if provider_payment_id:
            changes["provider_payment_id"] = provider_payment_id
        if raw_gateway_data is not None:
            changes["raw_gateway_data"] = raw_gateway_data
        self.records[payment_id] = replace(rec, **changes)
        return self.records[payment_id]

    async def record_refund(self, payment_id, refund_id, amount_minor):
        await asyncio.sleep(0)
        rec = self.records.get(payment_id)
        if rec is None or refund_id in rec.refund_ids:
            return None
        self.records[payment_id] = replace(
            rec, refunded_minor=rec.refunded_minor + amount_minor,
            refund_ids=[*rec.refund_ids, refund_id], updated_at=utcnow())
        return self.records[payment_id]

    async def log_event(self, *, payment_id, gateway, event_type, event_key, payload,
                        signature_valid, event_status):
        k = (gateway, event_key)
        if k in self.events:
            return False
        self.events[k] = dict(payment_id=payment_id, event_type=event_type, status=event_status)
        return True

    async def set_entitlement_state(self, payment_id, state):
        rec = self.records.get(payment_id)
        if rec:
            self.records[payment_id] = replace(rec, entitlement_state=state)

    async def find_stale_open(self, *, updated_before, limit):
        return [r for r in self.records.values()
                if r.status in OPEN_STATUSES and r.updated_at < updated_before][:limit]

    async def find_entitlement_pending(self, *, updated_after, updated_before, limit):
        out = []
        for r in self.records.values():
            if not (updated_after <= r.updated_at < updated_before):
                continue
            if (r.status == PaymentStatus.SUCCESS and r.entitlement_state != "applied") or \
               (r.status == PaymentStatus.REFUNDED and r.entitlement_state != "revoked"):
                out.append(r)
        return out[:limit]

    async def list_by_customer(self, customer_id, limit=50):
        return [r for r in self.records.values() if r.customer_id == customer_id][:limit]

    async def list_all(self, page=1, limit=20, status=None):
        return list(self.records.values())

    async def count_all(self, status=None):
        return len(self.records)

    def age(self, payment_id: str, by: timedelta) -> None:
        r = self.records[payment_id]
        self.records[payment_id] = replace(r, created_at=r.created_at - by, updated_at=r.updated_at - by)


class FakeGateway(PaymentGateway):
    name = "fake"

    def __init__(self) -> None:
        self.create_result = PaymentInitiationResult(
            status=PaymentStatus.REQUIRES_ACTION, provider_payment_id="prov_1",
            redirect_url="https://pay.example/checkout", raw_reference={"redirect_url": "https://pay.example/checkout"})
        self.create_error: Optional[Exception] = None
        self.verify_result: Optional[PaymentVerificationResult] = None
        self.webhook_result: Optional[WebhookResult] = None
        self.webhook_error: Optional[Exception] = None
        self.refund_result: Optional[RefundResult] = None
        self.calls: List[str] = []
        self.refund_requests = []

    async def create_payment(self, request):
        self.calls.append("create")
        if self.create_error:
            raise self.create_error
        return self.create_result

    async def verify_payment(self, request):
        self.calls.append("verify")
        return self.verify_result

    async def parse_webhook(self, envelope):
        self.calls.append("webhook")
        if self.webhook_error:
            raise self.webhook_error
        return self.webhook_result

    async def refund_payment(self, request):
        self.calls.append("refund")
        self.refund_requests.append(request)
        return self.refund_result


class FakeResolver:
    def __init__(self, gateway: PaymentGateway):
        self.gateway = gateway

    async def get(self, name: str):
        return self.gateway


class RecordingEntitlements(EntitlementPort):
    def __init__(self) -> None:
        self.grants: List[tuple] = []
        self.revokes: List[tuple] = []
        self.fail_next_grant = False

    async def grant(self, customer_id, plan_id, payment_id):
        if self.fail_next_grant:
            self.fail_next_grant = False
            raise EntitlementError("db down")
        self.grants.append((customer_id, plan_id, payment_id))

    async def revoke(self, customer_id, plan_id, payment_id):
        self.revokes.append((customer_id, plan_id, payment_id))


class FakePlans(PlanCatalogPort):
    def __init__(self) -> None:
        self.plans = {
            "pro": PlanInfo("pro", "Pro", Decimal("499.00")),
            "pro_monthly": PlanInfo("pro_monthly", "Pro Monthly", Decimal("199.00")),
            "free": PlanInfo("free", "Free", Decimal("0")),
            "old": PlanInfo("old", "Old", Decimal("99"), is_active=False),
        }

    async def get_plan(self, plan_id):
        return self.plans.get(plan_id)


class FakeCustomers(CustomerDirectoryPort):
    async def get_customer(self, customer_id):
        if customer_id == "missing":
            return None
        return CustomerProfile(customer_id, "Asha", "asha@example.com", "9876543210")


class FakeTransport:
    """Scripted HTTP transport. responses: list of HttpResponse | Exception, consumed in order."""

    def __init__(self, responses=None):
        self.responses = list(responses or [])
        self.requests: List[dict] = []

    def queue(self, *items):
        self.responses.extend(items)

    async def request(self, method, url, *, data=None, json_body=None, headers=None, auth=None):
        self.requests.append(dict(method=method, url=url, data=data, json=json_body, auth=auth))
        item = self.responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    async def aclose(self):
        pass


def json_response(obj, status=200) -> HttpResponse:
    import json
    return HttpResponse(status, json.dumps(obj).encode())
