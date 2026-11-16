import asyncio
from backend.app.common.utils import *
from backend.app.core.config import settings
from backend.app.core.security import verify_refresh_token
from backend.app.core.email import send_email_async, render_welcome_html
from .schemas import UserCreate, UserLogin, ForgotPasswordRequest, ResetPasswordRequest, ProfileUpdate, ChangePasswordRequest, FCMTokenRequest, TwoFactorLoginRequest
from .service import AuthService
from .repository import UserRepository

auth_router = APIRouter()

def get_auth_service():
    return AuthService(UserRepository())


@auth_router.get("/me")
async def get_me(current_user: str = Depends(get_current_user), service: AuthService = Depends(get_auth_service)):
    user = await service.repo.get_by_id(current_user)
    if not user:
        raise AppException(message="User not found", status_code=404)
    return ORJSONResponse(
        status_code=200,
        content=response(
            True,
            {
                "email": user.email,
                "display_name": user.display_name or "",
                "currency": user.currency or "INR",
                "email_digest": user.email_digest if user.email_digest is not None else True,
                "role": user.role,
                "plan_id": getattr(user, "plan_id", "free") or "free",
                "plan_name": getattr(user, "plan_name", "Free Plan") or "Free Plan",
            },
            "Profile fetched",
        ),
    )


@auth_router.patch("/profile")
async def update_profile(
    body: ProfileUpdate,
    current_user: str = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    user = await service.repo.get_by_id(current_user)
    if not user:
        raise AppException(message="User not found", status_code=404)
    await service.repo.update_profile(
        user,
        display_name=body.display_name,
        currency=body.currency,
        email_digest=body.email_digest if body.email_digest is not None else None,
    )
    return ORJSONResponse(status_code=200, content=response(True, None, "Profile updated"))


@auth_router.patch("/change-password")
async def change_password(
    body: ChangePasswordRequest,
    current_user: str = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    await service.change_password(current_user, body.current_password, body.new_password)
    return ORJSONResponse(status_code=200, content=response(True, None, "Password updated"))

@auth_router.post("/signup")
async def signup(user: UserCreate, service: AuthService = Depends(get_auth_service)):
    await service.register(user)
    login_url = f"{settings.FRONTEND_URL.rstrip('/')}/login"
    welcome_html = render_welcome_html(user.email, settings.APP_NAME, login_url)
    await send_email_async(user.email, f"Welcome to {settings.APP_NAME}", welcome_html)
    return ORJSONResponse(
        status_code=200,
        content=response(True, None, "User created successfully")
    )

   
@auth_router.post("/login")
async def login(request: Request, credentials: UserLogin, service: AuthService = Depends(get_auth_service)):
    user = await service.authenticate(credentials)
    
    # Handle Two-Factor Authentication requirement
    if user.get("twoFactorRequired"):
        return ORJSONResponse(
            status_code=200,
            content=response(
                True,
                {
                    "twoFactorRequired": True,
                    "tempToken": user.get("tempToken"),
                    "email": user.get("email"),
                    "userId": user.get("userId"),
                    "role": user.get("role"),
                },
                "Two-factor authentication required"
            )
        )

    # Extract IP and User-Agent
    x_forwarded = request.headers.get("x-forwarded-for")
    if x_forwarded:
        ip = x_forwarded.split(",")[0].strip()
    else:
        ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "")
    
    asyncio.create_task(service.send_login_alert(user.get("userId"), ip, user_agent))
    
    res=ORJSONResponse(status_code=200, content=response(True, {"userId":user.get("userId"), "accessToken":user.get("accessToken"), "role":user.get("role"),"refreshToken":user.get("refreshToken")}, "Login Successful"))
    # Use secure=False when frontend is localhost so cookie is sent over HTTP
    is_local = "localhost" in settings.FRONTEND_URL or "127.0.0.1" in settings.FRONTEND_URL
    res.set_cookie(
            key="refreshToken",
            value=user["refreshToken"],
            httponly=True,
            secure=not is_local,
            samesite="Lax",
            path="/",
            max_age=60 * 60 * 24 * 7,  # 7 days
        )
    return res


@auth_router.post("/2fa/verify-login")
async def verify_2fa_login(
    request: Request,
    payload: TwoFactorLoginRequest,
    service: AuthService = Depends(get_auth_service)
):
    user = await service.verify_2fa_login(payload.temp_token, payload.code)
    
    # Extract IP and User-Agent
    x_forwarded = request.headers.get("x-forwarded-for")
    if x_forwarded:
        ip = x_forwarded.split(",")[0].strip()
    else:
        ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "")
    
    asyncio.create_task(service.send_login_alert(user.get("userId"), ip, user_agent))
    
    res = ORJSONResponse(
        status_code=200,
        content=response(
            True,
            {
                "userId": user.get("userId"),
                "accessToken": user.get("accessToken"),
                "role": user.get("role"),
                "refreshToken": user.get("refreshToken")
            },
            "2FA Login Successful"
        )
    )
    is_local = "localhost" in settings.FRONTEND_URL or "127.0.0.1" in settings.FRONTEND_URL
    res.set_cookie(
        key="refreshToken",
        value=user["refreshToken"],
        httponly=True,
        secure=not is_local,
        samesite="Lax",
        path="/",
        max_age=60 * 60 * 24 * 7,
    )
    return res

