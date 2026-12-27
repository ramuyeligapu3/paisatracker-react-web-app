from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore"
    )

    APP_NAME: str = "Paisaatracker"
    ENVIRONMENT: str = Field("development", description="Environment mode: development or production")
    DEBUG: bool = Field(False, description="Debug mode")
    DATABASE_URL: str = Field("mongodb://localhost:27017/paisatracker", description="MongoDB connection string")
    FIREBASE_CREDENTIALS_JSON: str = Field("", description="Firebase Admin SDK service account key JSON")

    MAIL_HOST: str = Field("smtp.gmail.com")
    MAIL_PORT: int = Field(587,description="Port to send emails from")
    MAIL_USER: str = Field("noreply@paisatracker.com",description="Email address to send emails from")
    MAIL_PASSWORD: str = Field("dummy_password",description="Password for the email address")
    MAIL_FROM: str = Field("noreply@paisatracker.com",description="Email address to send emails from")
    MAIL_TLS: bool = Field(True,description="Whether to use TLS to send emails")

    FRONTEND_URL: str = Field("https://paisaatracker.onrender.com",description="URL of the frontend application")
    RESEND_API_KEY: str = Field("dummy_resend_key", description="Resend API key")

    GOOGLE_CLIENT_ID: str = Field("test", description="Google OAuth Client ID")
    GEMINI_API_KEY: str = Field("", description="Gemini API Key for AI Assistant")
    GEMINI_MODEL: str = Field("gemini-2.5-flash", description="Gemini model name to use for AI Assistant")
    SUPER_ADMIN_INIT_KEY: str = Field("super_admin_secret_key_123", description="Secret key for initial Super Admin setup")
    MCP_API_KEY: str = Field("", description="Optional service API key for /mcp endpoint access")

    # AWS S3 Media Storage (Option B: Direct Presigned Upload & Private Bucket Serving)
    AWS_ACCESS_KEY_ID: str = Field("", description="Optional IAM Access Key ID (leave empty to use EC2 IAM Role)")
    AWS_SECRET_ACCESS_KEY: str = Field("", description="Optional IAM Secret Access Key (leave empty to use EC2 IAM Role)")
    AWS_REGION: str = Field("ap-southeast-2", description="AWS Region for S3 bucket")
    AWS_S3_BUCKET: str = Field("", description="AWS S3 Bucket name for media storage")
    AWS_S3_PUBLIC_BASE_URL: str = Field("", description="Optional CloudFront CDN base URL")
    AWS_S3_USE_PRESIGNED_URLS: bool = Field(True, description="Serve private S3 objects via presigned GET URLs")
    AWS_S3_PRESIGNED_EXPIRY_SECONDS: int = Field(3600, description="Presigned GET URL TTL in seconds")
    AWS_S3_PRESIGNED_UPLOAD_EXPIRY_SECONDS: int = Field(300, description="Presigned PUT upload URL TTL in seconds")

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("production", "prod")


settings = Settings()
