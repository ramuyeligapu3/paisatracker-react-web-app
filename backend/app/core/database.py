from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
from backend.app.models.models import document_models
from backend.app.core.config import settings
client = AsyncIOMotorClient(settings.DATABASE_URL.strip())

async def init_db():
    db = client.get_database()
    try:
        if "payments" in await db.list_collection_names():
            indexes = await db["payments"].index_information()
            if "idempotency_key_1" in indexes and not indexes["idempotency_key_1"].get("sparse"):
                await db["payments"].drop_index("idempotency_key_1")
    except Exception as exc:
        print("Index migration check:", exc)

    await init_beanie(database=db, document_models=document_models, allow_index_dropping=True)

