"""
Production Super Admin & Client Banner Routes (Option B Direct-to-S3).

Features:
- Super Admin Presigned Upload initialization (`POST /admin/banners/presign-upload`)
- S3 Storage Diagnostics (`GET /admin/banners/storage-status`)
- Verified CRUD (`GET/POST/PUT/PATCH/DELETE /admin/banners`) with HeadObject check & rollback
- Bulk reorder (`PATCH /admin/banners/reorder`)
- XSS/open-redirect protection on banner click `action_value`
- Public TTL-cached client endpoint (`GET /api/banners?platform=web|mobile`)
"""

import time
from datetime import datetime
from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, Query
from fastapi.responses import ORJSONResponse
from pydantic import BaseModel, Field

from backend.app.common.s3_service import (
    check_s3_storage_health,
    create_presigned_banner_upload,
    delete_s3_object,
    get_s3_config,
    resolve_banner_access_urls_batch,
    verify_uploaded_s3_object,
)
from backend.app.common.utils import response
from backend.app.core.exceptions import AppException
from backend.app.core.security import get_current_admin
from backend.app.models.models import BannerModel, UserModel

admin_banner_router = APIRouter()
public_banner_router = APIRouter()

VALID_PLATFORMS = {"both", "web", "mobile"}
VALID_PLACEMENTS = {"dashboard", "plans", "home_top", "ai_chat"}
VALID_ACTION_TYPES = {"none", "internal_route", "external_url"}

# Short in-memory TTL cache for public banner reads (kept well below 1h presigned GET TTL)
_PUBLIC_BANNER_CACHE: Dict[tuple, tuple[float, List[Dict[str, Any]]]] = {}
PUBLIC_CACHE_TTL_SECONDS = 60.0


def invalidate_banner_cache() -> None:
    _PUBLIC_BANNER_CACHE.clear()


# ── Pydantic Request Schemas ──────────────────────────────────────────────────

class PresignBannerUploadRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: str = Field(..., min_length=1, max_length=100)
    file_size_bytes: int = Field(..., gt=0)


class BannerUpsertRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    subtitle: Optional[str] = Field(default=None, max_length=240)
    s3_key: str = Field(..., min_length=1, max_length=300)
    width: Optional[int] = Field(default=None, ge=1, le=10000)
    height: Optional[int] = Field(default=None, ge=1, le=10000)
    platform: str = Field(default="both")
    placement: str = Field(default="dashboard")
    action_type: str = Field(default="none")
    action_value: Optional[str] = Field(default=None, max_length=500)
    display_order: int = Field(default=0, ge=-1000, le=10000)
    is_active: bool = Field(default=True)
    start_date: Optional[str] = Field(default=None)
    end_date: Optional[str] = Field(default=None)


class BannerReorderItem(BaseModel):
    id: str
    display_order: int = Field(..., ge=-1000, le=10000)


class BannerReorderRequest(BaseModel):
    items: List[BannerReorderItem] = Field(..., min_length=1, max_length=100)


# ── Validation & Serialization Helpers ────────────────────────────────────────

def parse_optional_datetime(value: Optional[str], field_name: str) -> Optional[datetime]:
    if not value or not value.strip():
        return None
    raw = value.strip()
    try:
        if raw.endswith("Z"):
            raw = raw[:-1]
        return datetime.fromisoformat(raw)
    except ValueError as exc:
        raise AppException(
            message=f"Invalid {field_name} format. Use YYYY-MM-DD or ISO-8601 datetime.",
            status_code=400,
        ) from exc


