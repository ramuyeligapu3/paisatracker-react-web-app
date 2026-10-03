# FastAPI Router for Payment Gateway Infrastructure
from fastapi import APIRouter, Header, HTTPException, Request, Depends, status
from typing import Optional, Dict, Any
from pydantic import BaseModel
from .domain.enums import PaymentMethod

from .domain.entities import (
    CreatePaymentRequest,
    VerifyPaymentRequest,
    RefundRequest
)
from .domain.exceptions import (
    PaymentError,
    PaymentGatewayError,
    PaymentVerificationError,
    InvalidPaymentStateError
)
from .infrastructure.registry import gateway_registry
from .repositories.payment_repository import PaymentRepository
from .application.payment_service import PaymentService
from .schemas.payment_schemas import CreatePaymentDTO, PaymentResponseDTO, RefundPaymentDTO
from backend.app.models.models import UserModel
from backend.app.core.security import get_current_admin

router = APIRouter(prefix="/payments", tags=["Payment Gateway Infrastructure"])

def get_payment_service() -> PaymentService:
    repository = PaymentRepository()
    return PaymentService(gateway_registry=gateway_registry, payment_repository=repository)

@router.post("", response_model=PaymentResponseDTO, status_code=status.HTTP_201_CREATED)
async def create_payment(
    dto: CreatePaymentDTO,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    service: PaymentService = Depends(get_payment_service)
):
    """
    Provider-Independent Payment Creation Endpoint.
    Supports Idempotency-Key header to prevent duplicate charges.
    Gateway credentials are loaded dynamically from the MongoDB integrations table.
    """
    try:
        request_entity = CreatePaymentRequest(
            order_id=dto.order_id,
            amount=dto.amount,
            currency=dto.currency,
            customer_id=dto.customer_id,
            customer_name=dto.customer_name,
            customer_email=dto.customer_email,
            customer_phone=dto.customer_phone,
            payment_method=dto.payment_method,
            gateway=dto.gateway,
            return_url=dto.return_url,
            idempotency_key=idempotency_key
        )

        result = await service.create_payment(request_entity)

        return PaymentResponseDTO(
            success=True,
            payment_id=request_entity.payment_id,
            order_id=dto.order_id,
            gateway=dto.gateway,
            status=result.status,
            provider_payment_id=result.provider_payment_id,
            redirect_url=result.redirect_url,
            deeplink=result.deeplink,
            qr_data=result.qr_data,
            raw_reference=result.raw_reference
        )
    except PaymentGatewayError as e:
        raise HTTPException(status_code=400, detail=f"Gateway Error: {str(e)}")
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{payment_id}/verify")
async def verify_payment(
    payment_id: str,
    service: PaymentService = Depends(get_payment_service)
):
    """
    Server-side Payment Verification Endpoint.
    """
    try:
        req = VerifyPaymentRequest(payment_id=payment_id)
        res = await service.verify_payment(req)
        return {
            "success": True,
            "payment_id": payment_id,
            "provider_payment_id": res.provider_payment_id,
            "status": res.status,
            "error_message": res.error_message
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/webhooks/{gateway}")
async def handle_webhook(
    gateway: str,
    request: Request,
    service: PaymentService = Depends(get_payment_service)
):
    """
    Generic Webhook Endpoint for any registered payment gateway adapter.
    """
    try:
        headers = dict(request.headers)
        # Parse payload as form data or JSON based on content type
        content_type = headers.get("content-type", "")
        if "application/x-www-form-urlencoded" in content_type:
            form_data = await request.form()
            payload = dict(form_data)
        else:
            try:
                payload = await request.json()
            except Exception:
                payload = dict(await request.form())

        result = await service.process_webhook(
            gateway_name=gateway,
            payload=payload,
            headers=headers
        )

        return {
            "status": "success",
            "message": "Webhook processed successfully",
            "payment_id": result.payment_id,
            "event_type": result.event_type
        }
    except PaymentVerificationError as e:
        raise HTTPException(status_code=401, detail=f"Webhook signature failure: {str(e)}")
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))

from fastapi.responses import RedirectResponse

from backend.app.core.config import settings

@router.post("/payu/callback")
async def payu_callback(
    request: Request,
    service: PaymentService = Depends(get_payment_service)
):
    """
    PayU Form POST Callback Endpoint (surl / furl).
    Receives PayU form submission after checkout completion and redirects to Frontend GET page.
    """
    frontend_base = settings.FRONTEND_URL.rstrip('/')
    try:
        form_data = await request.form()
        payload = dict(form_data)
        print("\n=======================================================")
        print("PAYU CALLBACK RECEIVED PAYLOAD:", payload)
        print("=======================================================\n")
        payment_id = payload.get("txnid", "")
        status_val = payload.get("status", "").lower()

        if payment_id:
            try:
                # 1. Update status directly from PayU callback payload
                from .infrastructure.payu.mapper import PayUMapper
                mapped_status = PayUMapper.map_status(status_val)
                provider_payment_id = payload.get("mihpayid") or payload.get("payu_id")

                payment_repo = service.repository
                await payment_repo.update_provider_reference(
                    payment_id=payment_id,
                    provider_payment_id=provider_payment_id,
                    status=mapped_status,
                    raw_reference=payload
                )

                # Update user subscription plan if payment is successful
                if mapped_status.value == "success":
                    payment_rec = await payment_repo.get_by_id(payment_id)
                    if payment_rec:
                        from backend.app.models.models import UserModel, PlanModel
                        user = await UserModel.get(payment_rec.customer_id)
                        if user:
                            # Extract plan_id from order_id (e.g. Order_plan_starter_ae875e00 or plan_starter_xxx)
                            order_parts = payment_rec.order_id.split('_')
                            plan_code = "pro"
                            if len(order_parts) >= 2:
                                plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]
                            
                            plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
                            user.plan_id = plan_code
                            user.plan_name = plan_doc.name if plan_doc else plan_code.capitalize()
                            await user.save()

                # 2. Also attempt server verification call
                verify_req = VerifyPaymentRequest(payment_id=payment_id)
                await service.verify_payment(verify_req)
            except Exception as ex:
                print(f"Callback auto-verification error: {ex}")

        target_url = f"{frontend_base}/plans?payment_id={payment_id}&status={status_val}"
        print(f"REDIRECTING TO FRONTEND: {target_url}\n")
        return RedirectResponse(url=target_url, status_code=status.HTTP_303_SEE_OTHER)
    except Exception as e:
        print(f"PayU Callback error: {e}")
        return RedirectResponse(url=f"{frontend_base}/plans?status=failure", status_code=status.HTTP_303_SEE_OTHER)

