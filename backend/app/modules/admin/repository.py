from typing import List, Dict, Any
from backend.app.models.models import UserModel, TransactionModel
from beanie import PydanticObjectId

class AdminRepository:
    async def count_users(self) -> int:
        return await UserModel.count()

    async def count_transactions(self) -> int:
        return await TransactionModel.count()

    async def get_total_volume(self) -> float:
        # Summing all transactions
        # Note: For large datasets, this should be a MongoDB aggregation
        all_transactions = await TransactionModel.all().to_list()
        return sum(t.amount for t in all_transactions)

    async def get_all_users_safe(self, skip: int = 0, limit: int = 10) -> List[Dict[str, Any]]:
        """
        Fetches all users safely with pagination.
        """
        raw_users = await UserModel.get_pymongo_collection().find({}).skip(skip).limit(limit).to_list(length=None)
        valid_users = []
        for doc in raw_users:
            try:
                # Convert _id to id for consistency
                doc["id"] = str(doc.pop("_id"))
                # Basic validation: ensure email exists
                if "email" not in doc:
                    continue
                valid_users.append(doc)
            except Exception:
                continue
        return valid_users

    async def get_user_by_id(self, user_id: str) -> UserModel | None:
        try:
            return await UserModel.get(PydanticObjectId(user_id))
        except Exception:
            return None

    async def save_user(self, user: UserModel) -> None:
        await user.save()
