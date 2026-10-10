"""Use case: buy a plan. Prices come ONLY from the plan catalog; the client
never supplies amount, customer identity, or order id."""
import uuid
from dataclasses import dataclass
from typing import Optional

from ..domain.entities import CreatePaymentRequest, PaymentCreation, PlanInfo
from ..domain.enums import PaymentMethod
from ..domain.exceptions import PaymentValidationError
from ..domain.plans import build_order_id
from ..domain.ports import CustomerDirectoryPort, PlanCatalogPort
from .payment_service import PaymentService


@dataclass(frozen=True)
class PlanCheckout:
    plan: PlanInfo
    creation: PaymentCreation


class CheckoutService:
    def __init__(self, payments: PaymentService, plans: PlanCatalogPort,
                 customers: CustomerDirectoryPort):
        self._payments = payments
        self._plans = plans
        self._customers = customers

    async def buy_plan(
        self, *, customer_id: str, plan_id: str, gateway: str, return_url: str,
        payment_method: PaymentMethod = PaymentMethod.UNKNOWN,
        upi_app: Optional[str] = None, idempotency_key: Optional[str] = None,
        currency: str = "INR",
    ) -> PlanCheckout:
        customer = await self._customers.get_customer(customer_id)
        if customer is None:
            raise PaymentValidationError("Customer not found", code="customer_not_found")

        plan = await self._plans.get_plan((plan_id or "").lower().strip())
        if plan is None or not plan.is_active:
            raise PaymentValidationError(f"Plan '{plan_id}' not found or inactive",
                                         code="plan_not_found")
        if plan.price <= 0:
            raise PaymentValidationError("This plan does not require payment",
                                         code="plan_not_payable")

        creation = await self._payments.create_payment(CreatePaymentRequest(
            order_id=build_order_id(plan.plan_id, uuid.uuid4().hex[:8]),
            amount=plan.price, currency=currency,
            customer_id=customer.customer_id, customer_name=customer.name or "Subscriber",
            customer_email=customer.email, customer_phone=customer.phone,
            payment_method=payment_method, gateway=gateway, return_url=return_url,
            product_info=f"{plan.name} subscription",
            idempotency_key=idempotency_key, upi_app=upi_app,
            metadata={"plan_id": plan.plan_id},
        ))
        return PlanCheckout(plan=plan, creation=creation)
