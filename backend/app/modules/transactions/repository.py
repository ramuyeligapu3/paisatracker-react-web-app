from typing import List, Optional, Tuple
from bson import ObjectId
from beanie import PydanticObjectId
from beanie.operators import Or, RegEx
from backend.app.models.models import TransactionModel
import asyncio
from datetime import datetime, timedelta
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

    async def get_accounts_with_balances(self, user_id: str) -> List[dict]:
        uid = ObjectId(user_id)
        pipeline = [
            {"$match": {"user_id.$id": uid}},
            {"$group": {
                "_id": "$account",
                "balance": {"$sum": "$amount"}
            }},
            {"$project": {
                "_id": 0,
                "name": {"$ifNull": ["$_id", "Other"]},
                "balance": "$balance"
            }}
        ]
        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        rows = await cursor.to_list(length=None)
        return rows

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

    async def get_historical_spending_for_days(self, user_id: str, target_days: list, months_back: int = 3):
        uid = ObjectId(user_id)
        start_date = datetime.now() - timedelta(days=30 * months_back)
        
        pipeline = [
            {"$match": {
                "user_id.$id": uid,
                "date": {"$gte": start_date},
                "amount": {"$lt": 0}
            }},
            {"$addFields": {
                "dayOfMonth": {"$dayOfMonth": "$date"}
            }},
            {"$match": {
                "dayOfMonth": {"$in": target_days}
            }},
            {"$group": {
                "_id": "$category",
                "total": {"$sum": "$amount"}
            }},
            {"$sort": {"total": 1}}
        ]
        
        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        return await cursor.to_list(length=None)

    async def get_historical_cashflow_for_days(self, user_id: str, target_days: list, months_back: int = 3):
        uid = ObjectId(user_id)
        start_date = datetime.now() - timedelta(days=30 * months_back)
        
        pipeline = [
            {"$match": {
                "user_id.$id": uid,
                "date": {"$gte": start_date}
            }},
            {"$addFields": {
                "dayOfMonth": {"$dayOfMonth": "$date"}
            }},
            {"$match": {
                "dayOfMonth": {"$in": target_days}
            }},
            {"$group": {
                "_id": "$dayOfMonth",
                "income": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                "expense": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, {"$abs": "$amount"}, 0]}}
            }}
        ]
        
        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        return await cursor.to_list(length=None)

    async def get_app_stats(self, user_id: str):
        uid = ObjectId(user_id)
        now = datetime.now()

        # This Year
        year_start = datetime(now.year, 1, 1)
        next_year_start = datetime(now.year + 1, 1, 1)

        # This Month
        month_start = datetime(now.year, now.month, 1)
        if now.month == 12:
            next_month_start = datetime(now.year + 1, 1, 1)
        else:
            next_month_start = datetime(now.year, now.month + 1, 1)

        # This Week
        week_start = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=now.weekday())
        next_week_start = week_start + timedelta(days=7)

        pipeline = [
            {"$match": {"user_id.$id": uid}},
            {
                "$facet": {
                    "weekly": [
                        {"$match": {"date": {"$gte": week_start, "$lt": next_week_start}}},
                        {
                            "$group": {
                                "_id": None,
                                "income": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                                "expense": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]}}
                            }
                        }
                    ],
                    "monthly": [
                        {"$match": {"date": {"$gte": month_start, "$lt": next_month_start}}},
                        {
                            "$group": {
                                "_id": None,
                                "income": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                                "expense": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]}}
                            }
                        }
                    ],
                    "yearly": [
                        {"$match": {"date": {"$gte": year_start, "$lt": next_year_start}}},
                        {
                            "$group": {
                                "_id": None,
                                "income": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                                "expense": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]}}
                            }
                        }
                    ]
                }
            },
            {
                "$project": {
                    "weekly": {"$arrayElemAt": ["$weekly", 0]},
                    "monthly": {"$arrayElemAt": ["$monthly", 0]},
                    "yearly": {"$arrayElemAt": ["$yearly", 0]}
                }
            },
            {
                "$addFields": {
                    "weekly": {"$ifNull": ["$weekly", {"income": 0, "expense": 0}]},
                    "monthly": {"$ifNull": ["$monthly", {"income": 0, "expense": 0}]},
                    "yearly": {"$ifNull": ["$yearly", {"income": 0, "expense": 0}]}
                }
            }
        ]

        collection = TransactionModel.get_pymongo_collection()
        cursor = collection.aggregate(pipeline)
        results = await cursor.to_list(length=1)
        if results:
            return results[0]
        return {
            "weekly": {"income": 0, "expense": 0},
            "monthly": {"income": 0, "expense": 0},
            "yearly": {"income": 0, "expense": 0}
        }

    async def get_charts_data(self, user_id: str, time_filter: str = "month", selected_date: Optional[str] = None):
        uid = ObjectId(user_id)
        now = datetime.now().replace(microsecond=0)
        today_start = now.replace(hour=0, minute=0, second=0)
        
        if selected_date:
            try:
                base_date = datetime.fromisoformat(selected_date.replace("Z", "+00:00")).replace(hour=0, minute=0, second=0, microsecond=0)
            except ValueError:
                base_date = today_start
        else:
            base_date = today_start

        tf = time_filter.lower()

        # Standard comparison periods
        if tf == "day":
            start_date = base_date
            end_date = start_date + timedelta(days=1)
            prev_start_date = start_date - timedelta(days=1)
            group_by = {"$dateToString": {"format": "%Y-%m-%d", "date": "$date"}}
            hist_group_by = {"year": {"$year": "$date"}, "month": {"$month": "$date"}, "day": {"$dayOfMonth": "$date"}}
            
            # STABLE Window: Always T-60 to T+7 relative to TODAY, regardless of selection
            bar_start_date = today_start - timedelta(days=60)
            bar_end_date = today_start + timedelta(days=8)
        elif tf == "week":
            start_date = base_date - timedelta(days=base_date.weekday())
            end_date = start_date + timedelta(days=7)
            prev_start_date = start_date - timedelta(days=7)
            # Group by year-week to prevent overlap
            group_by = {"$dateToString": {"format": "%G-%V", "date": "$date"}}
            hist_group_by = {"year": {"$year": "$date"}, "week": {"$isoWeek": "$date"}}
            
            # Show 15 weeks of bars
            bar_start_date = start_date - timedelta(weeks=14)
            bar_end_date = end_date
        elif tf == "year":
            year = base_date.year
            start_date = datetime(year, 1, 1)
            end_date = datetime(year + 1, 1, 1)
            prev_start_date = datetime(year - 1, 1, 1)
            group_by = {"$month": "$date"}
            hist_group_by = {"year": {"$year": "$date"}}
            bar_start_date = start_date
            bar_end_date = end_date
        else: # month
            year = base_date.year
            month = base_date.month
            start_date = datetime(year, month, 1)
            if month == 12:
                end_date = datetime(year + 1, 1, 1)
            else:
                end_date = datetime(year, month + 1, 1)
            
            prev_month = month - 1 if month > 1 else 12
            prev_year = year if month > 1 else year - 1
            prev_start_date = datetime(prev_year, prev_month, 1)
            
            # Group by year-month
            group_by = {"$dateToString": {"format": "%Y-%m", "date": "$date"}}
            hist_group_by = {"year": {"$year": "$date"}, "month": {"$month": "$date"}}
            
            # Show 12 months of bars
            if month == 12:
                bar_start_date = datetime(year - 1, 1, 1)
            else:
                bar_start_date = datetime(year - 1, month + 1, 1)
            bar_end_date = end_date
        
        # Facets
        overall_start = min(prev_start_date, bar_start_date)
        overall_end = max(end_date, bar_end_date, (base_date + timedelta(days=1)))
        match_stage = {"$match": {"user_id.$id": uid, "date": {"$gte": overall_start, "$lt": overall_end}}}
        
        current_period_match = {"$match": {"date": {"$gte": start_date, "$lt": end_date}}}
        prev_period_match = {"$match": {"date": {"$gte": prev_start_date, "$lt": start_date}}}
        bar_period_match = {"$match": {"date": {"$gte": bar_start_date, "$lt": bar_end_date}, "amount": {"$lt": 0}}}
        
        pipeline = [
            match_stage,
            {
                "$facet": {
                    "totals": [
                        current_period_match,
                        {"$group": {"_id": None, "totalIncome": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}}, "totalExpenses": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]}}}}
                    ],
                    "lastTotals": [
                        prev_period_match,
                        {"$group": {"_id": None, "totalIncome": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}}, "totalExpenses": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, "$amount", 0]}}}}
                    ],
                    "categoryDonut": [
                        {"$match": {"date": {"$gte": start_date, "$lt": end_date}, "amount": {"$lt": 0}}}, 
                        {"$group": {"_id": "$category", "totalAmount": {"$sum": {"$abs": "$amount"}}}},
                        {"$project": {"category": "$_id", "totalAmount": 1, "_id": 0}},
                        {"$sort": {"totalAmount": -1}}
                    ],
                    "barChart": [
                        bar_period_match,
                        {
                            "$group": {
                                "_id": group_by,
                                "total": {"$sum": {"$abs": "$amount"}}
                            }
                        },
                        {"$project": {"period": "$_id", "total": 1, "_id": 0}},
                        {"$sort": {"period": 1}}
                    ]
                }
            }
        ]

        collection = TransactionModel.get_pymongo_collection()

        # Build hist_pipeline here so both queries can run in parallel via asyncio.gather
        hist_pipeline = [
            {"$match": {"user_id.$id": uid, "date": {"$lt": start_date}}},
            {"$group": {"_id": hist_group_by, "netSavings": {"$sum": "$amount"}}}
        ]

        # ⚡ Run main charts pipeline + savings-percentile pipeline IN PARALLEL
        results, hist_results = await asyncio.gather(
            collection.aggregate(pipeline).to_list(length=1),
            collection.aggregate(hist_pipeline).to_list(length=None)
        )

        if not results:
            return {"totalIncome": 0, "totalExpenses": 0, "netSavings": 0, "pieData": [], "barData": []}

        res = results[0]
        totals = res.get("totals", [])
        last_totals = res.get("lastTotals", [])
        total_income = abs(totals[0]["totalIncome"]) if totals and totals[0]["totalIncome"] else 0
        total_expenses = abs(totals[0]["totalExpenses"]) if totals and totals[0]["totalExpenses"] else 0
        last_income = abs(last_totals[0]["totalIncome"]) if last_totals and last_totals[0]["totalIncome"] else 0
        last_expenses = abs(last_totals[0]["totalExpenses"]) if last_totals and last_totals[0]["totalExpenses"] else 0

        def calc_change(current, last):
            if last == 0: return 0 if current == 0 else 100
            return round(((current - last) / last) * 100, 1)

        income_change = calc_change(total_income, last_income)
        expense_change = calc_change(total_expenses, last_expenses)
        current_net_savings = total_income - total_expenses

        # Percentile — computed from hist_results fetched in parallel above
        past_savings = [r.get("netSavings", 0) for r in hist_results]
        if len(past_savings) > 0:
            better_count = sum(1 for s in past_savings if s < current_net_savings)
            savings_percentile = int((better_count / len(past_savings)) * 100)
        else:
            savings_percentile = 100

        category_donut = res.get("categoryDonut", [])
        bar_chart_raw = res.get("barChart", [])
        raw_map = {item["period"]: item["total"] for item in bar_chart_raw}
        bar_data = []
        
        if tf == "day":
            for i in range(-3, 4):
                d = base_date + timedelta(days=i)
                dt_str = d.strftime("%Y-%m-%d")
                bar_data.append({
                    "label": d.strftime("%d/%m"),
                    "value": raw_map.get(dt_str, 0),
                    "isActive": i == 0,
                    "date": dt_str
                })
        elif tf == "week":
            # For Weekly mode, we want to return 15 bars (T to T-14)
            # Each bar represents total for that week
            current_monday = start_date # calculated above as base_date.start_of_week
            for i in range(15):
                d = current_monday - timedelta(weeks=14 - i) 
                # MongoDB aggregation used %G-%V
                week_key = d.strftime("%G-%V")
                bar_data.append({
                    "label": f"W{d.isocalendar()[1]}",
                    "value": raw_map.get(week_key, 0),
                    "isActive": d.date() == current_monday.date(),
                    "date": d.strftime("%Y-%m-%d") # Monday of that week
                })
        elif tf == "year":
            months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
            for i in range(1, 13):
                bar_data.append({
                    "label": months[i-1], "value": raw_map.get(i, 0), "isActive": i == base_date.month
                })
        else: # month
            # For Monthly mode, return 12 bars (T to T-11)
            # Each bar represents total for that month
            for i in range(12):
                # Calculate the month at offset
                # (month-1 - (11-i)) handles wrap correctly
                total_months = base_date.year * 12 + (base_date.month - 1)
                offset_months = total_months - (11 - i)
                y = offset_months // 12
                m = (offset_months % 12) + 1
                d = datetime(y, m, 1)
                
                # MongoDB aggregation used %Y-%m
                month_key = d.strftime("%Y-%m")
                bar_data.append({
                    "label": d.strftime("%b '%y"),
                    "value": raw_map.get(month_key, 0),
                    "isActive": y == base_date.year and m == base_date.month,
                    "date": d.strftime("%Y-%m-%d")
                })

        return {
            "totalIncome": total_income, "totalExpenses": total_expenses,
            "netSavings": current_net_savings, "incomeChange": income_change,
            "expenseChange": expense_change, "savingsPercentile": savings_percentile,
            "pieData": category_donut, "barData": bar_data
        }
