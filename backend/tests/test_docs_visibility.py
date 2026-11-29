from backend.app.core.config import Settings


def test_settings_environment_modes():
    # Test development mode
    dev_settings = Settings(ENVIRONMENT="development")
    assert dev_settings.is_production is False
    assert (None if dev_settings.is_production else "/docs") == "/docs"
    assert (None if dev_settings.is_production else "/redoc") == "/redoc"
    assert (None if dev_settings.is_production else "/openapi.json") == "/openapi.json"

    # Test dev abbreviation
    dev_short_settings = Settings(ENVIRONMENT="dev")
    assert dev_short_settings.is_production is False

    # Test production mode
    prod_settings = Settings(ENVIRONMENT="production")
    assert prod_settings.is_production is True
    assert (None if prod_settings.is_production else "/docs") is None
    assert (None if prod_settings.is_production else "/redoc") is None
    assert (None if prod_settings.is_production else "/openapi.json") is None

    # Test prod abbreviation
    prod_short_settings = Settings(ENVIRONMENT="prod")
    assert prod_short_settings.is_production is True