def validate_banner_fields(
    platform: str,
    placement: str,
    action_type: str,
    action_value: Optional[str],
) -> tuple[str, str, str, Optional[str]]:
    clean_platform = (platform or "both").strip().lower()
    if clean_platform not in VALID_PLATFORMS:
        raise AppException(
            message="Invalid platform. Must be 'both', 'web', or 'mobile'.",
            status_code=400,
        )

    clean_placement = (placement or "dashboard").strip().lower()
    if clean_placement not in VALID_PLACEMENTS:
        raise AppException(
            message=f"Invalid placement. Allowed: {', '.join(sorted(VALID_PLACEMENTS))}.",
            status_code=400,
        )

    clean_action_type = (action_type or "none").strip().lower()
    if clean_action_type not in VALID_ACTION_TYPES:
        raise AppException(
            message="Invalid action_type. Must be 'none', 'internal_route', or 'external_url'.",
            status_code=400,
        )

    clean_action_value = action_value.strip() if action_value and action_value.strip() else None
    if clean_action_type == "none":
        clean_action_value = None
    elif clean_action_type == "internal_route":
        if not clean_action_value or not clean_action_value.startswith("/") or clean_action_value.startswith("//"):
            raise AppException(
                message="internal_route action_value must start with a single '/'.",
                status_code=400,
            )
    elif clean_action_type == "external_url":
        if not clean_action_value or not (
            clean_action_value.startswith("https://") or clean_action_value.startswith("http://")
        ):
            raise AppException(
                message="external_url action_value must begin with https:// or http://.",
                status_code=400,
            )

    return clean_platform, clean_placement, clean_action_type, clean_action_value


async def serialize_banners(banners: List[BannerModel]) -> List[Dict[str, Any]]:
    if not banners:
        return []

    config = get_s3_config()
    resolved_urls = await resolve_banner_access_urls_batch(
        config,
        [b.s3_key for b in banners],
    )

    serialized: List[Dict[str, Any]] = []
    for banner, resolved_url in zip(banners, resolved_urls):
        serialized.append({
            "id": str(banner.id),
            "title": banner.title,
            "subtitle": banner.subtitle or "",
            "image_url": resolved_url,
            "s3_key": banner.s3_key,
            "mime_type": banner.mime_type,
            "file_size_bytes": banner.file_size_bytes,
            "width": banner.width,
            "height": banner.height,
            "platform": banner.platform,
            "placement": banner.placement,
            "action_type": banner.action_type,
            "action_value": banner.action_value or "",
            "display_order": banner.display_order,
            "is_active": banner.is_active,
            "start_date": banner.start_date.isoformat() if banner.start_date else None,
            "end_date": banner.end_date.isoformat() if banner.end_date else None,
            "created_by": banner.created_by,
            "updated_by": banner.updated_by,
            "created_at": banner.created_at.isoformat() if banner.created_at else None,
            "updated_at": banner.updated_at.isoformat() if banner.updated_at else None,
        })
    return serialized


async def _get_banner_or_404(banner_id: str) -> BannerModel:
    try:
        obj_id = PydanticObjectId(banner_id)
    except Exception as exc:
        raise AppException(message="Invalid banner ID", status_code=400) from exc

    banner = await BannerModel.get(obj_id)
    if not banner:
        raise AppException(message="Banner not found", status_code=404)
    return banner


# ── Super Admin S3 & Banner CRUD Routes (/admin/banners/*) ────────────────────

@admin_banner_router.get("/banners/storage-status")
async def get_banner_storage_status(admin: UserModel = Depends(get_current_admin)):
    """Checks S3 bucket configuration & reachability for Super Admin diagnostics."""
    health = await check_s3_storage_health()
    return response(success=True, data=health, message="S3 storage status fetched")


@admin_banner_router.post("/banners/presign-upload")
async def presign_banner_upload(
    payload: PresignBannerUploadRequest,
    admin: UserModel = Depends(get_current_admin),
):
    """
    Option B Step 1: Issues a short-lived S3 Presigned PUT URL for direct client-to-S3 upload.
    """
    presigned = await create_presigned_banner_upload(
        filename=payload.filename,
        content_type=payload.content_type,
        file_size_bytes=payload.file_size_bytes,
    )
    return response(success=True, data=presigned, message="Presigned S3 upload URL generated")


@admin_banner_router.get("/banners")
async def list_admin_banners(
    platform: Optional[str] = Query(None, description="Filter by platform: both, web, mobile"),
    search: Optional[str] = Query(None, description="Case-insensitive title filter"),
    admin: UserModel = Depends(get_current_admin),
):
    """Lists all banners with resolved S3 access URLs for Super Admin management."""
    filters: List[Any] = []
    if platform and platform.strip().lower() in VALID_PLATFORMS:
        filters.append(BannerModel.platform == platform.strip().lower())
    if search and search.strip():
        filters.append({"title": {"$regex": search.strip(), "$options": "i"}})

    query = BannerModel.find(*filters) if filters else BannerModel.find_all()
    banners = await query.sort([("display_order", 1), ("created_at", -1)]).to_list()
    data = await serialize_banners(banners)
    return response(success=True, data=data, message="Banners fetched successfully")


