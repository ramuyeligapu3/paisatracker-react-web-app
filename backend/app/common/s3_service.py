"""
Production Async AWS S3 Media Storage Service (aioboto3 / aiobotocore, Option B).

Strictly configured via environment variables (Settings) and AWS credential chain:
- Zero database config fallbacks; 12-factor environment configuration only.
- Native non-blocking async I/O via aioboto3 + aiobotocore.
- Option B Direct-to-S3 Presigned PUT Upload + async HeadObject verification.
- Private S3 Bucket first: serves objects via batch-signed Presigned GET URLs or CloudFront CDN.
"""

import asyncio
import inspect
import logging
import os
import threading
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException

logger = logging.getLogger("uvicorn.error")

ALLOWED_IMAGE_TYPES: Dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif",
}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}
MAX_BANNER_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
BANNER_KEY_PREFIX = "banners/"

_SESSION_CACHE: Dict[Tuple[str, str, str], Any] = {}
_SESSION_LOCK = threading.Lock()


async def _maybe_await(value: Any) -> Any:
    if inspect.isawaitable(value):
        return await value
    return value


def get_s3_config() -> Dict[str, Any]:
    """Reads AWS S3 configuration strictly from environment variables (Settings)."""
    bucket = (settings.AWS_S3_BUCKET or "").strip()
    region = (settings.AWS_REGION or "ap-southeast-2").strip()
    access_key = (settings.AWS_ACCESS_KEY_ID or "").strip()
    secret_key = (settings.AWS_SECRET_ACCESS_KEY or "").strip()
    public_base_url = (settings.AWS_S3_PUBLIC_BASE_URL or "").strip()
    use_presigned = bool(settings.AWS_S3_USE_PRESIGNED_URLS)
    presigned_expiry = max(60, int(settings.AWS_S3_PRESIGNED_EXPIRY_SECONDS or 3600))
    upload_expiry = max(60, min(900, int(settings.AWS_S3_PRESIGNED_UPLOAD_EXPIRY_SECONDS or 300)))
    auth_mode = "env_iam_keys" if (access_key and secret_key) else "ec2_iam_role"

    return {
        "bucket": bucket,
        "region": region,
        "access_key": access_key,
        "secret_key": secret_key,
        "public_base_url": public_base_url,
        "use_presigned": use_presigned,
        "presigned_expiry": presigned_expiry,
        "upload_expiry": upload_expiry,
        "auth_mode": auth_mode,
    }


def _get_aioboto3_session(config: Dict[str, Any]) -> Any:
    """Returns a cached aioboto3.Session so botocore model loading happens once per worker."""
    cache_key = (config["region"], config.get("access_key", ""), config.get("secret_key", ""))
    with _SESSION_LOCK:
        cached = _SESSION_CACHE.get(cache_key)
        if cached is not None:
            return cached

        import aioboto3

        session_kwargs: Dict[str, Any] = {"region_name": config["region"]}
        if config.get("access_key") and config.get("secret_key"):
            session_kwargs["aws_access_key_id"] = config["access_key"]
            session_kwargs["aws_secret_access_key"] = config["secret_key"]

        session = aioboto3.Session(**session_kwargs)
        _SESSION_CACHE[cache_key] = session
        return session


@asynccontextmanager
async def get_async_s3_client(config: Dict[str, Any]) -> AsyncIterator[Any]:
    """Async context manager yielding a native aiobotocore S3 client."""
    from aiobotocore.config import AioConfig

    session = _get_aioboto3_session(config)
    aio_cfg = AioConfig(
        signature_version="s3v4",
        retries={"max_attempts": 3, "mode": "standard"},
        connect_timeout=5,
        read_timeout=15,
        max_pool_connections=25,
    )
    async with session.client("s3", region_name=config["region"], config=aio_cfg) as client:
        yield client


def _map_s3_error(exc: Exception, operation: str) -> AppException:
    error_code = ""
    response_meta = getattr(exc, "response", None)
    if isinstance(response_meta, dict):
        error_code = str(response_meta.get("Error", {}).get("Code", ""))

    if error_code == "NoSuchBucket":
        return AppException(message="Configured AWS_S3_BUCKET does not exist.", status_code=502)
    if error_code in ("AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch", "403"):
        return AppException(
            message="AWS S3 authorization failed. Check EC2 IAM Role or AWS env credentials.",
            status_code=502,
        )
    if error_code in ("NoSuchKey", "404", "NotFound"):
        return AppException(
            message="Uploaded image was not found in S3. Please retry the upload.",
            status_code=400,
        )
    return AppException(message=f"S3 {operation} failed: {str(exc)}", status_code=502)


