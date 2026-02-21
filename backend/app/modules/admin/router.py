from fastapi import APIRouter, Depends, status
from backend.app.models.models import UserModel
from backend.app.core.security import get_current_admin
from backend.app.common.utils import response
from .service import AdminService
from .repository import AdminRepository

admin_router = APIRouter()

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
    """Promotes a user to admin."""
    email = await service.promote_user(user_id)
    return response(success=True, message=f"User {email} promoted to admin")

@admin_router.post("/demote/{user_id}")
async def demote_to_user(
    user_id: str,
    admin: UserModel = Depends(get_current_admin),
    service: AdminService = Depends(get_admin_service)
):
    """Demotes an admin to regular user."""
    email = await service.demote_user(user_id)
    return response(success=True, message=f"User {email} demoted to regular user")
