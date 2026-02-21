from .repository import AdminRepository
from backend.app.common.utils import AppException

class AdminService:
    def __init__(self, repo: AdminRepository):
        self.repo = repo

    async def get_global_stats(self) -> dict:
        total_users = await self.repo.count_users()
        total_transactions = await self.repo.count_transactions()
        total_volume = await self.repo.get_total_volume()
        
        return {
            "totalUsers": total_users,
            "totalTransactions": total_transactions,
            "totalVolume": round(total_volume, 2),
        }

    async def get_all_users(self, page: int = 1, limit: int = 10) -> dict:
        skip = (page - 1) * limit
        users = await self.repo.get_all_users_safe(skip=skip, limit=limit)
        total_users = await self.repo.count_users()
        
        # Transform data to match frontend expectations
        transformed_users = []
        for u in users:
            transformed_users.append({
                "id": u.get("id"),
                "email": u.get("email"),
                "displayName": u.get("display_name") or u.get("displayName") or "",
                "role": u.get("role") or "user",
                "currency": u.get("currency") or "INR"
            })
            
        return {
            "users": transformed_users,
            "total": total_users,
            "page": page,
            "limit": limit,
            "totalPages": (total_users + limit - 1) // limit
        }

    async def promote_user(self, user_id: str) -> str:
        user = await self.repo.get_user_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        
        user.role = "admin"
        await self.repo.save_user(user)
        return user.email

    async def demote_user(self, user_id: str) -> str:
        user = await self.repo.get_user_by_id(user_id)
        if not user:
            raise AppException(message="User not found", status_code=404)
        
        user.role = "user"
        await self.repo.save_user(user)
        return user.email