def validate_presign_request(filename: str, content_type: str, file_size_bytes: int) -> Tuple[str, str]:
    """Validates metadata before issuing a Presigned PUT URL."""
    clean_ct = (content_type or "").strip().lower()
    ext = os.path.splitext(os.path.basename(filename or ""))[1].lower()

    if clean_ct not in ALLOWED_IMAGE_TYPES:
        raise AppException(
            message="Unsupported image MIME type. Allowed: image/jpeg, image/png, image/webp, image/gif, image/avif.",
            status_code=400,
        )

    if ext and ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise AppException(
            message="Unsupported file extension. Allowed: .jpg, .jpeg, .png, .webp, .gif, .avif.",
            status_code=400,
        )

    if file_size_bytes <= 0:
        raise AppException(message="File size must be greater than 0 bytes.", status_code=400)

    if file_size_bytes > MAX_BANNER_IMAGE_BYTES:
        raise AppException(
            message=f"Banner image exceeds maximum allowed size of {MAX_BANNER_IMAGE_BYTES // (1024 * 1024)} MB.",
            status_code=413,
        )

    final_ext = ext if ext in ALLOWED_IMAGE_EXTENSIONS else ALLOWED_IMAGE_TYPES[clean_ct]
    return clean_ct, final_ext


def validate_banner_s3_key(s3_key: str) -> str:
    """Prevents key traversal or pointing banners at arbitrary S3 objects."""
    clean_key = (s3_key or "").strip().lstrip("/")
    if (
        not clean_key
        or not clean_key.startswith(BANNER_KEY_PREFIX)
        or ".." in clean_key
        or "\\" in clean_key
    ):
        raise AppException(message="Invalid banner S3 object key.", status_code=400)
    return clean_key


async def create_presigned_banner_upload(
    filename: str,
    content_type: str,
    file_size_bytes: int,
) -> Dict[str, Any]:
    """
    Option B Step 1: Generates a short-lived S3 Presigned PUT URL asynchronously
    with UUID object key and mandatory SSE-S3 encryption headers.
    """
    clean_ct, final_ext = validate_presign_request(filename, content_type, file_size_bytes)

    config = get_s3_config()
    if not config["bucket"]:
        raise AppException(
            message="AWS_S3_BUCKET environment variable is not configured.",
            status_code=500,
        )

    s3_key = f"{BANNER_KEY_PREFIX}{uuid.uuid4().hex}{final_ext}"
    expires_in = config["upload_expiry"]
    cache_control = "public, max-age=31536000, immutable"

    try:
        async with get_async_s3_client(config) as s3:
            upload_url = await _maybe_await(
                s3.generate_presigned_url(
                    ClientMethod="put_object",
                    Params={
                        "Bucket": config["bucket"],
                        "Key": s3_key,
                        "ContentType": clean_ct,
                        "CacheControl": cache_control,
                        "ServerSideEncryption": "AES256",
                    },
                    ExpiresIn=expires_in,
                    HttpMethod="PUT",
                )
            )
    except AppException:
        raise
    except Exception as exc:
        logger.exception("[S3 Async Presign PUT Error]: %s", exc)
        raise _map_s3_error(exc, "presign_upload") from exc

    return {
        "upload_url": upload_url,
        "method": "PUT",
        "s3_key": s3_key,
        "expires_in": expires_in,
        "required_headers": {
            "Content-Type": clean_ct,
            "Cache-Control": cache_control,
            "x-amz-server-side-encryption": "AES256",
        },
        "max_size_bytes": MAX_BANNER_IMAGE_BYTES,
    }


