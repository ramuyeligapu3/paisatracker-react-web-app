import asyncio
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch

from backend.app.common.s3_service import (
    MAX_BANNER_IMAGE_BYTES,
    create_presigned_banner_upload,
    delete_s3_object,
    resolve_banner_access_urls_batch,
    validate_banner_s3_key,
    validate_presign_request,
    verify_uploaded_s3_object,
)
from backend.app.core.exceptions import AppException
from backend.app.modules.admin.banner_routes import (
    parse_optional_datetime,
    validate_banner_fields,
)


def _mock_s3_ctx(mock_client):
    @asynccontextmanager
    async def _ctx(_config):
        yield mock_client
    return _ctx


def test_presign_validation_enforces_mime_ext_and_size():
    ct, ext = validate_presign_request("hero.webp", "image/webp", 102400)
    assert ct == "image/webp"
    assert ext == ".webp"

    # Reject spoofed / invalid MIME
    try:
        validate_presign_request("evil.html", "text/html", 512)
        assert False, "Should reject text/html"
    except AppException as exc:
        assert exc.status_code == 400

    # Reject oversized upload with 413
    try:
        validate_presign_request("huge.png", "image/png", MAX_BANNER_IMAGE_BYTES + 1)
        assert False, "Should reject oversized file"
    except AppException as exc:
        assert exc.status_code == 413


def test_s3_key_traversal_protection():
    assert validate_banner_s3_key("/banners/abc123.webp") == "banners/abc123.webp"

    for bad_key in ("users/123/secret.png", "banners/../etc/passwd", "banners\\win.png", ""):
        try:
            validate_banner_s3_key(bad_key)
            assert False, f"Should reject unsafe key: {bad_key}"
        except AppException as exc:
            assert exc.status_code == 400


def test_option_b_presign_verify_serve_and_delete_async():
    mock_client = MagicMock()
    mock_client.generate_presigned_url = AsyncMock(
        side_effect=[
            "https://paisa-private.s3.ap-southeast-2.amazonaws.com/banners/mock.webp?X-Amz-Signature=put",
            "https://paisa-private.s3.ap-southeast-2.amazonaws.com/banners/mock.webp?X-Amz-Signature=get",
        ]
    )
    mock_client.head_object = AsyncMock(return_value={"ContentLength": 42000, "ContentType": "image/webp", "ETag": '"abc"'})
    mock_client.delete_object = AsyncMock(return_value={})

    base_cfg = {
        "bucket": "paisa-private",
        "region": "ap-southeast-2",
        "access_key": "",
        "secret_key": "",
        "public_base_url": "",
        "use_presigned": True,
        "presigned_expiry": 3600,
        "upload_expiry": 300,
        "auth_mode": "iam_role",
    }

    async def _run():
        with patch("backend.app.common.s3_service.get_s3_config", return_value=base_cfg), \
             patch("backend.app.common.s3_service.get_async_s3_client", _mock_s3_ctx(mock_client)):
            presigned = await create_presigned_banner_upload("Summer Promo!.webp", "image/webp", 42000)
            assert presigned["method"] == "PUT"
            assert presigned["s3_key"].startswith("banners/")
            assert presigned["s3_key"].endswith(".webp")
            assert presigned["required_headers"]["x-amz-server-side-encryption"] == "AES256"

            verified = await verify_uploaded_s3_object(presigned["s3_key"])
            assert verified["file_size_bytes"] == 42000
            assert verified["mime_type"] == "image/webp"

            urls = await resolve_banner_access_urls_batch(base_cfg, [presigned["s3_key"]])
            assert "X-Amz-Signature=get" in urls[0]

            deleted = await delete_s3_object(presigned["s3_key"])
            assert deleted is True
            mock_client.delete_object.assert_awaited_once_with(Bucket="paisa-private", Key=presigned["s3_key"])

    asyncio.run(_run())


def test_verify_uploaded_s3_object_cleans_up_invalid_mime():
    mock_client = MagicMock()
    mock_client.head_object = AsyncMock(return_value={"ContentLength": 1024, "ContentType": "text/html"})
    mock_client.delete_object = AsyncMock(return_value={})

    base_cfg = {
        "bucket": "paisa-private",
        "region": "ap-southeast-2",
        "access_key": "",
        "secret_key": "",
        "public_base_url": "",
        "use_presigned": True,
        "presigned_expiry": 3600,
        "upload_expiry": 300,
        "auth_mode": "ec2_iam_role",
    }

    async def _run():
        with patch("backend.app.common.s3_service.get_s3_config", return_value=base_cfg), \
             patch("backend.app.common.s3_service.get_async_s3_client", _mock_s3_ctx(mock_client)):
            try:
                await verify_uploaded_s3_object("banners/bad.webp")
                assert False, "Should reject non-image ContentType on HeadObject"
            except AppException as exc:
                assert exc.status_code == 400
                mock_client.delete_object.assert_awaited_once_with(Bucket="paisa-private", Key="banners/bad.webp")

    asyncio.run(_run())


def test_banner_field_xss_and_redirect_validation():
    plat, place, act, val = validate_banner_fields("Mobile", "Dashboard", "internal_route", "/plans")
    assert (plat, place, act, val) == ("mobile", "dashboard", "internal_route", "/plans")

    for bad_act, bad_val in [
        ("external_url", "javascript:alert(1)"),
        ("internal_route", "//evil.com/phish"),
        ("internal_route", "http://evil.com"),
    ]:
        try:
            validate_banner_fields("both", "dashboard", bad_act, bad_val)
            assert False, f"Should reject unsafe action: {bad_act} -> {bad_val}"
        except AppException as exc:
            assert exc.status_code == 400

    dt = parse_optional_datetime("2026-12-01", "start_date")
    assert dt is not None and dt.year == 2026 and dt.month == 12


def test_env_only_s3_config_no_fallbacks():
    from backend.app.common.s3_service import get_s3_config
    from backend.app.core.config import settings

    with patch.object(settings, "AWS_S3_BUCKET", ""), \
         patch.object(settings, "AWS_REGION", "ap-southeast-2"), \
         patch.object(settings, "AWS_ACCESS_KEY_ID", ""), \
         patch.object(settings, "AWS_SECRET_ACCESS_KEY", ""):
        cfg = get_s3_config()
        assert cfg["bucket"] == ""
        assert cfg["auth_mode"] == "ec2_iam_role"

        async def _check_missing_bucket():
            try:
                await create_presigned_banner_upload("hero.webp", "image/webp", 2048)
                assert False, "Should fail when AWS_S3_BUCKET env var is empty"
            except AppException as exc:
                assert exc.status_code == 500

        asyncio.run(_check_missing_bucket())
