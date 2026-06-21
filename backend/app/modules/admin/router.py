from fastapi import APIRouter, Depends, status, File, UploadFile, Request
from pydantic import BaseModel
from backend.app.models.models import UserModel
from backend.app.core.security import get_current_admin
from backend.app.common.utils import response
from .service import AdminService
from .repository import AdminRepository

class SendPushRequest(BaseModel):
    userId: str
    title: str
    body: str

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

