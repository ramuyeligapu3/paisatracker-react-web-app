import base64
import hashlib
import hmac
import io
import os
import secrets
import struct
import time
from datetime import timedelta
from typing import Optional, List, Tuple
from backend.app.core.security import create_access_token, verify_token, AppException

# Optional third-party imports
try:
    import pyotp
except ImportError:
    pyotp = None

try:
    import qrcode
except ImportError:
    qrcode = None


# ── Base32 & Pure Python TOTP Implementation (RFC 6238 / RFC 4226) ─────────────

BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

def generate_base32_secret(length: int = 32) -> str:
    """Generate a cryptographically secure Base32 secret string."""
    if pyotp:
        return pyotp.random_base32(length=length)
    random_bytes = secrets.token_bytes(20)
    return base64.b32encode(random_bytes).decode("utf-8").rstrip("=")


def get_totp_token(secret: str, intervals_no: Optional[int] = None, time_step: int = 30, digits: int = 6) -> str:
    """Calculate the 6-digit TOTP code for a given interval."""
    if pyotp:
        totp = pyotp.TOTP(secret, interval=time_step, digits=digits)
        if intervals_no is not None:
            return totp.at(intervals_no * time_step)
        return totp.now()

    if intervals_no is None:
        intervals_no = int(time.time() // time_step)

    # Pad secret if necessary
    cleaned_secret = secret.replace(" ", "").upper()
    missing_padding = len(cleaned_secret) % 8
    if missing_padding != 0:
        cleaned_secret += "=" * (8 - missing_padding)

    key = base64.b32decode(cleaned_secret, casefold=True)
    msg = struct.pack(">Q", intervals_no)
    h = hmac.new(key, msg, hashlib.sha1).digest()
    offset = h[19] & 15
    token = (struct.unpack(">I", h[offset:offset + 4])[0] & 0x7fffffff) % (10 ** digits)
    return f"{token:0{digits}d}"


def verify_totp_token(secret: str, token: str, valid_window: int = 1, time_step: int = 30) -> bool:
    """
    Verify TOTP token allowing a +/- valid_window clock drift (1 step = 30s before or after).
    Works identically with Google Authenticator and Microsoft Authenticator.
    """
    token_str = str(token).strip().replace(" ", "")
    if len(token_str) != 6 or not token_str.isdigit():
        return False

    if pyotp:
        totp = pyotp.TOTP(secret, interval=time_step)
        return totp.verify(token_str, valid_window=valid_window)

    current_interval = int(time.time() // time_step)
    for offset in range(-valid_window, valid_window + 1):
        if get_totp_token(secret, current_interval + offset, time_step=time_step) == token_str:
            return True
    return False


def get_provisioning_uri(secret: str, email: str, issuer: str = "PaisaTracker") -> str:
    """
    Standard otpauth URI compatible with Microsoft Authenticator and Google Authenticator.
    """
    if pyotp:
        totp = pyotp.TOTP(secret, interval=30)
        return totp.provisioning_uri(name=email, issuer_name=issuer)
    clean_secret = secret.replace(" ", "").upper().rstrip("=")
    import urllib.parse
    label = urllib.parse.quote(f"{issuer}:{email}")
    issuer_encoded = urllib.parse.quote(issuer)
    return f"otpauth://totp/{label}?secret={clean_secret}&issuer={issuer_encoded}&algorithm=SHA1&digits=6&period=30"


def generate_qr_code_data_url(otpauth_uri: str) -> Optional[str]:
    """Generate base64 PNG data URL if qrcode is installed; otherwise returns None."""
    if not qrcode:
        return None
    try:
        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=7,
            border=2,
        )
        qr.add_data(otpauth_uri)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('utf-8')}"
    except Exception as e:
        print("QR Code generation error:", e)
        return None


def generate_backup_codes(count: int = 8) -> List[str]:
    """Generate 8-character human-friendly backup codes (e.g. 'A9B2-C4D8')."""
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # omit easily confused 0, O, 1, I
    codes = []
    for _ in range(count):
        part1 = "".join(secrets.choice(chars) for _ in range(4))
        part2 = "".join(secrets.choice(chars) for _ in range(4))
        codes.append(f"{part1}-{part2}")
    return codes


def verify_and_consume_backup_code(backup_codes: List[str], input_code: str) -> Tuple[bool, List[str]]:
    """
    Check if input_code matches any backup code (case-insensitive, ignoring dashes/spaces).
    If valid, returns (True, updated_backup_codes_with_consumed_code_removed).
    """
    normalized_input = input_code.strip().replace("-", "").replace(" ", "").upper()
    for idx, code in enumerate(backup_codes):
        normalized_code = code.replace("-", "").replace(" ", "").upper()
        if normalized_input == normalized_code:
            remaining = [c for i, c in enumerate(backup_codes) if i != idx]
            return True, remaining
    return False, backup_codes


# ── Temporary 2FA Challenge Tokens (during login) ────────────────────────────

def create_2fa_temp_token(user_id: str, email: str) -> str:
    """Generate a short-lived 5-minute JWT challenge token for 2FA verification."""
    return create_access_token(
        data={"sub": user_id, "email": email, "type": "2fa_pending"},
        expires_delta=timedelta(minutes=5),
    )


def verify_2fa_temp_token(token: str) -> Tuple[str, str]:
    """Verify 2FA challenge token and return (user_id, email)."""
    payload = verify_token(token)
    if payload.get("type") != "2fa_pending":
        raise AppException(message="Invalid 2FA challenge token", status_code=401)
    user_id = payload.get("sub")
    email = payload.get("email", "")
    if not user_id:
        raise AppException(message="Invalid token subject", status_code=401)
    return user_id, email
