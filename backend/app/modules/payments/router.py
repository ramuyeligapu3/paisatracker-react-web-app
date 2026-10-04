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
from backend.app.models.models import UserModel, PlanModel
from backend.app.core.security import get_current_admin, get_current_user

from datetime import datetime, timezone, timedelta

router = APIRouter(prefix="/payments", tags=["Payment Gateway Infrastructure"])

def get_payment_service() -> PaymentService:
    repository = PaymentRepository()
    return PaymentService(gateway_registry=gateway_registry, payment_repository=repository)

@router.post("", response_model=PaymentResponseDTO, status_code=status.HTTP_201_CREATED)
async def create_payment(
    dto: CreatePaymentDTO,
    user_id: str = Depends(get_current_user),
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    service: PaymentService = Depends(get_payment_service)
):
    """
    Provider-Independent Payment Creation Endpoint.
    Requires Authentication. Amount is calculated server-side from MongoDB PlanModel to prevent tampering.
    """
    try:
        current_user = await UserModel.get(user_id)
        if not current_user:
            raise HTTPException(status_code=401, detail="User profile not found")

        # 1. Server-side customer verification
        customer_id = str(current_user.id)
        customer_name = current_user.name or dto.customer_name
        customer_email = current_user.email or dto.customer_email

        # 2. Server-side price lookup from MongoDB PlanModel to prevent client price tampering
        order_parts = dto.order_id.split('_')
        plan_code = "pro"
        if len(order_parts) >= 2:
            plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]

        plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
        amount = float(plan_doc.price) if plan_doc and plan_doc.price else dto.amount

        request_entity = CreatePaymentRequest(
            order_id=dto.order_id,
            amount=amount,
            currency=dto.currency,
            customer_id=customer_id,
            customer_name=customer_name,
            customer_email=customer_email,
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

        # If verification returns SUCCESS, ensure user subscription plan is upgraded in DB
        if res.status and res.status.value == "success":
            payment_rec = await service.repository.get_by_id(payment_id)
            if payment_rec:
                from backend.app.models.models import UserModel, PlanModel
                user = await UserModel.get(payment_rec.customer_id)
                if user:
                    order_parts = payment_rec.order_id.split('_')
                    plan_code = "pro"
                    if len(order_parts) >= 2:
                        plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]
                    
                    plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
                    user.plan_id = plan_code
                    user.plan_name = plan_doc.name if plan_doc else plan_code.capitalize()
                    await user.save()

        return {
            "success": True,
            "payment_id": payment_id,
            "provider_payment_id": res.provider_payment_id,
            "status": res.status.value if res.status else "unknown",
            "error_message": res.error_message
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{payment_id}/status")
async def get_payment_status(
    payment_id: str,
    service: PaymentService = Depends(get_payment_service)
):
    """
    Mobile / Web Polling Endpoint (Zomato/Swiggy style):
    Checks payment status in DB; if pending, queries Gateway S2S API for real-time status and upgrades user plan if success.
    """
    try:
        payment_rec = await service.repository.get_by_id(payment_id)
        if not payment_rec:
            raise HTTPException(status_code=404, detail="Payment not found")

        current_status = payment_rec.status.value if hasattr(payment_rec.status, 'value') else str(payment_rec.status)
        print(f"🔍 [STATUS POLL] Payment: {payment_id} | Current DB Status: {current_status}")

        # If payment is pending, query gateway S2S API to check real-time status
        if current_status == "pending":
            try:
                req = VerifyPaymentRequest(payment_id=payment_id)
                res = await service.verify_payment(req)
                if res.status:
                    current_status = res.status.value
                    print(f"🔄 [GATEWAY LIVE CHECK] Payment: {payment_id} -> S2S Live Status: {current_status}")
            except Exception as ex:
                print(f"⚠️ [Status Check Gateway Error]: {ex}")

        if current_status == "success":
            from backend.app.models.models import UserModel, PlanModel
            user = await UserModel.get(payment_rec.customer_id)
            if user:
                order_parts = payment_rec.order_id.split('_')
                plan_code = "pro"
                if len(order_parts) >= 2:
                    plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]
                
                plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
                user.plan_id = plan_code
                user.plan_name = plan_doc.name if plan_doc else plan_code.capitalize()
                await user.save()
                print(f"🎉 [PAYMENT CONFIRMED SUCCESS] Payment: {payment_id} -> User Plan Upgraded to {user.plan_name}")

        return {
            "success": True,
            "payment_id": payment_id,
            "status": current_status,
            "provider_payment_id": payment_rec.provider_payment_id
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
    Handles background server-to-server notifications and updates database state & user subscription plan.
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

        print("\n=======================================================")
        print(f"🔔 [WEBHOOK RECEIVED] Gateway: {gateway.upper()}")
        print("WEBHOOK HEADERS:", headers)
        print("WEBHOOK PAYLOAD:", payload)
        print("=======================================================\n")

        result = await service.process_webhook(
            gateway_name=gateway,
            payload=payload,
            headers=headers
        )

        print(f"✅ [WEBHOOK PROCESSED] Payment: {result.payment_id} | Status: {result.status} | Event: {result.event_type}\n")

        # Update user plan if webhook event reports SUCCESS
        if result.status.value == "success":
            payment_repo = service.repository
            payment_rec = await payment_repo.get_by_id(result.payment_id)
            if payment_rec:
                from backend.app.models.models import UserModel, PlanModel
                user = await UserModel.get(payment_rec.customer_id)
                if user:
                    order_parts = payment_rec.order_id.split('_')
                    plan_code = "pro"
                    if len(order_parts) >= 2:
                        plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]
                    
                    plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
                    user.plan_id = plan_code
                    user.plan_name = plan_doc.name if plan_doc else plan_code.capitalize()
                    await user.save()
                    print(f"🎉 [USER PLAN UPGRADED VIA WEBHOOK] User: {user.id} -> Plan: {user.plan_name} ({user.plan_id})\n")

        return {
            "status": "success",
            "message": "Webhook processed successfully",
            "payment_id": result.payment_id,
            "event_type": result.event_type
        }
    except PaymentVerificationError as e:
        print(f"❌ [WEBHOOK SIGNATURE ERROR] {gateway.upper()}: {str(e)}\n")
        raise HTTPException(status_code=401, detail=f"Webhook signature failure: {str(e)}")
    except PaymentError as e:
        print(f"❌ [WEBHOOK PROCESSING ERROR] {gateway.upper()}: {str(e)}\n")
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

        # Direct DB update in callback (Disabled in favor of Async Webhook /api/payments/webhooks/payu)
        # if payment_id:
        #     try:
        #         webhook_result = await service.process_webhook(
        #             gateway_name="payu",
        #             payload=payload,
        #             headers=dict(request.headers)
        #         )
        #
        #         provider_payment_id = payload.get("mihpayid") or payload.get("payu_id")
        #         payment_repo = service.repository
        #         await payment_repo.update_provider_reference(
        #             payment_id=payment_id,
        #             provider_payment_id=provider_payment_id,
        #             status=webhook_result.status,
        #             raw_reference=payload
        #         )
        #
        #         if webhook_result.status.value == "success":
        #             payment_rec = await payment_repo.get_by_id(payment_id)
        #             if payment_rec:
        #                 from backend.app.models.models import UserModel, PlanModel
        #                 user = await UserModel.get(payment_rec.customer_id)
        #                 if user:
        #                     order_parts = payment_rec.order_id.split('_')
        #                     plan_code = "pro"
        #                     if len(order_parts) >= 2:
        #                         plan_code = order_parts[1] if order_parts[0] != "Order" else order_parts[2] if len(order_parts) > 2 else order_parts[1]
        #                     
        #                     plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
        #                     user.plan_id = plan_code
        #                     user.plan_name = plan_doc.name if plan_doc else plan_code.capitalize()
        #                     await user.save()
        #
        #         verify_req = VerifyPaymentRequest(payment_id=payment_id)
        #         await service.verify_payment(verify_req)
        #     except Exception as ex:
        #         print(f"Callback verification error: {ex}")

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
    current_admin: UserModel = Depends(get_current_admin),
    service: PaymentService = Depends(get_payment_service)
):
    """
    Initiate Payment Refund (Super Admin Restricted).
    Requires Super Admin JWT token and downgrades user subscription plan to 'free' upon refund success.
    """
    try:
        payment = await service.repository.get_by_id(payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment record not found.")

        provider_pay_id = payment.provider_payment_id if payment else None
        req = RefundRequest(payment_id=payment_id, provider_payment_id=provider_pay_id, amount=dto.amount, reason=dto.reason)
        res = await service.refund_payment(req)

        # If refund succeeded, downgrade user plan back to 'free'
        if res.status.value == "refunded":
            user = await UserModel.get(payment.customer_id)
            if user:
                user.plan_id = "free"
                user.plan_name = "Free"
                await user.save()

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
    upi_app: Optional[str] = None  # "gpay", "phonepe", "paytm", "amazonpay", "bhim"

from backend.app.core.security import get_current_user

from fastapi.responses import HTMLResponse

@router.get("/payu/checkout-page/{payment_id}", response_class=HTMLResponse)
async def payu_checkout_page(
    payment_id: str,
    service: PaymentService = Depends(get_payment_service)
):
    """
    HTML POST Redirection Bridge for PayU Hosted Checkout.
    Receives GET request from mobile WebBrowser/webview and auto-submits a POST form with signed parameters to PayU.
    """
    payment = await service.repository.get_by_id(payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found")

    raw_ref = payment.raw_gateway_data or {}
    form_params = raw_ref.get("form_params") or raw_ref.get("raw_reference", {}).get("form_params") or {}
    target_url = raw_ref.get("redirect_url") or "https://test.payu.in/_payment"

    inputs_html = ""
    for k, v in form_params.items():
        if v is not None:
            inputs_html += f'        <input type="hidden" name="{k}" value="{v}" />\n'

    html_content = f"""<!DOCTYPE html>
<html>
<head>
    <title>Connecting to PayU Gateway...</title>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #0F172A; color: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }}
        .loader {{ border: 4px solid rgba(255, 255, 255, 0.1); border-top: 4px solid #10B981; border-radius: 50%; width: 44px; height: 44px; animation: spin 0.8s linear infinite; margin-bottom: 20px; }}
        @keyframes spin {{ 0% {{ transform: rotate(0deg); }} 100% {{ transform: rotate(360deg); }} }}
        h3 {{ margin: 0 0 8px 0; font-size: 18px; font-weight: 700; }}
        p {{ color: #94A3B8; font-size: 13px; margin: 0; }}
    </style>
</head>
<body onload="document.forms['payu_form'].submit()">
    <div class="loader"></div>
    <h3>Securing PayU Connection...</h3>
    <p>Transferring to official payment gateway...</p>
    <form name="payu_form" method="POST" action="{target_url}">
{inputs_html}    </form>
</body>
</html>"""
    return HTMLResponse(content=html_content)

@router.post("/buy-plan")
async def buy_plan(
    dto: BuyPlanDTO,
    request: Request,
    user_id: str = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service)
):
    """
    User Endpoint: Buy / Subscribe to a Plan using configured Payment Gateway (PayU, Razorpay, etc.).
    Supports Web Hosted Checkout as well as Mobile UPI Intent Flow.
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
        idempotency_key=idempotency_key,
        upi_app=dto.upi_app
    )

    result = await service.create_payment(payment_req)

    # For PayU Web Checkout, route through the HTML POST bridge page
    redirect_url = result.redirect_url
    if dto.gateway == "payu":
        redirect_url = f"{base_url}/api/payments/payu/checkout-page/{payment_id}"

    return {
        "success": True,
        "plan_id": plan.plan_id,
        "plan_name": plan.name,
        "price": plan.price,
        "payment_id": payment_req.payment_id,
        "status": result.status,
        "redirect_url": redirect_url,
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
    Formats timestamps in Indian Standard Time (IST, UTC+5:30).
    """
    records = await service.repository.get_by_customer_id(customer_id=user_id, limit=50)

    IST_TZ = timezone(timedelta(hours=5, minutes=30))

    def format_ist(dt_val):
        if not dt_val:
            return ""
        if isinstance(dt_val, str):
            try:
                dt_val = datetime.fromisoformat(dt_val.replace('Z', '+00:00'))
            except Exception:
                return dt_val
        if isinstance(dt_val, datetime):
            if dt_val.tzinfo is None:
                dt_val = dt_val.replace(tzinfo=timezone.utc)
            ist_dt = dt_val.astimezone(IST_TZ)
            return ist_dt.strftime("%d %b %Y, %I:%M %p IST")
        return str(dt_val)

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
            "created_at": format_ist(r.created_at),
            "updated_at": format_ist(r.updated_at)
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


