from fastapi import APIRouter, Depends, status, File, UploadFile, Request
from pydantic import BaseModel
from backend.app.models.models import UserModel
from backend.app.core.security import get_current_admin
from backend.app.common.utils import response
from .service import AdminService
from .repository import AdminRepository
from .banner_routes import admin_banner_router

class SendPushRequest(BaseModel):
    userId: str
    title: str
    body: str

class SetupSuperAdminRequest(BaseModel):
    secretKey: str
    email: str
    password: str
    displayName: str = "Super Admin"

admin_router = APIRouter()
admin_router.include_router(admin_banner_router)

@admin_router.post("/setup")
async def create_super_admin(payload: SetupSuperAdminRequest):
    """Initial one-time endpoint to bootstrap/create a Super Admin account."""
    from backend.app.core.config import settings
    from backend.app.core.security import AppException
    from backend.app.common.utils import hash_password

    if payload.secretKey != settings.SUPER_ADMIN_INIT_KEY:
        raise AppException(message="Invalid secret key for Super Admin setup", status_code=403)

    existing = await UserModel.find_one(UserModel.email == payload.email)
    if existing:
        existing.role = "super_admin"
        existing.password_hash = hash_password(payload.password)
        await existing.save()
        return response(success=True, data={"userId": str(existing.id), "role": existing.role}, message="Existing user upgraded to Super Admin")

    hashed = hash_password(payload.password)
    new_admin = UserModel(
        email=payload.email,
        password_hash=hashed,
        display_name=payload.displayName,
        role="super_admin"
    )
    await new_admin.insert()
    return response(success=True, data={"userId": str(new_admin.id), "role": new_admin.role}, message="Super Admin created successfully")

def get_admin_service():
    return AdminService(AdminRepository())

@admin_router.get("/stats")
async def get_global_stats(
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
):
    """Returns global system-wide statistics."""
    stats = await service.get_global_stats()
    return response(success=True, data=stats, message="Global statistics fetched successfully")

@admin_router.get("/users")
async def get_all_users(
    page: int = 1,
    limit: int = 10,
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
):
    """Returns a list of all users."""
    user_data = await service.get_all_users(page=page, limit=limit)
    return response(success=True, data=user_data, message="User list fetched successfully")

@admin_router.post("/promote/{user_id}")
async def promote_to_admin(
    user_id: str, 
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
):
    """Promotes a user to super_admin."""
    email = await service.promote_user(user_id)
    return response(success=True, message=f"User {email} promoted to super_admin")

@admin_router.post("/demote/{user_id}")
async def demote_to_user(
    user_id: str,
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
    ):
    """Demotes a super_admin to regular user."""
    email = await service.demote_user(user_id)
    return response(success=True, message=f"User {email} demoted to regular user")

class UpdateApkUrlRequest(BaseModel):
    apkUrl: str


@admin_router.post("/send-push")
async def send_custom_push(
    payload: SendPushRequest,
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
):
    """Sends a custom push notification to a specific user or all users."""
    await service.send_push(user_id=payload.userId, title=payload.title, body=payload.body)
    return response(success=True, message="Push notification request dispatched successfully")


@admin_router.post("/apk-url")
async def update_apk_url(
    payload: UpdateApkUrlRequest,
    admin: UserModel = Depends(get_current_admin)
):
    """Updates the dynamic download link for the mobile APK."""
    from backend.app.models.models import AppSettingsModel
    settings_doc = await AppSettingsModel.find_one(AppSettingsModel.key == "global")
    if not settings_doc:
        settings_doc = AppSettingsModel(key="global", apk_url=payload.apkUrl)
    else:
        settings_doc.apk_url = payload.apkUrl
    await settings_doc.save()
    return response(success=True, message="APK download URL updated successfully")


@admin_router.post("/upload-apk")
async def upload_apk(
    request: Request,
    file: UploadFile = File(...),
    admin: UserModel = Depends(get_current_admin)
):
    """Uploads the APK file and saves it in the static folder."""
    import os
    import shutil
    
    # Ensure static directory exists
    os.makedirs("static", exist_ok=True)
    
    # Delete all files in the static folder to clean up old files and save space
    for item in os.listdir("static"):
        item_path = os.path.join("static", item)
        try:
            if os.path.isfile(item_path):
                os.remove(item_path)
            elif os.path.isdir(item_path):
                shutil.rmtree(item_path)
        except Exception:
            pass
            
    file_path = os.path.join("static", "paisatracker.apk")
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Generate the download URL
    base_url = str(request.base_url)
    if not base_url.endswith("/"):
        base_url += "/"
    apk_url = f"{base_url}static/paisatracker.apk"
    
    # Update AppSettingsModel
    from backend.app.models.models import AppSettingsModel
    settings_doc = await AppSettingsModel.find_one(AppSettingsModel.key == "global")
    if not settings_doc:
        settings_doc = AppSettingsModel(key="global", apk_url=apk_url)
    else:
        settings_doc.apk_url = apk_url
    await settings_doc.save()
    
    return response(success=True, data={"apkUrl": apk_url}, message="APK uploaded and URL updated successfully")