async def verify_uploaded_s3_object(s3_key: str) -> Dict[str, Any]:
    """
    Option B Step 3 Verification: Executes async HeadObject on S3 before committing
    metadata to MongoDB, enforcing size and MIME constraints against actual S3 bytes.
    """
    clean_key = validate_banner_s3_key(s3_key)
    config = get_s3_config()
    if not config["bucket"]:
        raise AppException(message="AWS_S3_BUCKET environment variable is not configured.", status_code=500)

    try:
        async with get_async_s3_client(config) as s3:
            meta = await s3.head_object(Bucket=config["bucket"], Key=clean_key)
    except AppException:
        raise
    except Exception as exc:
        logger.warning("[S3 Async HeadObject Error] key='%s': %s", clean_key, exc)
        raise _map_s3_error(exc, "verify_object") from exc

    content_length = int(meta.get("ContentLength", 0))
    content_type = str(meta.get("ContentType", "")).lower()

    if content_length <= 0 or content_length > MAX_BANNER_IMAGE_BYTES:
        await delete_s3_object(clean_key)
        raise AppException(
            message=f"Uploaded S3 object size ({content_length} bytes) violates allowed limit (1 B - {MAX_BANNER_IMAGE_BYTES} B).",
            status_code=400,
        )

    if content_type not in ALLOWED_IMAGE_TYPES:
        await delete_s3_object(clean_key)
        raise AppException(
            message=f"Uploaded S3 object MIME '{content_type}' is not an allowed image format.",
            status_code=400,
        )

    return {
        "s3_key": clean_key,
        "file_size_bytes": content_length,
        "mime_type": content_type,
        "etag": str(meta.get("ETag", "")).strip('"'),
    }


async def resolve_banner_access_urls_batch(
    config: Dict[str, Any],
    s3_keys: List[Optional[str]],
) -> List[str]:
    """
    Resolves display URLs for a batch of S3 object keys.
    Uses a single async S3 client context when signing multiple private-bucket GET URLs.
    """
    if not s3_keys:
        return []

    cdn_base = config.get("public_base_url", "").rstrip("/")
    bucket = config.get("bucket", "")
    region = config.get("region", "ap-southeast-2")
    use_presigned = bool(config.get("use_presigned", True))
    expiry = int(config.get("presigned_expiry", 3600))

    if cdn_base:
        return [
            f"{cdn_base}/{k.lstrip('/')}" if k else ""
            for k in s3_keys
        ]

    if not use_presigned:
        return [
            f"https://{bucket}.s3.{region}.amazonaws.com/{k.lstrip('/')}" if (k and bucket) else ""
            for k in s3_keys
        ]

    if not bucket:
        return ["" for _ in s3_keys]

    async with get_async_s3_client(config) as s3:
        async def _sign_one(s3_key: Optional[str]) -> str:
            if not s3_key:
                return ""
            clean_key = s3_key.lstrip("/")
            return await _maybe_await(
                s3.generate_presigned_url(
                    ClientMethod="get_object",
                    Params={"Bucket": bucket, "Key": clean_key},
                    ExpiresIn=expiry,
                    HttpMethod="GET",
                )
            )

        return list(await asyncio.gather(*(_sign_one(k) for k in s3_keys)))


async def delete_s3_object(s3_key: Optional[str]) -> bool:
    """Deletes an object from S3 asynchronously by key."""
    if not s3_key:
        return False

    config = get_s3_config()
    if not config["bucket"]:
        return False

    try:
        async with get_async_s3_client(config) as s3:
            await s3.delete_object(Bucket=config["bucket"], Key=s3_key)
        return True
    except Exception as exc:
        logger.warning("[S3 Async Delete Warning] Could not delete key '%s': %s", s3_key, exc)
        return False


async def check_s3_storage_health() -> Dict[str, Any]:
    """Non-destructive async HeadBucket probe for Super Admin storage diagnostics."""
    config = get_s3_config()
    access_mode = (
        "cdn"
        if config["public_base_url"]
        else ("presigned_private" if config["use_presigned"] else "public_s3")
    )
    if not config["bucket"]:
        return {
            "configured": False,
            "reachable": False,
            "bucket": "",
            "region": config["region"],
            "access_mode": access_mode,
            "auth_mode": config["auth_mode"],
            "upload_mode": "option_b_presigned_direct",
            "message": "AWS_S3_BUCKET environment variable is not set.",
        }

    try:
        async with get_async_s3_client(config) as s3:
            await s3.head_bucket(Bucket=config["bucket"])
        return {
            "configured": True,
            "reachable": True,
            "bucket": config["bucket"],
            "region": config["region"],
            "access_mode": access_mode,
            "auth_mode": config["auth_mode"],
            "upload_mode": "option_b_presigned_direct",
            "message": "Connected to S3 bucket (Option B Direct Presigned)",
        }
    except Exception as exc:
        mapped = _map_s3_error(exc, "head_bucket")
        return {
            "configured": True,
            "reachable": False,
            "bucket": config["bucket"],
            "region": config["region"],
            "access_mode": access_mode,
            "auth_mode": config["auth_mode"],
            "upload_mode": "option_b_presigned_direct",
            "message": mapped.message,
        }