@auth_router.post("/refresh")
async def refresh_token(request: Request):
    refresh_token_val = request.cookies.get("refreshToken")
    if not refresh_token_val:
        raise AppException(message="Refresh token missing", status_code=401)
    payload = verify_refresh_token(refresh_token_val)
    user_id = payload.get("sub")
    if not user_id:
        raise AppException(message="Invalid token", status_code=401)
    new_access_token = create_access_token(data={"sub": user_id})
    return ORJSONResponse(
        status_code=200,
        content=response(True, {"accessToken": new_access_token}, "Token refreshed"),
    )


@auth_router.post("/forgot-password")
async def forgot_password(body: ForgotPasswordRequest, service: AuthService = Depends(get_auth_service)):
    await service.forgot_password(body.email)
    return ORJSONResponse(
        status_code=200,
        content=response(True, message="If an account exists with this email, you will receive a reset link.")
    )


@auth_router.post("/reset-password")
async def reset_password(body: ResetPasswordRequest, service: AuthService = Depends(get_auth_service)):
    await service.reset_password(body.token, body.new_password)
    return ORJSONResponse(
        status_code=200,
        content=response(True, message="Password has been reset. You can sign in with your new password.")
    )

@auth_router.post("/google")
async def google_login(request: Request, body: dict, service: AuthService = Depends(get_auth_service)):
    credential = body.get("credential")
    if not credential:
        raise AppException(message="Credential missing", status_code=400)
    
    user_data = await service.google_login(credential)
    
    # Handle Two-Factor Authentication requirement
    if user_data.get("twoFactorRequired"):
        return ORJSONResponse(
            status_code=200,
            content=response(
                True,
                {
                    "twoFactorRequired": True,
                    "tempToken": user_data.get("tempToken"),
                    "email": user_data.get("email"),
                    "userId": user_data.get("userId"),
                    "role": user_data.get("role"),
                },
                "Two-factor authentication required"
            )
        )

    # Extract IP and User-Agent
    x_forwarded = request.headers.get("x-forwarded-for")
    if x_forwarded:
        ip = x_forwarded.split(",")[0].strip()
    else:
        ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "")
    
    asyncio.create_task(service.send_login_alert(user_data.get("userId"), ip, user_agent))
    res = ORJSONResponse(
        status_code=200, 
        content=response(True, {
            "userId": user_data.get("userId"), 
            "accessToken": user_data.get("accessToken"), 
            "role": user_data.get("role"),
            "refreshToken": user_data.get("refreshToken")
        }, "Login Successful")
    )
    
    is_local = "localhost" in settings.FRONTEND_URL or "127.0.0.1" in settings.FRONTEND_URL
    res.set_cookie(
        key="refreshToken",
        value=user_data["refreshToken"],
        httponly=True,
        secure=not is_local,
        samesite="Lax",
        path="/",
        max_age=60 * 60 * 24 * 7,
    )
    return res


@auth_router.post("/register-fcm-token")
async def register_fcm_token(
    body: FCMTokenRequest,
    current_user: str = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service)
):
    await service.register_fcm_token(current_user, body.token)
    return ORJSONResponse(status_code=200, content=response(True, None, "FCM Token registered successfully"))


@auth_router.post("/unregister-fcm-token")
async def unregister_fcm_token(
    body: FCMTokenRequest,
    current_user: str = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service)
):
    await service.unregister_fcm_token(current_user, body.token)
    return ORJSONResponse(status_code=200, content=response(True, None, "FCM Token unregistered successfully"))

    
@auth_router.get("/apk-url")
async def get_apk_url():
    from backend.app.models.models import AppSettingsModel
    settings_doc = await AppSettingsModel.find_one(AppSettingsModel.key == "global")
    apk_url = settings_doc.apk_url if (settings_doc and settings_doc.apk_url) else "https://expo.dev"
    return ORJSONResponse(status_code=200, content={"success": True, "apk_url": apk_url})


@auth_router.get("/me")
async def get_me(current_user_id: str = Depends(get_current_user)):
    from backend.app.models.models import UserModel
    from beanie import PydanticObjectId
    try:
        user = await UserModel.get(PydanticObjectId(current_user_id))
    except Exception:
        user = await UserModel.find_one(UserModel.id == current_user_id)
        
    if not user:
        raise AppException(message="User not found", status_code=404)
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, {
            "userId": str(user.id),
            "email": user.email,
            "displayName": user.display_name,
            "role": user.role or "user"
        }, "User profile fetched successfully")
    )


@auth_router.get("/public-plans")
async def get_public_plans():
    """Returns active subscription plans for user view."""
    from backend.app.models.models import PlanModel
    plans = await PlanModel.find(PlanModel.is_active == True).to_list()
    result = [
        {
            "plan_id": p.plan_id,
            "name": p.name,
            "price": p.price,
            "billing_cycle": p.billing_cycle,
            "features": p.features,
            "is_active": p.is_active
        }
        for p in plans
    ]
    return response(success=True, data=result, message="Public plans fetched successfully")