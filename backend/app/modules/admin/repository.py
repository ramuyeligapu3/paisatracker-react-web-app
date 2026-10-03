import asyncio
from typing import List, Dict, Any
from backend.app.models.models import UserModel, TransactionModel, NotificationModel
from beanie import PydanticObjectId

class AdminRepository:
    async def get_global_stats(self) -> Dict[str, Any]:
        """
        Executes parallel MongoDB aggregations for O(1) Python memory usage and instant metrics.
        """
        total_users_task = UserModel.find_all().count()
        total_tx_task = TransactionModel.find_all().count()

        # Aggregation pipeline for volume summation directly inside MongoDB engine
        volume_pipeline = [
            {"$match": {"amount": {"$exists": True, "$ne": None}}},
            {"$group": {"_id": None, "totalVolume": {"$sum": "$amount"}}}
        ]
        volume_task = TransactionModel.get_pymongo_collection().aggregate(volume_pipeline).to_list(length=1)

        total_users, total_tx, volume_res = await asyncio.gather(
            total_users_task, total_tx_task, volume_task
        )

        total_volume = volume_res[0].get("totalVolume", 0.0) if volume_res else 0.0

        return {
            "totalUsers": total_users,
            "totalTransactions": total_tx,
            "totalVolume": round(float(total_volume), 2),
        }

    async def get_all_users_paginated(self, skip: int = 0, limit: int = 10) -> Dict[str, Any]:
        """
        Uses MongoDB $facet aggregation pipeline to calculate total count, project fields,
        and paginate records in a single database round-trip.
        """
        pipeline = [
            {"$match": {"email": {"$exists": True, "$ne": None}}},
            {
                "$facet": {
                    "metadata": [{"$count": "total"}],
                    "data": [
                        {"$sort": {"_id": -1}},
                        {"$project": {"password_hash": 0, "fcm_tokens": 0}},
                        {"$skip": skip},
                        {"$limit": limit}
                    ]
                }
            }
        ]

        res = await UserModel.get_pymongo_collection().aggregate(pipeline).to_list(length=1)
        if not res:
            return {"users": [], "total": 0}

        facet = res[0]
        metadata = facet.get("metadata", [])
        total = metadata[0].get("total", 0) if metadata else 0

        raw_users = facet.get("data", [])
        valid_users = []
        for doc in raw_users:
            doc["id"] = str(doc.pop("_id"))
            valid_users.append(doc)

        return {"users": valid_users, "total": total}

    async def get_user_by_id(self, user_id: str) -> UserModel | None:
        try:
            return await UserModel.get(PydanticObjectId(user_id))
        except Exception:
            return None

    async def save_user(self, user: UserModel) -> None:
        await user.save()

    async def bulk_insert_notifications(self, notifications: List[NotificationModel]) -> None:
        if notifications:
            await NotificationModel.insert_many(notifications)
