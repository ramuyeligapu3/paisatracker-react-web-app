import pytest
from backend.app.common.totp_utils import (
    generate_base32_secret,
    get_totp_token,
    verify_totp_token,
    generate_backup_codes,
    verify_and_consume_backup_code,
    create_2fa_temp_token,
    verify_2fa_temp_token,
)


def test_base32_secret_generation():
    secret = generate_base32_secret()
    assert isinstance(secret, str)
    assert len(secret) >= 16


def test_totp_generation_and_verification():
    secret = generate_base32_secret()
    code = get_totp_token(secret)
    assert len(code) == 6
    assert code.isdigit()

    # Valid code should pass
    assert verify_totp_token(secret, code) is True

    # Invalid code should fail
    invalid_code = "000000" if code != "000000" else "111111"
    assert verify_totp_token(secret, invalid_code) is False


def test_backup_codes_lifecycle():
    codes = generate_backup_codes(8)
    assert len(codes) == 8

    # Consume first code
    first_code = codes[0]
    valid, remaining = verify_and_consume_backup_code(codes, first_code)
    assert valid is True
    assert len(remaining) == 7
    assert first_code not in remaining

    # Same code cannot be consumed twice
    valid_second, _ = verify_and_consume_backup_code(remaining, first_code)
    assert valid_second is False


def test_2fa_temp_token():
    temp_token = create_2fa_temp_token(user_id="test_admin_id", email="admin@example.com")
    assert isinstance(temp_token, str)

    user_id, email = verify_2fa_temp_token(temp_token)
    assert user_id == "test_admin_id"
    assert email == "admin@example.com"
