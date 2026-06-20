from fastapi import APIRouter, Depends, HTTPException, status
from beanie import PydanticObjectId
from backend.app.common.utils import *
from backend.app.models.models import NotificationModel, UserModel

notification_router = APIRouter()

@notification_router.get("")
async def get_notifications(current_user_id: str = Depends(get_current_user)):
    user = await UserModel.get(PydanticObjectId(current_user_id))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    notifications = await NotificationModel.find(
        NotificationModel.user_id.id == PydanticObjectId(current_user_id)
    ).sort(-NotificationModel.created_at).to_list()
    
    # Format response payload
    data = []
    for n in notifications:
        data.append({
            "id": str(n.id),
            "title": n.title,
            "body": n.body,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
            "type": n.type
        })
        
    return ORJSONResponse(
        status_code=200,
        content=response(True, data, "Notifications fetched successfully")
    )

@notification_router.get("/unread-count")
async def get_unread_notification_count(current_user_id: str = Depends(get_current_user)):
    user = await UserModel.get(PydanticObjectId(current_user_id))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    count = await NotificationModel.find(
        NotificationModel.user_id.id == PydanticObjectId(current_user_id),
        NotificationModel.is_read == False
    ).count()
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, {"count": count}, "Unread notification count fetched successfully")
    )

@notification_router.patch("/{id}/read")
async def mark_notification_as_read(id: str, current_user_id: str = Depends(get_current_user)):
    notification = await NotificationModel.find_one(
        NotificationModel.id == PydanticObjectId(id),
        NotificationModel.user_id.id == PydanticObjectId(current_user_id)
    )
    if not notification:
        return ORJSONResponse(
            status_code=404,
            content=response(False, message="Notification not found")
        )
        
    notification.is_read = True
    await notification.save()
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, message="Notification marked as read")
    )

@notification_router.delete("/{id}")
async def delete_notification(id: str, current_user_id: str = Depends(get_current_user)):
    notification = await NotificationModel.find_one(
        NotificationModel.id == PydanticObjectId(id),
        NotificationModel.user_id.id == PydanticObjectId(current_user_id)
    )
    if not notification:
        return ORJSONResponse(
            status_code=404,
            content=response(False, message="Notification not found")
        )
        
    await notification.delete()
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, message="Notification deleted successfully")
    )

@notification_router.delete("")
async def clear_all_notifications(current_user_id: str = Depends(get_current_user)):
    await NotificationModel.find(
        NotificationModel.user_id.id == PydanticObjectId(current_user_id)
    ).delete()
    
    return ORJSONResponse(
        status_code=200,
        content=response(True, message="All notifications cleared successfully")
    )
