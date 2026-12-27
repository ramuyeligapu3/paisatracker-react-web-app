import os
from fastapi import FastAPI,Request
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from fastapi.responses import ORJSONResponse
from backend.app.common.utils import *

# from backend.app.models.models import init_beanie, db, document_models, client
from backend.app.core.database import init_db,client
from backend.app.core.firebase import init_firebase
from backend.app.modules.auth.router import auth_router
from backend.app.modules.transactions.router import transaction_router
from backend.app.modules.budgets.router import budget_router
from backend.app.modules.goals.router import goal_router
from backend.app.modules.recurring.router import recurring_router
from backend.app.modules.admin.router import admin_router
from backend.app.modules.admin.banner_routes import public_banner_router
from backend.app.modules.notifications.router import notification_router
from backend.app.modules.ai.router import ai_router
from backend.app.core.config import settings
from backend.app.core.exceptions import *
from backend.mcp_server import mount_mcp_server, mcp as mcp_server
import traceback
# from backend.app.controller.auth_router import auth_router
# from backend.app.controller.transaction_router import transaction_router



# === Lifespan for startup/shutdown ===
@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    print("✅ Beanie initialized")
    init_firebase()
    async with mcp_server.session_manager.run():
        yield
    client.close()
    print("🛑 MongoDB client closed")


# === Docs visibility based on environment mode (hidden in production for security) ===
docs_url = None if settings.is_production else "/docs"
redoc_url = None if settings.is_production else "/redoc"
openapi_url = None if settings.is_production else "/openapi.json"

# === FastAPI App ===
app = FastAPI(
    title=settings.APP_NAME,
    lifespan=lifespan,
    docs_url=docs_url,
    redoc_url=redoc_url,
    openapi_url=openapi_url,
)
# app = FastAPI()

# @app.on_event("startup")
# async def start_db():
#     await init_db()

# === Middleware ===
cors_origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://192.168.1.10:8081",
    "https://paisaatracker.onrender.com",
    "http://3.107.157.45",
    "http://3.107.157.45:80",
    "http://3.107.157.45:8000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# === Static Files ===
import os
import mimetypes
mimetypes.add_type('application/vnd.android.package-archive', '.apk')
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")


from backend.app.modules.payments.router import router as payment_router, handle_webhook

# === Routers ===
app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(payment_router, prefix="/api", tags=["payments"])
app.include_router(transaction_router, prefix="/api", tags=["transactions"], dependencies=[Depends(get_current_user)])
app.include_router(budget_router, prefix="/api", tags=["budgets"], dependencies=[Depends(get_current_user)])
app.include_router(goal_router, prefix="/api", tags=["goals"], dependencies=[Depends(get_current_user)])
app.include_router(recurring_router, prefix="/api", tags=["recurring"], dependencies=[Depends(get_current_user)])
app.include_router(admin_router, prefix="/admin", tags=["admin"])
app.include_router(public_banner_router, prefix="/api", tags=["banners"])
app.include_router(notification_router, prefix="/api/notifications", tags=["notifications"], dependencies=[Depends(get_current_user)])
app.include_router(ai_router, prefix="/api", tags=["ai"], dependencies=[Depends(get_current_user)])
mount_mcp_server(app)

@app.api_route("/webhooks/{gateway}", methods=["GET", "POST", "HEAD", "OPTIONS"])
async def root_webhook_alias(gateway: str, request: Request):
    return await handle_webhook(gateway=gateway, request=request)




@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return ORJSONResponse(
        status_code=exc.status_code,
        content={"success": False, "data": None, "message": exc.message},
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print("Full Traceback:\n", traceback.format_exc())
    return ORJSONResponse(status_code=500, content={"success": False, "data": None, "message": str(exc) or "Internal Server Error"})