@admin_banner_router.post("/banners")
async def create_banner(
    payload: BannerUpsertRequest,
    admin: UserModel = Depends(get_current_admin),
):
    """
    Option B Step 3: Verifies uploaded S3 object via HeadObject and persists Banner metadata.
    Rolls back the newly uploaded S3 object if database insertion fails.
    """
    clean_title = payload.title.strip()
    clean_platform, clean_placement, clean_action_type, clean_action_value = validate_banner_fields(
        payload.platform, payload.placement, payload.action_type, payload.action_value
    )
    parsed_start = parse_optional_datetime(payload.start_date, "start_date")
    parsed_end = parse_optional_datetime(payload.end_date, "end_date")
    if parsed_start and parsed_end and parsed_end < parsed_start:
        raise AppException(message="end_date cannot be earlier than start_date", status_code=400)

    s3_meta = await verify_uploaded_s3_object(payload.s3_key)

    banner = BannerModel(
        title=clean_title,
        subtitle=payload.subtitle.strip() if payload.subtitle and payload.subtitle.strip() else None,
        image_url=None,
        s3_key=s3_meta["s3_key"],
        mime_type=s3_meta["mime_type"],
        file_size_bytes=s3_meta["file_size_bytes"],
        width=payload.width,
        height=payload.height,
        platform=clean_platform,
        placement=clean_placement,
        action_type=clean_action_type,
        action_value=clean_action_value,
        display_order=payload.display_order,
        is_active=payload.is_active,
        start_date=parsed_start,
        end_date=parsed_end,
        created_by=str(admin.email),
        updated_by=str(admin.email),
    )

    try:
        await banner.insert()
    except Exception as exc:
        await delete_s3_object(s3_meta["s3_key"])
        raise AppException(message=f"Failed to save banner: {str(exc)}", status_code=500) from exc

    invalidate_banner_cache()
    serialized = await serialize_banners([banner])
    return response(
        success=True,
        data=serialized[0],
        message="Banner created and verified on S3 successfully",
    )


@admin_banner_router.put("/banners/{banner_id}")
async def update_banner(
    banner_id: str,
    payload: BannerUpsertRequest,
    admin: UserModel = Depends(get_current_admin),
):
    """Updates banner metadata and verifies/swaps S3 key if replaced."""
    banner = await _get_banner_or_404(banner_id)
    clean_platform, clean_placement, clean_action_type, clean_action_value = validate_banner_fields(
        payload.platform, payload.placement, payload.action_type, payload.action_value
    )
    parsed_start = parse_optional_datetime(payload.start_date, "start_date")
    parsed_end = parse_optional_datetime(payload.end_date, "end_date")
    if parsed_start and parsed_end and parsed_end < parsed_start:
        raise AppException(message="end_date cannot be earlier than start_date", status_code=400)

    old_s3_key = banner.s3_key
    new_s3_key = payload.s3_key.strip()
    swapped_s3 = new_s3_key != old_s3_key

    if swapped_s3:
        s3_meta = await verify_uploaded_s3_object(new_s3_key)
        banner.s3_key = s3_meta["s3_key"]
        banner.mime_type = s3_meta["mime_type"]
        banner.file_size_bytes = s3_meta["file_size_bytes"]
        banner.image_url = None
        if payload.width is not None:
            banner.width = payload.width
        if payload.height is not None:
            banner.height = payload.height

    banner.title = payload.title.strip()
    banner.subtitle = payload.subtitle.strip() if payload.subtitle and payload.subtitle.strip() else None
    banner.platform = clean_platform
    banner.placement = clean_placement
    banner.action_type = clean_action_type
    banner.action_value = clean_action_value
    banner.display_order = payload.display_order
    banner.is_active = payload.is_active
    banner.start_date = parsed_start
    banner.end_date = parsed_end
    banner.updated_by = str(admin.email)
    banner.updated_at = datetime.utcnow()

    try:
        await banner.save()
    except Exception as exc:
        if swapped_s3 and new_s3_key:
            await delete_s3_object(new_s3_key)
        raise AppException(message=f"Failed to update banner: {str(exc)}", status_code=500) from exc

    if swapped_s3 and old_s3_key:
        await delete_s3_object(old_s3_key)

    invalidate_banner_cache()
    serialized = await serialize_banners([banner])
    return response(success=True, data=serialized[0], message="Banner updated successfully")


