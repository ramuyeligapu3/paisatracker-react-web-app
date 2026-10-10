"""Adapters to the host application's models (users, plans, integration
settings). Keeps the payments core free of app-specific imports."""
from decimal import Decimal
from typing import Optional

from backend.app.models.models import IntegrationSettingsModel, PlanModel, UserModel

from ..domain.entities import CustomerProfile, PlanInfo
from ..domain.exceptions import EntitlementError
from ..domain.ports import CustomerDirectoryPort, EntitlementPort, PlanCatalogPort
from .provider import GatewayConfig


class BeanieGatewayConfigSource:
    async def get_enabled(self, provider: str) -> Optional[GatewayConfig]:
        doc = await IntegrationSettingsModel.find_one(
            IntegrationSettingsModel.provider == provider,
            IntegrationSettingsModel.enabled == True)  # noqa: E712
        if not doc:
            return None
        return GatewayConfig(provider=provider, environment=doc.environment or "sandbox",
                             credentials=dict(doc.credentials or {}))


class BeaniePlanCatalog(PlanCatalogPort):
    async def get_plan(self, plan_id: str) -> Optional[PlanInfo]:
        doc = await PlanModel.find_one(PlanModel.plan_id == plan_id)
        if not doc:
            return None
        return PlanInfo(plan_id=doc.plan_id, name=doc.name,
                        price=Decimal(str(doc.price or 0)), is_active=bool(doc.is_active))


class BeanieCustomerDirectory(CustomerDirectoryPort):
    async def get_customer(self, customer_id: str) -> Optional[CustomerProfile]:
        try:
            user = await UserModel.get(customer_id)
        except Exception:  # malformed id
            return None
        if not user:
            return None
        return CustomerProfile(
            customer_id=str(user.id),
            name=getattr(user, "display_name", None) or getattr(user, "name", None) or "Subscriber",
            email=getattr(user, "email", None) or "",
            phone=getattr(user, "phone", None))


class BeanieEntitlements(EntitlementPort):
    async def grant(self, customer_id: str, plan_id: str, payment_id: str) -> None:
        user = await UserModel.get(customer_id)
        if not user:
            raise EntitlementError(f"User {customer_id} not found")
        plan = await PlanModel.find_one(PlanModel.plan_id == plan_id)
        if not plan:  # never write a plan id that does not exist
            raise EntitlementError(f"Plan '{plan_id}' not found")
        if user.plan_id == plan_id:
            return  # idempotent
        user.plan_id, user.plan_name = plan.plan_id, plan.name
        await user.save()

    async def revoke(self, customer_id: str, plan_id: str, payment_id: str) -> None:
        user = await UserModel.get(customer_id)
        if not user or user.plan_id != plan_id:
            return  # user already moved to another plan: leave it alone
        user.plan_id, user.plan_name = "free", "Free"
        await user.save()
