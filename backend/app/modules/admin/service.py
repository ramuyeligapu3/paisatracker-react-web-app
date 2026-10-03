import asyncio
from typing import Dict, Any
from .repository import AdminRepository
from backend.app.common.utils import AppException
from backend.app.models.models import UserModel, NotificationModel
from backend.app.common.notification_service import send_push_notification

class AdminService:
    def __init__(self, repo: AdminRepository):
        self.repo = repo

    async def get_global_stats(self) -> Dict[str, Any]:
        """
        Retrieves global statistics using MongoDB aggregation pipelines.
        """
        return await self.repo.get_global_stats()

    async def get_all_users(self, page: int = 1, limit: int = 10) -> Dict[str, Any]:
        """
        Retrieves paginated user directory using $facet pipeline.
        """
        skip = (page - 1) * limit
        result = await self.repo.get_all_users_paginated(skip=skip, limit=limit)
        
        users = result["users"]
        total_users = result["total"]
        
        transformed_users = []
        for u in users:
            transformed_users.append({
                "id": u.get("id"),
                "email": u.get("email"),
                "displayName": u.get("display_name") or u.get("displayName") or "",
                "role": u.get("role") or "user",
                "currency": u.get("currency") or "INR",
                "createdAt": u.get("created_at") or u.get("createdAt") or None
            })
            
        return {
            "users": transformed_users,
            "total": total_users,
            "page": page,
            "limit": limit,
            "totalPages": (total_users + limit - 1) // limit if limit > 0 else 1
        }

    async def promote_user(self, user_id: str) -> str:
        user = await self.repo.get_user_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        
        user.role = "super_admin"
        await self.repo.save_user(user)
        return user.email

    async def demote_user(self, user_id: str) -> str:
        user = await self.repo.get_user_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        
        user.role = "user"
        await self.repo.save_user(user)
        return user.email

    async def send_push(self, user_id: str, title: str, body: str) -> None:
        if user_id == "all":
            all_users = await UserModel.find({"email": {"$exists": True, "$ne": None}}).to_list()
            
            notifications = []
            push_tasks = []
            
            for u in all_users:
                notifications.append(NotificationModel(user_id=u, title=title, body=body, type="system"))
                if u.fcm_tokens:
                    push_tasks.append(send_push_notification(u, title, body))
            
            # Execute bulk database insert in a single network call
            if notifications:
                await self.repo.bulk_insert_notifications(notifications)
                
            # Execute push dispatches concurrently
            if push_tasks:
                await asyncio.gather(*push_tasks, return_exceptions=True)
        else:
            user = await self.repo.get_user_by_id(user_id)
            if not user:
                raise AppException(message="User not found", status_code=404)
            
            await NotificationModel(user_id=user, title=title, body=body, type="system").insert()
            await send_push_notification(user, title, body)