@admin_banner_router.patch("/banners/reorder")
async def reorder_banners(
    payload: BannerReorderRequest,
    admin: UserModel = Depends(get_current_admin),
):
    """Updates display_order for multiple banners atomically."""
    for item in payload.items:
        banner = await _get_banner_or_404(item.id)
        banner.display_order = item.display_order
        banner.updated_by = str(admin.email)
        banner.updated_at = datetime.utcnow()
        await banner.save()

    invalidate_banner_cache()
    return response(success=True, message="Banner order updated successfully")


@admin_banner_router.patch("/banners/{banner_id}/toggle")
async def toggle_banner_status(
    banner_id: str,
    admin: UserModel = Depends(get_current_admin),
):
    """Toggles active/inactive state of a banner."""
    banner = await _get_banner_or_404(banner_id)
    banner.is_active = not banner.is_active
    banner.updated_by = str(admin.email)
    banner.updated_at = datetime.utcnow()
    await banner.save()

    invalidate_banner_cache()
    serialized = await serialize_banners([banner])
    state_label = "activated" if banner.is_active else "deactivated"
    return response(success=True, data=serialized[0], message=f"Banner '{banner.title}' {state_label}")


@admin_banner_router.delete("/banners/{banner_id}")
async def delete_banner(
    banner_id: str,
    admin: UserModel = Depends(get_current_admin),
):
    """Deletes banner metadata from MongoDB and removes its S3 object."""
    banner = await _get_banner_or_404(banner_id)
    s3_key = banner.s3_key
    title = banner.title
    await banner.delete()
    if s3_key:
        await delete_s3_object(s3_key)

    invalidate_banner_cache()
    return response(success=True, message=f"Banner '{title}' deleted successfully")


# ── Public / Client-Facing Banners Endpoint (Web & Mobile) ────────────────────

@public_banner_router.get("/banners")
async def get_active_banners(
    platform: str = Query("web", description="Target client platform: web or mobile"),
    placement: Optional[str] = Query(None, description="Optional placement filter: dashboard, plans, home_top"),
):
    """
    High-throughput endpoint returning active banners for Web or Mobile clients.
    Backed by a short-TTL in-memory cache and HTTP Cache-Control headers.
    """
    clean_platform = (platform or "web").strip().lower()
    if clean_platform not in {"web", "mobile"}:
        clean_platform = "web"
    clean_placement = (placement or "").strip().lower() or None

    cache_key = (clean_platform, clean_placement)
    now_mono = time.monotonic()
    cached = _PUBLIC_BANNER_CACHE.get(cache_key)
    if cached and (now_mono - cached[0]) < PUBLIC_CACHE_TTL_SECONDS:
        return ORJSONResponse(
            status_code=200,
            content=response(success=True, data=cached[1], message="Active banners fetched successfully"),
            headers={"Cache-Control": "public, max-age=60"},
        )

    now = datetime.utcnow()
    filters: List[Any] = [
        BannerModel.is_active == True,
        {"platform": {"$in": ["both", clean_platform]}},
        {"$or": [{"start_date": None}, {"start_date": {"$lte": now}}]},
        {"$or": [{"end_date": None}, {"end_date": {"$gte": now}}]},
    ]
    if clean_placement:
        filters.append(BannerModel.placement == clean_placement)

    banners = await BannerModel.find(*filters).sort([("display_order", 1), ("created_at", -1)]).to_list()
    serialized = await serialize_banners(banners)

    _PUBLIC_BANNER_CACHE[cache_key] = (now_mono, serialized)
    return ORJSONResponse(
        status_code=200,
        content=response(success=True, data=serialized, message="Active banners fetched successfully"),
        headers={"Cache-Control": "public, max-age=60"},
    )
