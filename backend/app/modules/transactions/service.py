import asyncio
from datetime import datetime
from typing import Optional
from backend.app.modules.transactions.repository import TransactionRepository
from backend.app.common.utils import response
from backend.app.core.exceptions import AppException

class TransactionService:
    def __init__(self, repo: TransactionRepository):
        self.repo = repo

    async def create_transaction(self, user_id: str, data: dict):
        new_tx = await self.repo.create_transaction(user_id, data)
        asyncio.create_task(self.check_and_notify_budget(user_id, new_tx.category, new_tx.date))
        return new_tx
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
        
        # Convert date to datetime if present, as BSON encoder does not support datetime.date
        if "date" in data:
            from datetime import date
            if isinstance(data["date"], date) and not isinstance(data["date"], datetime):
                data["date"] = datetime.combine(data["date"], datetime.min.time())

        await self.repo.update_transaction(tx, data)
        asyncio.create_task(self.check_and_notify_budget(str(tx.user_id.ref.id), tx.category, tx.date))

    async def check_and_notify_budget(self, user_id: str, category: str, date_obj: datetime):
        try:
            from backend.app.models.models import BudgetModel, NotificationModel, UserModel
            from beanie import PydanticObjectId
            from bson import ObjectId
            
            month = date_obj.month
            year = date_obj.year
            uid = ObjectId(user_id)
            
            budget = await BudgetModel.find_one(
                BudgetModel.user_id.id == uid,
                BudgetModel.category == category,
                BudgetModel.month == month,
                BudgetModel.year == year
            )
            if not budget:
                return

            month_start = datetime(year, month, 1)
            if month == 12:
                month_end = datetime(year + 1, 1, 1)
            else:
                month_end = datetime(year, month + 1, 1)
                
            from backend.app.models.models import TransactionModel
            transactions = await TransactionModel.find(
                TransactionModel.user_id.id == uid,
                TransactionModel.category == category,
                TransactionModel.date >= month_start,
                TransactionModel.date < month_end,
                TransactionModel.amount < 0
            ).to_list()
            
            total_spent = sum(abs(t.amount) for t in transactions)
            
            threshold = getattr(budget, "alert_threshold", 80.0) or 80.0
            threshold_fraction = threshold / 100.0
            
            if total_spent >= budget.amount * threshold_fraction:
                is_exceeded = total_spent > budget.amount
                month_name = date_obj.strftime("%B")
                if is_exceeded:
                    title = f"Budget Limit Reached: {category}"
                    body = f"You have exceeded your {month_name} budget of ₹{budget.amount:.2f} for {category}. Current spending is ₹{total_spent:.2f}."
                else:
                    percent_used = int(round(total_spent / budget.amount * 100))
                    title = f"Budget Nearing Limit: {category}"
                    body = f"You have used {percent_used}% of your {month_name} budget of ₹{budget.amount:.2f} for {category}. Current spending is ₹{total_spent:.2f}."

                existing = await NotificationModel.find_one(
                    NotificationModel.user_id.id == uid,
                    NotificationModel.type == "budget",
                    NotificationModel.title == title,
                    NotificationModel.created_at >= month_start,
                    NotificationModel.created_at < month_end
                )
                if not existing:
                    user = await UserModel.get(PydanticObjectId(user_id))
                    if not user:
                        return
                        
                    notification = NotificationModel(
                        user_id=user,
                        title=title,
                        body=body,
                        type="budget"
                    )
                    await notification.insert()
                    
                    try:
                        from backend.app.common.notification_service import send_push_notification
                        await send_push_notification(user, title, body)
                    except Exception as pe:
                        print(f"[Push Alert Error]: {pe}")
        except Exception as e:
            print(f"[Budget Alert Error]: {e}")

        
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
        aggregated = await self.repo.get_accounts_with_balances(user_id)
        
        # Build mapping of balances, initialized with default accounts
        balances = {acc: 0.0 for acc in self.DEFAULT_ACCOUNTS}
        
        for item in aggregated:
            name = item.get("name") or "Other"
            balance = item.get("balance") or 0.0
            balances[name] = balance
            
        # Define sort priority
        def get_sort_key(acc_name):
            try:
                return self.DEFAULT_ACCOUNTS.index(acc_name)
            except ValueError:
                return len(self.DEFAULT_ACCOUNTS)
                
        result = [{"name": name, "balance": balance} for name, balance in balances.items()]
        result.sort(key=lambda x: (get_sort_key(x["name"]), x["name"]))
        return result

    async def get_app_stats(self, user_id: str):
        return await self.repo.get_app_stats(user_id)

    async def get_charts_data(self, user_id: str, time_filter: str = "Month", selected_date: Optional[str] = None):
        return await self.repo.get_charts_data(user_id, time_filter, selected_date)

    async def get_ai_insights(self, user_id: str):
        # 1. Fetch data
        import calendar
        from backend.app.models.models import BudgetModel, SavingsGoalModel, RecurringTransactionModel
        from bson import ObjectId
        
        now = datetime.now()
        _, days_in_month = calendar.monthrange(now.year, now.month)
        current_day = now.day
        
        summary = await self.get_monthly_summary(user_id)
        categories_data = await self.get_current_month_category_distribution(user_id)
        
        income = summary.get("totalIncome", 0)
        expenses = abs(summary.get("totalExpenses", 0))
        net = income - expenses
        
        # Fetch actual budgets
        try:
            uid = ObjectId(user_id)
            user_budgets = await BudgetModel.find(
                BudgetModel.user_id.id == uid,
                BudgetModel.month == now.month,
                BudgetModel.year == now.year
            ).to_list()
            total_budget_limit = sum(b.amount for b in user_budgets if b.amount > 0)
        except Exception as e:
            print(f"[AI Insights Budget Fetch Error]: {e}")
            user_budgets = []
            total_budget_limit = 0

        # Fetch active savings goals
        try:
            user_goals = await SavingsGoalModel.find(
                SavingsGoalModel.user_id.id == uid
            ).to_list()
        except Exception as e:
            print(f"[AI Insights Goals Fetch Error]: {e}")
            user_goals = []

        # Fetch active recurring transactions due in the next 7 days
        try:
            from datetime import timedelta
            today_start = datetime(now.year, now.month, now.day)
            upcoming_days_limit = today_start + timedelta(days=7)
            user_recurring = await RecurringTransactionModel.find(
                RecurringTransactionModel.user_id.id == uid,
                RecurringTransactionModel.is_active == True,
                RecurringTransactionModel.next_date >= today_start,
                RecurringTransactionModel.next_date <= upcoming_days_limit
            ).to_list()
        except Exception as e:
            print(f"[AI Insights Recurring Fetch Error]: {e}")
            user_recurring = []
            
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
        proj_expense = int(expenses / current_day * days_in_month) if current_day > 0 else expenses

        if income == 0 and expenses > 0:
            recs.append({
                "type": "warning",
                "title": "Missing Income Data",
                "message": "We couldn't find any income logged this month. Add your salary to get accurate predictions.",
                "buttonText": "Add Income",
                "buttonType": "outline",
                "icon": "alert-triangle"
            })
        
        # Pacing over Budget Calculation (based on actual budget limit set)
        if total_budget_limit > 0:
            if proj_expense > total_budget_limit:
                overage = proj_expense - total_budget_limit
                recs.append({
                    "type": "warning",
                    "title": "Pacing Over Budget",
                    "message": f"At your current pace, you're projected to spend ₹{proj_expense} this month, exceeding your total budget limit of ₹{total_budget_limit} by ₹{overage}.",
                    "buttonText": "Review Spending",
                    "buttonType": "outline",
                    "icon": "alert-triangle"
                })
            else:
                recs.append({
                    "type": "success",
                    "title": "Pacing On Track",
                    "message": f"You are pacing beautifully within your monthly budget. Projected spending is ₹{proj_expense} against a limit of ₹{total_budget_limit}.",
                    "buttonText": "View Budgets",
                    "buttonType": "solid",
                    "icon": "check-circle"
                })
        else:
            # Fallback to income if no budget limits are set
            if income > 0 and proj_expense > income:
                overage = proj_expense - income
                recs.append({
                    "type": "warning",
                    "title": "Pacing Over Income",
                    "message": f"At your current pace, you're projected to spend ₹{proj_expense} this month, exceeding your income of ₹{income} by ₹{overage}.",
                    "buttonText": "Review Spending",
                    "buttonType": "outline",
                    "icon": "alert-triangle"
                })
            else:
                recs.append({
                    "type": "info",
                    "title": "Set Budget Limits",
                    "message": "You haven't set any monthly budget limits yet. Setting budgets is the best way to keep your spending in check.",
                    "buttonText": "Set Budgets",
                    "buttonType": "solid",
                    "icon": "target"
                })

        # Category-specific pacing analysis
        pacing_warnings = []
        if user_budgets and categories_data:
            for b in user_budgets:
                if b.amount <= 0:
                    continue
                # Find matching category spent
                cat_spent = 0
                for c in categories_data:
                    if c.get("category") == b.category:
                        cat_spent = abs(c.get("totalAmount", 0))
                        break
                
                # Projected spent for this category
                proj_cat_spent = int(cat_spent / current_day * days_in_month) if current_day > 0 else cat_spent
                if proj_cat_spent > b.amount:
                    cat_overage = proj_cat_spent - b.amount
                    pacing_warnings.append(f"{b.category} (exceeding by ₹{int(cat_overage)})")

        if pacing_warnings:
            recs.append({
                "type": "warning",
                "title": "Category Budget Warnings",
                "message": f"You are pacing over budget in: {', '.join(pacing_warnings[:2])}. Consider cutting back in these categories.",
                "buttonText": "Review Budgets",
                "buttonType": "outline",
                "icon": "trending-up"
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
                     
        # Upcoming Recurring Bill Alert recommendation
        if user_recurring:
            for r in user_recurring[:1]:
                recs.append({
                    "type": "warning",
                    "title": f"Upcoming Bill: {r.description}",
                    "message": f"Your recurring payment of ₹{int(r.amount)} for {r.description} is due on {r.next_date.strftime('%b %d')}. Ensure your account has sufficient balance.",
                    "buttonText": "View Subscriptions",
                    "buttonType": "outline",
                    "icon": "calendar"
                })

        # Savings Goal Acceleration recommendation
        active_goals = [g for g in user_goals if g.current_amount < g.target_amount]
        if active_goals:
            closest_goal = min(active_goals, key=lambda g: g.deadline if g.deadline else datetime.max)
            remaining = closest_goal.target_amount - closest_goal.current_amount
            
            if net > 1000:
                boost_amt = int(net * 0.4)
                recs.append({
                    "type": "opportunity",
                    "title": f"Boost your goal: {closest_goal.name}",
                    "message": f"You have a surplus of ₹{int(net)} this month. Transfer ₹{boost_amt} to your '{closest_goal.name}' goal to reach it faster!",
                    "buttonText": "Fund Goal",
                    "buttonType": "solid",
                    "icon": "target"
                })
            else:
                recs.append({
                    "type": "opportunity",
                    "title": f"Track Savings: {closest_goal.name}",
                    "message": f"You need ₹{int(remaining)} more to complete your goal '{closest_goal.name}'. Keep up the steady progress!",
                    "buttonText": "View Goals",
                    "buttonType": "solid",
                    "icon": "target"
                })
        elif net > 500:
            recs.append({
                "type": "opportunity",
                "title": "Savings Opportunity",
                "message": f"Based on your steady balance, you can safely deploy ₹{int(net * 0.5)} to investments right now.",
                "buttonText": f"Invest ₹{int(net * 0.5)}",
                "buttonType": "solid",
                "icon": "trending-up"
            })
            
        if len(recs) == 0:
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
        colors = ["#FC8181", "#3B82F6", "#93C5FD", "#F59E0B", "#94A3B8", "#FDA4AF", "#BFDBFE", "#CBD5E1"]
        if categories_data and expenses > 0:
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
        if total_budget_limit > 0:
            pct_budget_used = int((expenses / total_budget_limit) * 100)
            if pct_budget_used > 100:
                deeper.append({
                    "type": "danger",
                    "title": "Budget Breached",
                    "text": f"You have already spent {pct_budget_used}% of your total budget limit (₹{total_budget_limit}). Limit your discretionary spending."
                })
            elif pct_budget_used > 80:
                deeper.append({
                    "type": "warning",
                    "title": "Nearing Budget Limit",
                    "text": f"You have spent {pct_budget_used}% of your total monthly budget (₹{total_budget_limit}). Try to slow down your current spending pace."
                })
            else:
                deeper.append({
                    "type": "success",
                    "title": "Within Budget Pace",
                    "text": f"You have spent {pct_budget_used}% of your monthly budget (₹{total_budget_limit}). You are pacing beautifully."
                })
        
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
        
        # Budget-based action step
        if total_budget_limit > 0 and proj_expense > total_budget_limit:
            remaining_days = max(1, days_in_month - current_day)
            daily_saving_needed = int((proj_expense - total_budget_limit) / remaining_days)
            action_plan.append({
                "text": f"Reduce daily spending by ₹{daily_saving_needed} to stay under your total monthly budget.",
                "dotColor": "#EF4444"
            })
        elif total_budget_limit > 0:
            remaining_days = max(1, days_in_month - current_day)
            remaining_allowance = max(0, total_budget_limit - expenses)
            daily_allowance = int(remaining_allowance / remaining_days)
            action_plan.append({
                "text": f"Limit spending to ₹{daily_allowance} daily for the remaining {remaining_days} days to hit your budget goal.",
                "dotColor": "#10B981"
            })
            
        if net > 0:
            action_plan.append({"text": f"Move ₹{int(net * 0.3)} exactly, from checking to an emergency/savings fund today.", "dotColor": "#3B82F6"})
        else:
            action_plan.append({"text": f"Cut non-essential expenses to cover your current ₹{int(abs(net))} deficit.", "dotColor": "#EF4444"})
            
        if sorted_cats and len(sorted_cats) > 0:
            top_cat = sorted_cats[0].get("category", "Various")
            action_plan.append({"text": f"Set a strict weekly budget limit exclusively for {top_cat}.", "dotColor": "#F59E0B"})
            
        action_plan.append({"text": "Enable real-time manual tracking for all cash transactions to maintain 100% accurate AI predictions.", "dotColor": "#7DD3FC"})

        # Attempt to get AI-driven insights via Gemini
        from backend.app.core.config import settings
        if settings.GEMINI_API_KEY:
            try:
                import logging
                logger = logging.getLogger("uvicorn.error")
                from backend.app.models.models import AIInsightsCacheModel, UserModel

                today_str = datetime.utcnow().strftime("%Y-%m-%d")
                
                # Check for cached insights today
                cache_entry = await AIInsightsCacheModel.find_one(
                    AIInsightsCacheModel.user_id.id == ObjectId(user_id),
                    AIInsightsCacheModel.last_requested_date == today_str
                )

                ai_insights = None
                
                if cache_entry:
                    # Return cached insights directly from DB
                    logger.info(f"[AI Insights] Serving cached response from today for user {user_id}.")
                    ai_insights = cache_entry.cached_insights
                else:
                    # We can call Gemini API!
                    context_data = {
                        "totalIncome": income,
                        "totalExpenses": expenses,
                        "netBalance": net,
                        "savingsRate": savings_rate,
                        "budgets": [{"category": b.category, "amount": b.amount} for b in user_budgets],
                        "goals": [{"name": g.name, "target": g.target_amount, "current": g.current_amount} for g in user_goals],
                        "recurring": [{"description": r.description, "amount": r.amount, "next_date": r.next_date.strftime('%Y-%m-%d')} for r in user_recurring],
                        "categoryDistribution": [{"category": c.get("category"), "amount": abs(c.get("totalAmount", 0))} for c in categories_data]
                    }
                    from backend.app.modules.ai.service import AIService
                    ai_service = AIService()
                    
                    # Generate insights
                    ai_insights = await ai_service.generate_ai_insights(context_data)
                    
                    if ai_insights:
                        logger.info("[AI Insights] Successfully generated insights using Gemini!")
                        # Save/update cache
                        if cache_entry:
                            cache_entry.cached_insights = ai_insights
                            cache_entry.request_count_today += 1
                            await cache_entry.save()
                        else:
                            # Create new cache entry for today, delete any older entries for this user to keep DB clean
                            await AIInsightsCacheModel.find(
                                AIInsightsCacheModel.user_id.id == ObjectId(user_id)
                            ).delete()
                            
                            new_cache = AIInsightsCacheModel(
                                user_id=UserModel.link_from_id(ObjectId(user_id)),
                                cached_insights=ai_insights,
                                last_requested_date=today_str,
                                request_count_today=1
                            )
                            await new_cache.insert()
                    elif cache_entry:
                        # If Gemini failed but we have a cache from earlier today, fall back to that cache instead of rule-based logic!
                        logger.warning("[AI Insights] Gemini failed, falling back to cached insights from earlier today.")
                        ai_insights = cache_entry.cached_insights

                if ai_insights:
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
                        "smartRecommendations": ai_insights["smartRecommendations"],
                        "upcomingCashflow": upcoming_cashflow,
                        "spendingBreakdown": sb,
                        "deeperInsights": ai_insights["deeperInsights"],
                        "actionPlan": ai_insights["actionPlan"]
                    }
            except Exception as e:
                import logging
                logging.getLogger("uvicorn.error").warning(f"[AI Insights] Gemini failed. Falling back to rule-based insights: {e}")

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

    async def get_full_analysis_report(self, user_id: str):
        from datetime import datetime
        from bson import ObjectId
        from backend.app.models.models import TransactionModel
        import bson
        
        # Initialize empty result structure
        empty_res = {
            "summary": {"totalIncome": 0, "totalExpenses": 0, "netBalance": 0, "savingsRate": 0},
            "wealthTrajectory": [],
            "categoryTrends": {"months": [], "categories": [], "trends": {}},
            "behavior": [],
            "monthlyPerformance": []
        }

        try:
            if not user_id or user_id == "null" or user_id == "undefined":
                return empty_res

            uid = ObjectId(user_id)
            collection = TransactionModel.get_pymongo_collection()
            
            # Calculate current year start
            current_year = datetime.now().year
            year_start = datetime(current_year, 1, 1)
            
            # 1. Basic KPIs & Performance (Single Pipeline)
            pipeline = [
                {
                    "$match": {
                        "$and": [
                            {
                                "$or": [
                                    {"user_id.$id": uid},
                                    {"user_id": uid}
                                ]
                            },
                            {"date": {"$gte": year_start}}
                        ]
                    }
                },
                {
                    "$facet": {
                        "summary": [
                            {
                                "$group": {
                                    "_id": None,
                                    "totalIncome": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                                    "totalExpenses": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, {"$abs": "$amount"}, 0]}}
                                }
                            }
                        ],
                        "trajectory": [
                            {"$sort": {"date": 1}},
                            {
                                "$group": {
                                    "_id": {"$dateToString": {"format": "%Y-%m", "date": "$date"}},
                                    "amount": {"$sum": "$amount"},
                                    "sortDate": {"$last": "$date"}
                                }
                            },
                            {"$sort": {"sortDate": 1}}
                        ],
                        "catTrends": [
                            {"$match": {"amount": {"$lt": 0}}},
                            {
                                "$group": {
                                    "_id": {
                                        "month": {"$dateToString": {"format": "%Y-%m", "date": "$date"}},
                                        "category": "$category"
                                    },
                                    "total": {"$sum": {"$abs": "$amount"}}
                                }
                            }
                        ],
                        "behavior": [
                            {"$match": {"amount": {"$lt": 0}}},
                            {
                                "$group": {
                                    "_id": {"$dayOfWeek": "$date"},
                                    "total": {"$sum": {"$abs": "$amount"}}
                                }
                            }
                        ],
                        "categoryDistribution": [
                        {"$match": {"amount": {"$lt": 0}}},
                        {
                            "$group": {
                                "_id": "$category",
                                "total": {"$sum": {"$abs": "$amount"}}
                            }
                        },
                        {"$sort": {"total": -1}}
                    ],
                    "monthlyPerformance": [
                            {
                                "$group": {
                                    "_id": {"$dateToString": {"format": "%Y-%m", "date": "$date"}},
                                    "income": {"$sum": {"$cond": [{"$gt": ["$amount", 0]}, "$amount", 0]}},
                                    "expense": {"$sum": {"$cond": [{"$lt": ["$amount", 0]}, {"$abs": "$amount"}, 0]}},
                                    "sortDate": {"$last": "$date"}
                                }
                            },
                            {"$sort": {"sortDate": 1}},
                            {"$limit": 6}
                        ]
                    }
                }
            ]
            
            results = await collection.aggregate(pipeline).to_list(length=1)
            if not results:
                return empty_res

            res = results[0]
            
            # 2. Process Summary
            summ_list = res.get("summary", [])
            summ = summ_list[0] if summ_list else {"totalIncome": 0, "totalExpenses": 0}
            total_income = summ.get("totalIncome", 0)
            total_expenses = summ.get("totalExpenses", 0)
            net_balance = total_income - total_expenses
            savings_rate = (net_balance / total_income * 100) if total_income > 0 else 0
            
            # 3. Process Trajectory (Cumulative)
            traj_raw = res.get("trajectory", [])
            trajectory = []
            running_bal = 0
            for item in traj_raw:
                running_bal += item.get("amount", 0)
                # Convert "2024-01" to "Jan 24"
                dt_obj = datetime.strptime(item.get("_id"), "%Y-%m")
                name = dt_obj.strftime("%b %y")
                trajectory.append({"name": name, "value": running_bal})
                
            # 4. Process Category Trends (MoM Matrix)
            cat_trends_raw = res.get("catTrends", [])
            cat_mom = {}
            all_months = set()
            all_cats = set()
            for item in cat_trends_raw:
                # Convert "2024-01" to "Jan 2024"
                dt_obj = datetime.strptime(item["_id"]["month"], "%Y-%m")
                m = dt_obj.strftime("%b %Y")
                cat = item["_id"]["category"] or "Other"
                all_months.add(m)
                all_cats.add(cat)
                if m not in cat_mom: cat_mom[m] = {}
                cat_mom[m][cat] = item.get("total", 0)
                
            # Sort months correctly
            sorted_months = sorted(list(all_months), key=lambda x: datetime.strptime(x, "%b %Y"))
            
            # 5. Process Behavior (Map 1=Sun, 2=Mon... to names)
            behavior_raw = res.get("behavior", [])
            day_map_names = {
                1: "Sunday", 2: "Monday", 3: "Tuesday", 4: "Wednesday", 
                5: "Thursday", 6: "Friday", 7: "Saturday"
            }
            behavior_data_map = {item.get("_id"): item.get("total", 0) for item in behavior_raw}
            
            day_order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
            day_to_num = {"Sunday": 1, "Monday": 2, "Tuesday": 3, "Wednesday": 4, "Thursday": 5, "Friday": 6, "Saturday": 7}
            
            behavior = [{"name": d, "amount": behavior_data_map.get(day_to_num[d], 0)} for d in day_order]
            
            # 6. Process Monthly Performance
            monthly_perf_raw = res.get("monthlyPerformance", [])
            monthly_perf = []
            for item in monthly_perf_raw:
                dt_obj = datetime.strptime(item.get("_id"), "%Y-%m")
                monthly_perf.append({
                    "month": dt_obj.strftime("%b %y"),
                    "income": item.get("income", 0),
                    "expense": item.get("expense", 0)
                })

            # 7. Process Category Distribution (Global)
            cat_dist_raw = res.get("categoryDistribution", [])
            category_distribution = [{"name": item.get("_id") or "Other", "value": item.get("total", 0)} for item in cat_dist_raw]

            # 8. Financial Health Score (0-100)
            # Factors: Savings Rate (50%), Positive Net (20%), Expense Stability (30%)
            sr_score = min(savings_rate * 1.25, 50) if savings_rate > 0 else 0
            balance_bonus = 20 if net_balance > 0 else 0
            
            # Stability: Are expenses concentrated in one cat? (Lower concentration = more stable)
            if category_distribution:
                max_cat_pct = (max(c["value"] for c in category_distribution) / total_expenses * 100) if total_expenses > 0 else 100
                stability_score = max(0, 30 - (max_cat_pct / 3))
            else:
                stability_score = 30
                
            health_score = round(sr_score + balance_bonus + stability_score)

            # 9. Emergency Runway (Months)
            avg_monthly_burn = total_expenses / max(len(monthly_perf), 1)
            runway = round(net_balance / avg_monthly_burn, 1) if avg_monthly_burn > 0 else 99

            # 10. Savings Velocity (MoM % change in savings rate)
            savings_velocity = 0
            if len(monthly_perf) >= 2:
                curr_sr = (monthly_perf[-1]["income"] - monthly_perf[-1]["expense"]) / monthly_perf[-1]["income"] * 100 if monthly_perf[-1]["income"] > 0 else 0
                prev_sr = (monthly_perf[-2]["income"] - monthly_perf[-2]["expense"]) / monthly_perf[-2]["income"] * 100 if monthly_perf[-2]["income"] > 0 else 0
                savings_velocity = round(curr_sr - prev_sr, 1)

            # 11. Category Momentum (Identifying Spikes)
            # Compare current month vs average of previous months in cat_mom
            momentum_alerts = []
            if sorted_months:
                current_m = sorted_months[-1]
                prev_months = sorted_months[:-1]
                if prev_months:
                    for cat in all_cats:
                        curr_val = cat_mom.get(current_m, {}).get(cat, 0)
                        avg_val = sum(cat_mom.get(pm, {}).get(cat, 0) for pm in prev_months) / len(prev_months)
                        if curr_val > avg_val * 1.3 and curr_val > 1000: # 30% spike and > 1k
                            momentum_alerts.append({
                                "category": cat,
                                "increase": round(((curr_val - avg_val) / avg_val * 100)) if avg_val > 0 else 100,
                                "current": curr_val
                            })

            # 10. Predictive Intelligence (3-Month Forecast)
            # Calculate average monthly net savings from the last 6 months
            recent_perf = monthly_perf[-6:]
            if recent_perf:
                avg_monthly_savings = sum((m.get("income", 0) - m.get("expense", 0)) for m in recent_perf) / len(recent_perf)
            else:
                avg_monthly_savings = net_balance / max(len(monthly_perf), 1)

            last_wealth = trajectory[-1]["value"] if trajectory else 0
            forecast = []
            for i in range(1, 4):
                forecast.append({
                    "month": f"Forecast {i}",
                    "value": round(last_wealth + (avg_monthly_savings * i)),
                    "isForecast": True
                })

            # 9. Top Expense Drivers
            # Use the collection directly for a quick top-expense fetch
            top_expenses_cursor = collection.find(
                {
                    "$and": [
                        {
                            "$or": [
                                {"user_id.$id": uid},
                                {"user_id": uid}
                            ]
                        },
                        {"amount": {"$lt": 0}},
                        {"date": {"$gte": year_start}}
                    ]
                }
            ).sort("amount", 1).limit(5)
            
            top_expenses = []
            async for te in top_expenses_cursor:
                top_expenses.append({
                    "description": te.get("description", "Unknown"),
                    "amount": abs(te.get("amount", 0)),
                    "date": te.get("date").strftime("%d %b"),
                    "category": te.get("category", "Other")
                })

            return {
                "summary": {
                    "totalIncome": total_income,
                    "totalExpenses": total_expenses,
                    "netBalance": net_balance,
                    "savingsRate": round(savings_rate, 1),
                    "healthScore": health_score,
                    "runway": runway,
                    "savingsVelocity": savings_velocity
                },
                "wealthTrajectory": trajectory[-12:],
                "forecast": forecast,
                "topExpenses": top_expenses,
                "momentumAlerts": momentum_alerts,
                "categoryDistribution": category_distribution,
                "categoryTrends": {
                    "months": sorted_months,
                    "categories": sorted(list(all_cats)),
                    "trends": cat_mom
                },
                "behavior": behavior,
                "monthlyPerformance": monthly_perf
            }
        except Exception as e:
            print(f"ERROR in get_full_analysis_report: {e}")
            return empty_res