class UpdateIntegrationRequest(BaseModel):
    provider: str
    enabled: bool = False
    environment: str = "sandbox"
    credentials: dict = {}


@admin_router.get("/integrations")
async def get_integrations(admin: UserModel = Depends(get_current_admin)):
    """Returns configuration status for third-party integrations persisted in database."""
    from backend.app.models.models import IntegrationSettingsModel
    configs = await IntegrationSettingsModel.find_all().to_list()
    
    result = [
        {
            "provider": c.provider, 
            "enabled": c.enabled, 
            "environment": c.environment, 
            "credentials": c.credentials
        } 
        for c in configs
    ]
    return response(success=True, data=result, message="Integrations fetched successfully")


@admin_router.post("/integrations")
async def update_integration(
    payload: UpdateIntegrationRequest,
    admin: UserModel = Depends(get_current_admin)
):
    """Creates or updates a third-party integration API keys, mode, and state."""
    from backend.app.models.models import IntegrationSettingsModel
    provider_key = payload.provider.strip().lower()
    doc = await IntegrationSettingsModel.find_one(IntegrationSettingsModel.provider == provider_key)
    if not doc:
        doc = IntegrationSettingsModel(
            provider=provider_key,
            enabled=payload.enabled,
            environment=payload.environment,
            credentials=payload.credentials
        )
    else:
        doc.enabled = payload.enabled
        doc.environment = payload.environment
        doc.credentials = payload.credentials
        
    await doc.save()
    return response(success=True, data={"provider": doc.provider, "enabled": doc.enabled, "environment": doc.environment}, message=f"{provider_key.upper()} integration settings saved successfully")


@admin_router.delete("/integrations/{provider}")
async def delete_integration(
    provider: str,
    admin: UserModel = Depends(get_current_admin)
):
    """Deletes/Removes a third-party integration provider configuration."""
    from backend.app.models.models import IntegrationSettingsModel
    provider_key = provider.strip().lower()
    doc = await IntegrationSettingsModel.find_one(IntegrationSettingsModel.provider == provider_key)
    if doc:
        await doc.delete()
    return response(success=True, message=f"Integration provider {provider_key.upper()} removed successfully")


# ── Subscription Plans Management Endpoints ─────────────────────────────────

class PlanRequest(BaseModel):
    plan_id: str
    name: str
    price: float
    billing_cycle: str = "monthly"
    features: list[str] = []
    is_active: bool = True


@admin_router.get("/plans")
async def get_plans(admin: UserModel = Depends(get_current_admin)):
    """Returns all subscription plans from database."""
    from backend.app.models.models import PlanModel
    plans = await PlanModel.find_all().to_list()
    result = [
        {
            "plan_id": p.plan_id,
            "name": p.name,
            "price": p.price,
            "billing_cycle": p.billing_cycle,
            "features": p.features,
            "is_active": p.is_active,
            "created_at": p.created_at
        }
        for p in plans
    ]
    return response(success=True, data=result, message="Subscription plans fetched successfully")


@admin_router.post("/plans")
async def create_or_update_plan(
    payload: PlanRequest,
    admin: UserModel = Depends(get_current_admin)
):
    """Creates or updates a subscription plan."""
    from backend.app.models.models import PlanModel
    clean_plan_id = payload.plan_id.strip().lower().replace(" ", "_")
    doc = await PlanModel.find_one(PlanModel.plan_id == clean_plan_id)
    if not doc:
        doc = PlanModel(
            plan_id=clean_plan_id,
            name=payload.name.strip(),
            price=payload.price,
            billing_cycle=payload.billing_cycle,
            features=payload.features,
            is_active=payload.is_active
        )
    else:
        doc.name = payload.name.strip()
        doc.price = payload.price
        doc.billing_cycle = payload.billing_cycle
        doc.features = payload.features
        doc.is_active = payload.is_active

    await doc.save()
    return response(success=True, data={"plan_id": doc.plan_id, "name": doc.name, "price": doc.price}, message=f"Plan '{doc.name}' saved successfully")


@admin_router.delete("/plans/{plan_id}")
async def delete_plan(
    plan_id: str,
    admin: UserModel = Depends(get_current_admin)
):
    """Deletes a subscription plan."""
    from backend.app.models.models import PlanModel
    clean_plan_id = plan_id.strip().lower()
    doc = await PlanModel.find_one(PlanModel.plan_id == clean_plan_id)
    if doc:
        await doc.delete()
    return response(success=True, message=f"Subscription plan '{clean_plan_id}' deleted successfully")


