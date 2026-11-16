import secrets
from datetime import datetime, timedelta

from backend.app.common.utils import *
from backend.app.core.config import settings
from backend.app.core.email import send_email_async, render_reset_password_html, render_welcome_html
from .repository import UserRepository
from .schemas import UserCreate, UserLogin, ForgotPasswordRequest, ResetPasswordRequest
from backend.app.models.models import UserModel

class AuthService:
    def __init__(self, repo: UserRepository):
        self.repo = repo

    async def register(self, user_data: UserCreate) -> UserModel:
        if await self.repo.get_by_email(user_data.email):
            raise AppException(message="Email already exist", status_code=400)
        
        return await self.repo.create_user(
            email=user_data.email,
            password_hash=hash_password(user_data.password)
        )

    async def authenticate(self, credentials: UserLogin) -> UserModel:
        user = await self.repo.get_by_email(credentials.email)
        
        # Handle users without a password (e.g., Google-only signups)
        if not user or not user.password_hash:
            raise AppException(message="Invalid credentials or account requires social login", status_code=400)
            
        if not verify_password(credentials.password, user.password_hash):
           raise AppException(message="Invalid credentials", status_code=400)

        # Check if Two-Factor Authentication is enabled
        if getattr(user, "two_factor_enabled", False):
            from backend.app.common.totp_utils import create_2fa_temp_token
            temp_token = create_2fa_temp_token(str(user.id), user.email)
            return {
                "twoFactorRequired": True,
                "tempToken": temp_token,
                "email": user.email,
                "userId": str(user.id),
                "role": user.role,
            }

        access_token = create_access_token(
            data={"sub": str(user.id), "email": user.email},
            expires_delta=timedelta(minutes=30)
        )
        refresh_token = create_refresh_token({"sub": str(user.id)})

        return {
            "userId": str(user.id),
            "role": user.role,
            "accessToken": access_token,
            "refreshToken": refresh_token
        }

    async def verify_2fa_login(self, temp_token: str, code: str) -> dict:
        from backend.app.common.totp_utils import (
            verify_2fa_temp_token, verify_totp_token, verify_and_consume_backup_code
        )
        user_id, _ = verify_2fa_temp_token(temp_token)
        user = await self.repo.get_by_id(user_id)
        if not user or not getattr(user, "two_factor_enabled", False):
            raise AppException(message="2FA not enabled or user not found", status_code=400)

        is_valid = False
        if user.two_factor_secret:
            is_valid = verify_totp_token(user.two_factor_secret, code)

        if not is_valid and user.two_factor_backup_codes:
            valid_backup, remaining = verify_and_consume_backup_code(user.two_factor_backup_codes, code)
            if valid_backup:
                is_valid = True
                user.two_factor_backup_codes = remaining
                await user.save()

        if not is_valid:
            raise AppException(message="Invalid 6-digit authenticator code or backup code", status_code=400)

        access_token = create_access_token(
            data={"sub": str(user.id), "email": user.email},
            expires_delta=timedelta(minutes=30)
        )
        refresh_token = create_refresh_token({"sub": str(user.id)})

        return {
            "userId": str(user.id),
            "role": user.role,
            "accessToken": access_token,
            "refreshToken": refresh_token
        }


    async def forgot_password(self, email: str) -> None:
        user = await self.repo.get_by_email(email)
        if not user:
            return
        token = secrets.token_urlsafe(32)
        expires = datetime.utcnow() + timedelta(hours=1)
        await self.repo.set_reset_token(email, token, expires)
        reset_link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={token}"
        html = render_reset_password_html(reset_link, settings.APP_NAME)
        await send_email_async(user.email, f"Reset your password – {settings.APP_NAME}", html)

    async def reset_password(self, token: str, new_password: str) -> None:
        user = await self.repo.get_by_reset_token(token)
        if not user:
            raise AppException(message="Invalid or expired reset link", status_code=400)
        if not user.reset_token_expires or user.reset_token_expires < datetime.utcnow():
            raise AppException(message="Reset link has expired", status_code=400)
        await self.repo.update_password(user, hash_password(new_password))

    async def change_password(self, user_id: str, current_password: str, new_password: str) -> None:
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        if not verify_password(current_password, user.password_hash):
            raise AppException(message="Current password is incorrect", status_code=400)
        await self.repo.update_password(user, hash_password(new_password))

    async def google_login(self, id_token_str: str) -> dict:
        from google.oauth2 import id_token
        import httpx
        from google.auth.transport import Request, Response

        class HttpxResponse(Response):
            def __init__(self, status, headers, data):
                self._status = status
                self._headers = headers
                self._data = data

            @property
            def status(self):
                return self._status

            @property
            def headers(self):
                return self._headers

            @property
            def data(self):
                return self._data

        class HttpxRequest(Request):
            def __call__(self, url, method="GET", body=None, headers=None, timeout=None, **kwargs):
                with httpx.Client() as client:
                    resp = client.request(method, url, content=body, headers=headers, timeout=timeout, **kwargs)
                return HttpxResponse(status=resp.status_code, headers=dict(resp.headers), data=resp.content)

        try:
            # Verify the ID token
            idinfo = id_token.verify_oauth2_token(id_token_str, HttpxRequest(), settings.GOOGLE_CLIENT_ID)

            if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
                raise AppException(message="Invalid issuer", status_code=400)

            email = idinfo['email']
            display_name = idinfo.get('name', '')

            # Check if user exists
            user = await self.repo.get_by_email(email)
            if not user:
                # Create user if it doesn't exist
                user = await self.repo.create_user(
                    email=email,
                    password_hash="", # Google users don't have a local password by default
                    display_name=display_name
                )
            
            # If 2FA is enabled for this account, require 2FA challenge
            if getattr(user, "two_factor_enabled", False):
                from backend.app.common.totp_utils import create_2fa_temp_token
                temp_token = create_2fa_temp_token(str(user.id), user.email)
                return {
                    "twoFactorRequired": True,
                    "tempToken": temp_token,
                    "email": user.email,
                    "userId": str(user.id),
                    "role": user.role,
                }

            access_token = create_access_token(
                data={"sub": str(user.id), "email": user.email},
                expires_delta=timedelta(minutes=30)
            )
            refresh_token = create_refresh_token({"sub": str(user.id)})

            return {
                "userId": str(user.id),
                "role": user.role,
                "accessToken": access_token,
                "refreshToken": refresh_token
            }
        except ValueError:
            raise AppException(message="Invalid Google token", status_code=400)
        except Exception as e:
            print(f"Google Login Error: {e}")
            raise AppException(message="Authentication failed", status_code=500)

    async def register_fcm_token(self, user_id: str, token: str) -> None:
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        await self.repo.add_fcm_token(user, token)

    async def unregister_fcm_token(self, user_id: str, token: str) -> None:
        user = await self.repo.get_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        await self.repo.remove_fcm_token(user, token)

    async def send_login_alert(self, user_id: str, ip: str = "127.0.0.1", user_agent: str = ""):
        try:
            from backend.app.models.models import NotificationModel
            from backend.app.common.notification_service import send_push_notification
            import httpx
            
            user = await self.repo.get_by_id(user_id)
            if not user:
                return

            # Parse User-Agent
            device = "Unknown Device"
            if user_agent:
                ua_lower = user_agent.lower()
                os_name = "Unknown OS"
                if "windows" in ua_lower:
                    os_name = "Windows"
                elif "macintosh" in ua_lower or "mac os" in ua_lower:
                    os_name = "macOS"
                elif "iphone" in ua_lower:
                    os_name = "iPhone"
                elif "ipad" in ua_lower:
                    os_name = "iPad"
                elif "android" in ua_lower:
                    os_name = "Android"
                elif "linux" in ua_lower:
                    os_name = "Linux"

                browser_name = "Browser"
                if "chrome" in ua_lower:
                    browser_name = "Chrome"
                elif "safari" in ua_lower:
                    browser_name = "Safari"
                elif "firefox" in ua_lower:
                    browser_name = "Firefox"
                elif "edge" in ua_lower:
                    browser_name = "Edge"
                elif "postman" in ua_lower:
                    browser_name = "Postman"
                elif "expo" in ua_lower:
                    browser_name = "Expo App"

                device = f"{browser_name} on {os_name}"

            # Geolocate IP
            location = "Unknown Location"
            if ip and ip not in ["127.0.0.1", "localhost", "::1"]:
                try:
                    async with httpx.AsyncClient() as client:
                        resp = await client.get(f"http://ip-api.com/json/{ip}", timeout=2.0)
                        if resp.status_code == 200:
                            data = resp.json()
                            if data.get("status") == "success":
                                city = data.get("city", "")
                                country = data.get("countryCode", "")
                                if city and country:
                                    location = f"{city}, {country}"
                                elif city:
                                    location = city
                except Exception:
                    pass
            else:
                location = "Mumbai, IN"  # Fallback for localhost testing to match UI style regex

            title = "Security Alert: New Sign-in"
            body = f"Suspicious login attempt detected from {location} using {device}. Was this you?"
            
            notification = NotificationModel(
                user_id=user,
                title=title,
                body=body,
                type="security"
            )
            await notification.insert()
            
            await send_push_notification(user, title, body)
        except Exception as e:
            print(f"[Login Alert Error]: {e}")