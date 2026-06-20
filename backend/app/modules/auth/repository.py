from datetime import datetime
from typing import Optional
from backend.app.models.models import UserModel

class UserRepository:
    async def get_by_email(self, email: str) -> UserModel | None:
        return await UserModel.find_one(UserModel.email == email)

    async def get_by_id(self, user_id: str) -> UserModel | None:
        try:
            from beanie import PydanticObjectId
            return await UserModel.get(PydanticObjectId(user_id))
        except Exception:
            return None

    async def get_by_reset_token(self, token: str) -> UserModel | None:
        return await UserModel.find_one(UserModel.reset_token == token)

    async def create_user(self, email: str, password_hash: str, display_name: Optional[str] = None) -> UserModel:
        user = UserModel(email=email, password_hash=password_hash, display_name=display_name)
        await user.insert()
        return user

    async def set_reset_token(self, email: str, token: str, expires: datetime) -> UserModel | None:
        user = await self.get_by_email(email)
        if not user:
            return None
        user.reset_token = token
        user.reset_token_expires = expires
        await user.save()
        return user

    async def clear_reset_token(self, user: UserModel) -> None:
        user.reset_token = None
        user.reset_token_expires = None
        await user.save()

    async def update_password(self, user: UserModel, password_hash: str) -> None:
        user.password_hash = password_hash
        user.reset_token = None
        user.reset_token_expires = None
        await user.save()

    async def update_profile(
        self,
        user: UserModel,
        display_name: Optional[str] = None,
        currency: Optional[str] = None,
        email_digest: Optional[bool] = None,
    ) -> UserModel:
        if display_name is not None:
            user.display_name = display_name
        if currency is not None:
            user.currency = currency
        if email_digest is not None:
            user.email_digest = email_digest
        await user.save()
        return user

    async def add_fcm_token(self, user: UserModel, token: str) -> UserModel:
        if user.fcm_tokens is None:
            user.fcm_tokens = []
        if token not in user.fcm_tokens:
            user.fcm_tokens.append(token)
            await user.save()
        return user

    async def remove_fcm_token(self, user: UserModel, token: str) -> UserModel:
        if user.fcm_tokens and token in user.fcm_tokens:
            user.fcm_tokens.remove(token)
            await user.save()
        return user