@router.post("/{payment_id}/refund")
async def refund_payment(
    payment_id: str,
    dto: RefundPaymentDTO,
    service: PaymentService = Depends(get_payment_service)
):
    """
    Initiate Payment Refund.
    """
    try:
        payment = await service.repository.get_by_id(payment_id)
        provider_pay_id = payment.provider_payment_id if payment else None
        req = RefundRequest(payment_id=payment_id, provider_payment_id=provider_pay_id, amount=dto.amount, reason=dto.reason)
        res = await service.refund_payment(req)
        return {
            "success": True,
            "refund_id": res.refund_id,
            "payment_id": payment_id,
            "amount": float(res.amount),
            "status": res.status
        }
    except InvalidPaymentStateError as e:
        raise HTTPException(status_code=422, detail=f"Invalid State Transition: {str(e)}")
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))

class BuyPlanDTO(BaseModel):
    plan_id: str
    gateway: str = "payu"
    return_url: Optional[str] = None

from backend.app.core.security import get_current_user

@router.post("/buy-plan")
async def buy_plan(
    dto: BuyPlanDTO,
    request: Request,
    user_id: str = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service)
):
    """
    User Endpoint: Buy / Subscribe to a Plan using configured Payment Gateway (PayU, Razorpay, etc.).
    """
    from backend.app.models.models import PlanModel, UserModel
    import uuid

    user = await UserModel.get(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    plan = await PlanModel.find_one(PlanModel.plan_id == dto.plan_id.lower().strip())
    if not plan or not plan.is_active:
        raise HTTPException(status_code=404, detail=f"Plan '{dto.plan_id}' not found or inactive.")

    order_id = f"plan_{plan.plan_id}_{uuid.uuid4().hex[:8]}"
    payment_id = f"pay_{uuid.uuid4().hex[:12]}"
    idempotency_key = f"idempotent_{order_id}"

    # Build dynamic callback URL using incoming request scheme & host
    base_url = str(request.base_url).rstrip('/')
    callback_url = f"{base_url}/api/payments/payu/callback"

    payment_req = CreatePaymentRequest(
        payment_id=payment_id,
        order_id=order_id,
        amount=plan.price,
        currency="INR",
        customer_id=str(user.id),
        customer_name=user.display_name or "Subscriber",
        customer_email=user.email or "subscriber@example.com",
        customer_phone="",
        payment_method=PaymentMethod.UPI,
        gateway=dto.gateway,
        return_url=callback_url,
        idempotency_key=idempotency_key
    )

    result = await service.create_payment(payment_req)

    return {
        "success": True,
        "plan_id": plan.plan_id,
        "plan_name": plan.name,
        "price": plan.price,
        "payment_id": payment_req.payment_id,
        "status": result.status,
        "redirect_url": result.redirect_url,
        "deeplink": result.deeplink,
        "raw_reference": result.raw_reference
    }

@router.get("/history")
@router.get("/my-history")
async def get_user_payment_history(
    user_id: str = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service)
):
    """
    User Endpoint: Get user's subscription & transaction payment history.
    """
    records = await service.repository.get_by_customer_id(customer_id=user_id, limit=50)
    history = []
    for r in records:
        history.append({
            "payment_id": r.payment_id,
            "order_id": r.order_id,
            "gateway": r.gateway,
            "provider_payment_id": r.provider_payment_id,
            "amount": r.amount,
            "currency": r.currency,
            "payment_method": r.payment_method,
            "status": r.status,
            "created_at": r.created_at,
            "updated_at": r.updated_at
        })
    return {"success": True, "data": history}

@router.get("/admin/all")
async def get_admin_payments(
    page: int = 1,
    limit: int = 20,
    status_filter: Optional[str] = None,
    admin: dict = Depends(get_current_admin),
    service: PaymentService = Depends(get_payment_service)
):
    """
    Admin Endpoint: Get all system payments with customer details and raw gateway payloads.
    """
    records = await service.repository.get_all_payments(page=page, limit=limit, status=status_filter)
    total_count = await service.repository.count_all_payments(status=status_filter)

    items = []
    for r in records:
        user = await UserModel.get(r.customer_id)
        items.append({
            "id": str(r.id),
            "payment_id": r.payment_id,
            "order_id": r.order_id,
            "customer_id": r.customer_id,
            "customer_email": user.email if user else "Unknown",
            "customer_name": user.display_name if user else "Subscriber",
            "gateway": r.gateway,
            "provider_payment_id": r.provider_payment_id,
            "amount": r.amount,
            "currency": r.currency,
            "payment_method": r.payment_method,
            "status": r.status,
            "failure_message": r.failure_message,
            "raw_gateway_data": r.raw_gateway_data,
            "created_at": r.created_at,
            "updated_at": r.updated_at
        })

    return {
        "success": True,
        "data": {
            "payments": items,
            "total": total_count,
            "page": page,
            "limit": limit
        }
    }


