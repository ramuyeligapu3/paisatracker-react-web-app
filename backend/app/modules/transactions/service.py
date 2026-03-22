from datetime import datetime
from typing import Optional
from backend.app.modules.transactions.repository import TransactionRepository
from backend.app.common.utils import response
from backend.app.core.exceptions import AppException

class TransactionService:
    def __init__(self, repo: TransactionRepository):
        self.repo = repo

    async def create_transaction(self, user_id: str, data: dict):
        return await self.repo.create_transaction(user_id, data)
    async def list_transactions(
        self,
        user_id: str,
        search: str,
        category: str,
        account: str,
        start_date: Optional[datetime],
        end_date: Optional[datetime],
        page: int,
        limit: int,
    ):
        skip = (page - 1) * limit
        total, transactions = await self.repo.get_transactions(
            user_id, search, category, account, start_date, end_date, skip, limit
        )
        return {
            "total": total,
            "transactions": [
                {
                    "id": str(t.id),
                    "date": t.date,
                    "description": t.description,
                    "category": t.category,
                    "account": t.account,
                    "amount": t.amount
                } for t in transactions
            ]
        }

    async def update_transaction(self, id: str, data: dict):
        tx = await self.repo.get_transaction_by_id(id)
        if not tx:
            raise AppException("Transaction not found", 404)
        return await self.repo.update_transaction(tx, data)
        
    async def delete_transaction(self, id: str):
        tx = await self.repo.get_transaction_by_id(id)
        if not tx:
            raise AppException("Transaction not found", 404)
        return await self.repo.delete_transaction(tx)
    
    async def get_monthly_summary(self,user_id:str, month: int = None, year: int = None):
        summery=await self.repo.get_monthly_summary_with_change(user_id, month, year)
        if summery:
                return summery[0]
        else:
            return {
                "totalIncome": 0,
                "totalExpenses": 0,
                "netBalance": 0,
                "incomeChange": None,
                "expensesChange": None,
                "balanceChange": None,
            }
    async def get_current_month_category_distribution(self,user_id:str, month: int = None, year: int = None):
        summery=await self.repo.get_current_month_category_distribution(user_id, month, year)
        return summery

    async def get_daily_spending_analytics(self, user_id: str, month: int = None, year: int = None):
        now = datetime.now()
        month = month or now.month
        year = year or now.year

        # Get raw data from repo (list of {day: 1, total: 500})
        raw_data = await self.repo.get_daily_transaction_totals(user_id, month, year)
        data_map = {item["day"]: item["total"] for item in raw_data}

        # Generate full month days
        import calendar
        _, num_days = calendar.monthrange(year, month)
        
        analytics = []
        for day in range(1, num_days + 1):
            analytics.append({
                "date": f"{year}-{month:02d}-{day:02d}",
                "day": day,
                "amount": data_map.get(day, 0)
            })
            
        return analytics

    DEFAULT_CATEGORIES = [
        "Food & Dining", "Groceries", "Housing/Rent", "Transportation", "Fuel", "Income", "Entertainment",
        "Bills & Utilities", "Shopping", "Healthcare", "Education", "Other",
    ]
    DEFAULT_ACCOUNTS = ["Checking Account", "Savings Account", "Credit Card", "Cash", "Other"]

    async def get_categories(self, user_id: str) -> list:
        used = await self.repo.get_distinct_categories(user_id)
        combined = list(dict.fromkeys(self.DEFAULT_CATEGORIES + [c for c in used if c not in self.DEFAULT_CATEGORIES]))
        return combined

    async def get_accounts(self, user_id: str) -> list:
        used = await self.repo.get_distinct_accounts(user_id)
        combined = list(dict.fromkeys(self.DEFAULT_ACCOUNTS + [a for a in used if a and a not in self.DEFAULT_ACCOUNTS]))
        return combined

    async def get_app_stats(self, user_id: str):
        return await self.repo.get_app_stats(user_id)

    async def get_charts_data(self, user_id: str, time_filter: str = "Month", selected_date: Optional[str] = None):
        return await self.repo.get_charts_data(user_id, time_filter, selected_date)

    async def get_ai_insights(self, user_id: str):
        # 1. Fetch data
        now = datetime.now()
        days_in_month = 30
        current_day = now.day
        
        summary = await self.get_monthly_summary(user_id)
        categories_data = await self.get_current_month_category_distribution(user_id)
        
        income = summary.get("totalIncome", 0)
        expenses = abs(summary.get("totalExpenses", 0))
        net = income - expenses
        
        # --- HEALTH SCORE ---
        score = 50
        savings_rate = 0
        if income > 0:
            savings_rate = net / income
            score = int(min(100, max(0, 50 + (savings_rate * 100))))
        else:
            if expenses > 0: score = 30
            else: score = 50
        
        status = "Good"
        if score >= 85: status = "Excellent"
        elif score >= 60: status = "Good"
        elif score >= 40: status = "Fair"
        else: status = "Needs Attention"
            
        runway = "Low risk • 3+ months runway" if score >= 60 else "High risk • <1 month runway"
        debt_to_income = f"{int((expenses / income * 100))}%" if income > 0 else "0%"
        
        highlight_pct = f"{int(savings_rate * 100)}%" if savings_rate > 0 else "0%"
        msg_prefix = "Your financial health is strong. You are saving " if savings_rate > 0 else "Your financial health needs attention. You are overspending by "
        msg_suffix = " more than your average this month!" if savings_rate > 0 else " compared to your income!"
        
        # --- SMART RECOMMENDATIONS ---
        recs = []
        if income == 0 and expenses > 0:
            recs.append({
                "type": "warning",
                "title": "Missing Income Data",
                "message": "We couldn't find any income logged this month. Add your salary to get accurate predictions.",
                "buttonText": "Add Income",
                "buttonType": "outline",
                "icon": "alert-triangle"
            })
        else:
            if current_day > 5 and (expenses / current_day * days_in_month) > income and income > 0:
                 proj_expense = int(expenses / current_day * days_in_month)
                 recs.append({
                     "type": "warning",
                     "title": "Pacing over budget",
                     "message": f"At your current spending pace, you will spend ₹{proj_expense} this month, slightly exceeding your income.",
                     "buttonText": "Review Spending",
                     "buttonType": "outline",
                     "icon": "alert-triangle"
                 })
                 
            if categories_data and expenses > 0:
                 expense_cats = [c for c in categories_data if c.get("totalAmount", 0) < 0]
                 if expense_cats:
                     top_c = max(expense_cats, key=lambda x: abs(x.get("totalAmount", 0)))
                     c_name = top_c.get("category", "Other")
                     c_amt = abs(top_c.get("totalAmount", 0))
                     if c_amt > (expenses * 0.4):
                         recs.append({
                             "type": "warning",
                             "title": f"High spending in {c_name}",
                             "message": f"This category takes up {int((c_amt/expenses)*100)}% of your expenses! Setting a limit is highly advised.",
                             "buttonText": f"Budget {c_name}",
                             "buttonType": "outline",
                             "icon": "alert-circle"
                         })
                         
            if net > 500:
                recs.append({
                    "type": "opportunity",
                    "title": "Savings Opportunity",
                    "message": f"Based on your steady balance, you can safely deploy ₹{int(net * 0.5)} to investments right now.",
                    "buttonText": f"Invest ₹{int(net * 0.5)}",
                    "buttonType": "solid",
                    "icon": "trending-up"
                })
            elif net >= 0 and len(recs) == 0:
                recs.append({
                    "type": "goal",
                    "title": "On Track!",
                    "message": "You are perfectly on track. Maintain your current pace to ensure you meet your end-of-month savings goal.",
                    "buttonText": "View Goals",
                    "buttonType": "solid_dual",
                    "secondButtonText": "Remind me",
                    "icon": "target"
                })

        # --- UPCOMING CASHFLOW ---
        from datetime import timedelta
        
        cf_chart = []
        today = datetime.now()
        
        target_dates = [today + timedelta(days=i-2) for i in range(5)]
        target_days = [d.day for d in target_dates]
        
        historical_cf = await self.repo.get_historical_cashflow_for_days(user_id, target_days)
        # Convert to dictionary keyed by dayOfMonth for easy lookup
        cf_dict = {item["_id"]: item for item in historical_cf} if historical_cf else {}
        
        total_pred_inflow = 0
        total_pred_outflow = 0
        
        for i, d_obj in enumerate(target_dates):
            day_val = d_obj.day
            day_hist = cf_dict.get(day_val, {"income": 0, "expense": 0})
            
            # Divide by 3 to get monthly average for that day
            day_inflow = day_hist.get("income", 0) / 3.0
            day_outflow = day_hist.get("expense", 0) / 3.0
            
            total_pred_inflow += day_inflow
            total_pred_outflow += day_outflow
            
            # Base height + 50% of (inflow + outflow) capped at 90 for visual bar height
            bar_value = 30 + min(60, (day_inflow + day_outflow) / 20)
            
            cf_chart.append({
                "label": d_obj.strftime("%a"),
                "value": bar_value if (day_inflow > 0 or day_outflow > 0) else (40 + (i*5)), # fallback
                "isToday": i == 2
            })
            
        pred_inflow = int(total_pred_inflow) if total_pred_inflow > 0 else (int(income * 1.1) if income > 0 else 1240)
        pred_outflow = int(total_pred_outflow) if total_pred_outflow > 0 else (int(expenses * 1.2) if expenses > 0 else 980)
        
        # Analyze historical spending for the incoming 5 days (for text warning)
        target_days = [(today + timedelta(days=i)).day for i in range(5)]
        historical_spending = await self.repo.get_historical_spending_for_days(user_id, target_days)
        
        dyn_warning = ""
        date_span_text = f"between the {target_dates[0].day}th and {target_dates[-1].day}th of the month"
        
        if historical_spending and len(historical_spending) > 0:
            top_category = historical_spending[0].get("_id", "Various items")
            raw_amt = abs(historical_spending[0].get("total", 0))
            avg_amt = raw_amt / 3.0  # Over 3 months
            
            if avg_amt > 300:
                dyn_warning = f"Prediction: Historically, you spend ~₹{int(avg_amt)} on {top_category} {date_span_text}. Plan your balance accordingly!"
            else:
                dyn_warning = f"Prediction: Your historical spending {date_span_text} is usually light (mostly {top_category})."
        else:
            if expenses == 0:
                dyn_warning = "No recent spending detected! Great time to set up new saving goals."
            else:
                dyn_warning = f"Prediction: No historical spikes found {date_span_text}. Cashflow looks healthy!"
            
        upcoming_cashflow = {
            "chart": cf_chart,
            "predictedInflow": f"+₹{pred_inflow}",
            "predictedOutflow": f"-₹{pred_outflow}",
            "warningMessage": dyn_warning
        }

        # --- SPENDING BREAKDOWN ---
        sb = []
        sorted_cats = []
        # Expanded premium palette: Red, Dark Blue, Light Blue, Orange, Grey, Soft Red, Soft Blue, Soft Grey
        colors = ["#FC8181", "#3B82F6", "#93C5FD", "#F59E0B", "#94A3B8", "#FDA4AF", "#BFDBFE", "#CBD5E1"]
        if categories_data and expenses > 0:
            # Filter strictly for expenses (amount < 0) and use abs() for sorting
            expense_cats = [c for c in categories_data if c.get("totalAmount", 0) < 0]
            sorted_cats = sorted(expense_cats, key=lambda x: abs(x.get("totalAmount", 0)), reverse=True)
            for i, c in enumerate(sorted_cats):
                amt = abs(c.get("totalAmount", 0))
                sb.append({
                    "category": c.get("category", "Other"),
                    "amount": f"₹{int(amt)}",
                    "color": colors[i % len(colors)],
                    "percent": int((amt / expenses) * 100)
                })
        else:
            sb = [
                {"category": "Food & Dining", "amount": "₹420", "color": "#FC8181", "percent": 45},
                {"category": "Transportation", "amount": "₹185", "color": "#3B82F6", "percent": 25},
                {"category": "Entertainment", "amount": "₹120", "color": "#93C5FD", "percent": 15}
            ]

        # --- DEEPER AI INSIGHTS ---
        deeper = []
        if income > 0:
            if savings_rate >= 0.2:
                deeper.append({"type": "success", "title": "Income stability & Growth", "text": f"Your savings rate is a stellar {int(savings_rate*100)}%. Keep securing your income for long-term growth."})
            elif savings_rate > 0:
                deeper.append({"type": "info", "title": "Income & Saving", "text": f"You are saving {int(savings_rate*100)}% of your income. Aim to increase this to 20% over time."})
            else:
                deeper.append({"type": "danger", "title": "Negative Cashflow", "text": f"You are currently spending {int((expenses/income)*100)}% of your income! Look to minimize unnecessary expenses immediately."})
        else:
            deeper.append({"type": "warning", "title": "Missing income data", "text": "We can't measure your financial stability without recorded income. Log a paycheck soon!"})
            
        if sorted_cats and len(sorted_cats) > 0:
            top_cat = sorted_cats[0].get("category", "Various")
            top_cat_amt = abs(sorted_cats[0].get("totalAmount", 0))
            deeper.append({"type": "warning", "title": "Lifestyle breakdown", "text": f"Your biggest outflow is {top_cat} (₹{int(top_cat_amt)}). Make sure this aligns with your budget rules."})
            
        if net > 2000:
             deeper.append({"type": "info", "title": "Goal acceleration", "text": f"You have a strong surplus of ₹{int(net)}. Consider deploying this extra cash into high-yield investments."})
             
        # Fallbacks for empty states
        if len(deeper) < 3:
            deeper.append({"type": "info", "title": "Data logging", "text": "The more transactions you log, the smarter PaisaaTracker AI will get!"})

        # --- ACTION PLAN ---
        action_plan = []
        if net > 0:
            action_plan.append({"text": f"Move ₹{int(net * 0.3)} exactly, from checking to an emergency/savings fund today.", "dotColor": "#3B82F6"})
        else:
            action_plan.append({"text": f"Cut non-essential expenses to cover your current ₹{int(abs(net))} deficit.", "dotColor": "#EF4444"})
            
        if sorted_cats and len(sorted_cats) > 0:
            top_cat = sorted_cats[0].get("category", "Various")
            action_plan.append({"text": f"Set a strict weekly budget limit exclusively for {top_cat}.", "dotColor": "#F59E0B"})
            
        action_plan.append({"text": "Enable real-time manual tracking for all cash transactions to maintain 100% accurate AI predictions.", "dotColor": "#7DD3FC"})

        return {
            "health": {
                "score": score,
                "status": status,
                "messagePrefix": msg_prefix,
                "highlight": highlight_pct,
                "messageSuffix": msg_suffix,
                "runway": runway,
                "debtToIncome": debt_to_income
            },
            "smartRecommendations": recs,
            "upcomingCashflow": upcoming_cashflow,
            "spendingBreakdown": sb,
            "deeperInsights": deeper,
            "actionPlan": action_plan
        }

