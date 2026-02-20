from typing import List, Optional, Tuple
from bson import ObjectId
from beanie import PydanticObjectId
from beanie.operators import Or, RegEx
from backend.app.models.models import TransactionModel
import asyncio
from datetime import datetime
from bson import ObjectId
class TransactionRepository:

    async def create_transaction(self, user_id: str, data: dict) -> TransactionModel:
        new_tx = TransactionModel(**data, user_id=PydanticObjectId(user_id))
        await new_tx.insert()
        return new_tx

    async def get_all_by_user(self, user_id: str) -> List[TransactionModel]:
        return await TransactionModel.find(
            TransactionModel.user_id.id == ObjectId(user_id)
        ).sort("-date").to_list()

    async def get_transactions(
        self,
        user_id: str,
        search: Optional[str],
        category: Optional[str],
        account: Optional[str],
        start_date: Optional[datetime],
        end_date: Optional[datetime],
        skip: int,
        limit: int
    ) -> Tuple[int, List[TransactionModel]]:
        filters = [TransactionModel.user_id.id == ObjectId(user_id)]

        if search:
            filters.append(
                Or(
                    RegEx(TransactionModel.description, search, options="i"),
                    RegEx(TransactionModel.category, search, options="i"),
                    RegEx(TransactionModel.account, search, options="i")
                )
            )
        if category:
            filters.append(TransactionModel.category == category)
        if account:
            filters.append(TransactionModel.account == account)
        if start_date:
            filters.append(TransactionModel.date >= start_date)
        if end_date:
            filters.append(TransactionModel.date <= end_date)

        total_task = TransactionModel.find(*filters).count()
        transactions_task = (
            TransactionModel.find(*filters)
            .sort("-date")
            .skip(skip)
            .limit(limit)
            .to_list()
        )

        return await asyncio.gather(total_task, transactions_task)

    async def get_distinct_categories(self, user_id: str) -> List[str]:
        uid = ObjectId(user_id)
        pipeline = [
            {"$match": {"user_id.$id": uid}},
            {"$group": {"_id": "$category"}},
            {"$sort": {"_id": 1}},
            {"$project": {"_id": 0, "category": "$_id"}},
        ]
        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        rows = await cursor.to_list(length=None)
        return [r["category"] for r in rows if r.get("category")]

    async def get_distinct_accounts(self, user_id: str) -> List[str]:
        uid = ObjectId(user_id)
        pipeline = [
            {"$match": {"user_id.$id": uid}},
            {"$group": {"_id": "$account"}},
            {"$sort": {"_id": 1}},
            {"$project": {"_id": 0, "account": "$_id"}},
        ]
        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        rows = await cursor.to_list(length=None)
        return [r["account"] for r in rows if r.get("account")]

    async def get_transaction_by_id(self, id: str) -> Optional[TransactionModel]:
        return await TransactionModel.get(PydanticObjectId(id))

    async def update_transaction(self, transaction: TransactionModel, data: dict) -> None:
        await transaction.set(data)

    async def delete_transaction(self, transaction: TransactionModel) -> None:
        await transaction.delete()


    async def get_monthly_summary_with_change(self, user_id: str, month: int = None, year: int = None):
            uid = ObjectId(user_id)

            now = datetime.now()
            if month is None:
                month = now.month
            if year is None:
                year = now.year

            this_month_start = datetime(year, month, 1)
            if month == 12:
                next_month_start = datetime(year + 1, 1, 1)
            else:
                next_month_start = datetime(year, month + 1, 1)
            if month == 1:
                last_month_start = datetime(year - 1, 12, 1)
            else:
                last_month_start = datetime(year, month - 1, 1)

            pipeline = [
                {"$match": {"user_id.$id": uid}},  # Match by user_id ObjectId
                {
                    "$facet": {
                        "thisMonth": [
                            {"$match": {"date": {"$gte": this_month_start, "$lt": next_month_start}}},
                            {
                                "$group": {
                                    "_id": None,
                                    "totalIncome": {
                                        "$sum": {
                                            "$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]
                                        }
                                    },
                                    "totalExpenses": {
                                        "$sum": {
                                            "$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]
                                        }
                                    },
                                }
                            },
                        ],
                        "lastMonth": [
                            {
                                "$match": {
                                    "date": {"$gte": last_month_start, "$lt": this_month_start}
                                }
                            },
                            {
                                "$group": {
                                    "_id": None,
                                    "totalIncome": {
                                        "$sum": {
                                            "$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]
                                        }
                                    },
                                    "totalExpenses": {
                                        "$sum": {
                                            "$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]
                                        }
                                    },
                                }
                            },
                        ],
                    }
                },
                {
                    "$project": {
                        "thisMonth": {"$arrayElemAt": ["$thisMonth", 0]},
                        "lastMonth": {"$arrayElemAt": ["$lastMonth", 0]},
                    }
                },
                {
                    "$addFields": {
                        "thisMonth": {
                            "$ifNull": ["$thisMonth", {"totalIncome": 0, "totalExpenses": 0}]
                        },
                        "lastMonth": {
                            "$ifNull": ["$lastMonth", {"totalIncome": 0, "totalExpenses": 0}]
                        },
                    }
                },
                {
                    "$project": {
                        "totalIncome": "$thisMonth.totalIncome",
                        "totalExpenses": "$thisMonth.totalExpenses",
                        "netBalance": {"$add": ["$thisMonth.totalIncome", "$thisMonth.totalExpenses"]},
                        "incomeChange": {
                            "$cond": [
                                {"$eq": ["$lastMonth.totalIncome", 0]},
                                None,  # If last month income is zero, change is null (you can put 100 if you want)
                                {
                                    "$multiply": [
                                        {
                                            "$divide": [
                                                {"$subtract": ["$thisMonth.totalIncome", "$lastMonth.totalIncome"]},
                                                {"$abs": "$lastMonth.totalIncome"}
                                            ]
                                        },
                                        100
                                    ]
                                }
                            ]
                        },
                        "expensesChange": {
                            "$cond": [
                                {"$eq": ["$lastMonth.totalExpenses", 0]},
                                None,  # If last month expenses is zero, change is null
                                {
                                    "$multiply": [
                                        {
                                            "$divide": [
                                                {"$subtract": ["$thisMonth.totalExpenses", "$lastMonth.totalExpenses"]},
                                                {"$abs": "$lastMonth.totalExpenses"}
                                            ]
                                        },
                                        100
                                    ]
                                }
                            ]
                        },
                        "balanceChange": {
                            "$let": {
                                "vars": {
                                    "thisBalance": {
                                        "$add": ["$thisMonth.totalIncome", "$thisMonth.totalExpenses"]
                                    },
                                    "lastBalance": {
                                        "$add": ["$lastMonth.totalIncome", "$lastMonth.totalExpenses"]
                                    },
                                },
                                "in": {
                                    "$cond": [
                                        {"$eq": ["$$lastBalance", 0]},
                                        None,  # If last balance is zero, change is null
                                        {
                                            "$multiply": [
                                                {
                                                    "$divide": [
                                                        {"$subtract": ["$$thisBalance", "$$lastBalance"]},
                                                        {"$abs": "$$lastBalance"}
                                                    ]
                                                },
                                                100
                                            ]
                                        }
                                    ]
                                }
                            }
                        },
                    }
                },
            ]


            collection = TransactionModel.get_pymongo_collection()
            cursor = collection.aggregate(pipeline)
            results = await cursor.to_list(length=1)
            return results
    async def get_current_month_category_distribution(self, user_id: str, month: int = None, year: int = None):
        uid = ObjectId(user_id)
        now = datetime.now()
        if month is None:
            month = now.month
        if year is None:
            year = now.year
        this_month_start = datetime(year, month, 1)
        if month == 12:
            next_month_start = datetime(year + 1, 1, 1)
        else:
            next_month_start = datetime(year, month + 1, 1)
        pipeline = [
            {"$match": {"user_id.$id": uid, "date": {"$gte": this_month_start, "$lt": next_month_start}}},
            {
                "$group": {
                    "_id": "$category",       # Group by category
                    "totalAmount": {"$sum": "$amount"},  # Sum amounts per category
                }
            },
            {
                "$project": {
                    "category": "$_id",
                    "totalAmount": 1,
                    "_id": 0,
                }
            },
            {
                "$sort": {"totalAmount": -1}  # Sort descending by amount
            },
        ]

        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        results = await cursor.to_list(length=None)
        return results

    async def get_daily_transaction_totals(self, user_id: str, month: int, year: int):
        uid = ObjectId(user_id)
        start_date = datetime(year, month, 1)
        if month == 12:
            end_date = datetime(year + 1, 1, 1)
        else:
            end_date = datetime(year, month + 1, 1)

        print(f"DEBUG: Getting daily totals for user {user_id}, month {month}, year {year}")
        print(f"DEBUG: Date range: {start_date} to {end_date}")
        
        pipeline = [
            {
                "$match": {
                    "user_id.$id": uid,
                    "date": {"$gte": start_date, "$lt": end_date},
                    "amount": {"$lt": 0}
                }
            },
            {
                "$group": {
                    "_id": {"$dayOfMonth": "$date"},
                    "total": {"$sum": "$amount"}
                }
            },
            {
                "$project": {
                    "day": "$_id",
                    "total": {"$abs": "$total"},
                    "_id": 0
                }
            },
            {
                "$sort": {"day": 1}
            }
        ]

        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        results = await cursor.to_list(length=None)
        print(f"DEBUG: Found {len(results)} daily entries")
        print(f"DEBUG: Results: {results}")
        return results