# ── Two-Factor Authentication (TOTP for Microsoft & Google Authenticator) ──────

class Admin2FAEnableRequest(BaseModel):
    secret: str
    code: str

class Admin2FADisableRequest(BaseModel):
    password: str
    code: str

class Admin2FARegenerateRequest(BaseModel):
    code: str


@admin_router.get("/2fa/status")
async def get_2fa_status(admin: UserModel = Depends(get_current_admin)):
    """Returns the current 2FA status for the Super Admin."""
    return response(
        success=True,
        data={
            "enabled": bool(getattr(admin, "two_factor_enabled", False)),
            "hasSecret": bool(getattr(admin, "two_factor_secret", None)),
            "backupCodesCount": len(getattr(admin, "two_factor_backup_codes", []) or []),
        },
        message="2FA status fetched successfully"
    )


@admin_router.post("/2fa/setup")
async def setup_2fa(admin: UserModel = Depends(get_current_admin)):
    """Generates a new TOTP secret, otpauth provisioning URI, and QR code for Microsoft/Google Authenticator."""
    from backend.app.common.totp_utils import (
        generate_base32_secret, get_provisioning_uri, generate_qr_code_data_url
    )
    secret = generate_base32_secret()
    uri = get_provisioning_uri(secret, admin.email, issuer="PaisaTracker")
    qr_code = generate_qr_code_data_url(uri)
    return response(
        success=True,
        data={
            "secret": secret,
            "otpauthUrl": uri,
            "qrCode": qr_code,
            "email": admin.email,
        },
        message="2FA setup initialized"
    )


@admin_router.post("/2fa/enable")
async def enable_2fa(payload: Admin2FAEnableRequest, admin: UserModel = Depends(get_current_admin)):
    """Verifies the code from Microsoft or Google Authenticator and activates 2FA."""
    from backend.app.common.totp_utils import verify_totp_token, generate_backup_codes
    from backend.app.core.security import AppException

    is_valid = verify_totp_token(payload.secret, payload.code)
    if not is_valid:
        raise AppException(message="Invalid 6-digit code. Please verify the code in your Authenticator app.", status_code=400)

    backup_codes = generate_backup_codes(8)
    admin.two_factor_enabled = True
    admin.two_factor_secret = payload.secret
    admin.two_factor_backup_codes = backup_codes
    await admin.save()

    return response(
        success=True,
        data={
            "enabled": True,
            "backupCodes": backup_codes,
        },
        message="Two-factor authentication enabled successfully!"
    )


@admin_router.post("/2fa/disable")
async def disable_2fa(payload: Admin2FADisableRequest, admin: UserModel = Depends(get_current_admin)):
    """Disables 2FA with password confirmation and current 2FA code."""
    from backend.app.common.utils import verify_password
    from backend.app.common.totp_utils import verify_totp_token, verify_and_consume_backup_code
    from backend.app.core.security import AppException

    if not verify_password(payload.password, admin.password_hash):
        raise AppException(message="Incorrect account password", status_code=400)

    is_valid = False
    if admin.two_factor_secret:
        is_valid = verify_totp_token(admin.two_factor_secret, payload.code)

    if not is_valid and admin.two_factor_backup_codes:
        is_valid, _ = verify_and_consume_backup_code(admin.two_factor_backup_codes, payload.code)

    if not is_valid:
        raise AppException(message="Invalid 6-digit authenticator code or backup code", status_code=400)

    admin.two_factor_enabled = False
    admin.two_factor_secret = None
    admin.two_factor_backup_codes = []
    await admin.save()

    return response(
        success=True,
        data={"enabled": False},
        message="Two-factor authentication disabled successfully"
    )


@admin_router.post("/2fa/regenerate-backup-codes")
async def regenerate_backup_codes(payload: Admin2FARegenerateRequest, admin: UserModel = Depends(get_current_admin)):
    """Regenerates a fresh set of 8 backup recovery codes."""
    from backend.app.common.totp_utils import verify_totp_token, generate_backup_codes
    from backend.app.core.security import AppException

    if not getattr(admin, "two_factor_enabled", False) or not admin.two_factor_secret:
        raise AppException(message="2FA is not enabled on this account", status_code=400)

    if not verify_totp_token(admin.two_factor_secret, payload.code):
        raise AppException(message="Invalid authenticator code", status_code=400)

    new_codes = generate_backup_codes(8)
    admin.two_factor_backup_codes = new_codes
    await admin.save()

    return response(
        success=True,
        data={"backupCodes": new_codes},
        message="New backup recovery codes generated successfully"
    )


