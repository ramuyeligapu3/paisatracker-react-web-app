import re
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional

def check_greeting(prompt: str) -> Optional[Dict[str, Any]]:
    """Detects if the input is a greeting or general assistance prompt."""
    clean = prompt.lower().strip().rstrip('?!.')
    greetings = {"hi", "hello", "hey", "hola", "help", "who are you", "what can you do", "get started", "assistant"}
    if clean in greetings:
        return {
            "amount": 0.0,
            "type": "expense",
            "description": "Greeting",
            "category": "Other",
            "account": "Checking Account",
            "date": datetime.now().strftime("%Y-%m-%d"),
            "is_greeting": True,
            "greeting_response": (
                "Hello! I am your AI Finance Assistant. 🌟 You can say things like:\n\n"
                "• **\"Spent 150 on coffee today\"**\n"
                "• **\"Received salary of 45000\"**\n"
                "• **\"Paid 1200 electricity bill yesterday\"**\n\n"
                "How can I help you track your money today?"
            )
        }
    return None

def parse_fallback(
    prompt: str,
    categories: List[str],
    accounts: List[str],
    financial_context: Optional[Dict[str, Any]] = None,
    fallback_warning: Optional[str] = None
) -> Dict[str, Any]:
    """
    Production-grade rule-based extraction engine using regex and priority dictionary mapping,
    with smart local fallback responses for conversational queries if context is provided.
    """
    clean = prompt.lower().strip()
    
    is_chat_query = False
    chat_response = ""
    
    if financial_context:
        # 1. Top expenses query
        if any(w in clean for w in ["top expense", "top expenses", "most spent", "top categories", "top expesss", "top expens", "highest expense", "highest expenses", "expense breakdown"]):
            is_chat_query = True
            top_cats = financial_context.get("this_month_summary", {}).get("top_expense_categories", [])
            if top_cats:
                cat_lines = [f"• **{item['category']}**: {item['total']}" for item in top_cats]
                chat_response = "📊 **Your Top Expense Categories this month:**\n\n" + "\n".join(cat_lines)
            else:
                chat_response = "You don't have any expense transactions logged for this month yet. Start logging to see your top expenses!"
                
        # 2. Spending trends / income / net savings
        elif any(w in clean for w in ["spending trend", "spending trends", "trends", "net savings", "total savings", "how much did i earn", "how much did i spend", "spending summary", "spending summaries", "speanigntrend", "speanigntrends", "spendingtrend", "spendingtrends"]):
            is_chat_query = True
            summary = financial_context.get("this_month_summary", {})
            income = summary.get("total_income", "₹0.00")
            expenses = summary.get("total_expenses", "₹0.00")
            savings = summary.get("net_savings", "₹0.00")
            chat_response = (
                f"📈 **This Month's Spending & Savings Trends:**\n\n"
                f"• **Total Income:** {income}\n"
                f"• **Total Expenses:** {expenses}\n"
                f"• **Net Savings:** {savings}\n\n"
                "Keep tracking to build a stronger saving habit!"
            )
            
        # 3. Budget tips / budgets
        elif any(w in clean for w in ["budget", "budgets", "limit", "limits"]):
            is_chat_query = True
            budgets = financial_context.get("budgets", [])
            if budgets:
                budget_lines = [f"• **{b['category']}**: {b['limit']}" for b in budgets]
                chat_response = "🎯 **Your Active Budgets:**\n\n" + "\n".join(budget_lines)
            else:
                chat_response = "You haven't set any monthly budgets yet. Go to the Budget section to create one and control your spending!"
                
        # 4. Save faster / goals
        elif any(w in clean for w in ["save faster", "goal", "goals", "saving goal", "saving goals"]):
            is_chat_query = True
            goals = financial_context.get("active_savings_goals", [])
            if goals:
                goal_lines = [f"• **{g['name']}**: {g['current']} saved of {g['target']}" for g in goals]
                chat_response = "🏆 **Your Savings Goals Progress:**\n\n" + "\n".join(goal_lines)
            else:
                chat_response = "You don't have any active savings goals. Setting a goal (like an Emergency Fund) is a great way to save faster!"
                
        # 5. General Insights / Tips
        elif any(w in clean for w in ["insight", "insights", "tip", "tips", "financial advice", "advice", "isight", "isights", "insigh", "insighs"]):
            is_chat_query = True
            summary = financial_context.get("this_month_summary", {})
            try:
                expenses_val = float(summary.get("total_expenses", "0").replace("₹", "").replace(",", "").strip())
                income_val = float(summary.get("total_income", "0").replace("₹", "").replace(",", "").strip())
            except Exception:
                expenses_val = 0.0
                income_val = 0.0

            if income_val > 0:
                saving_ratio = ((income_val - expenses_val) / income_val) * 100
                if saving_ratio >= 30:
                    chat_response = f"💡 **Insight:** You're doing great! You've saved **{saving_ratio:.1f}%** of your income this month. Keep it up!"
                elif saving_ratio > 0:
                    chat_response = f"💡 **Insight:** You've saved **{saving_ratio:.1f}%** of your income. Aim to cut non-essential spending to reach the recommended 20-30% saving rate."
                else:
                    chat_response = "💡 **Insight:** Your expenses have exceeded your income this month. Review your top expense categories to identify where you can cut back."
            else:
                chat_response = "💡 **Insight:** Log your income and expense transactions to see custom financial insights here!"

    if is_chat_query:
        if fallback_warning:
            chat_response += f"\n\n{fallback_warning}"
        return {
            "amount": 0.0,
            "type": "expense",
            "description": "Chat Response",
            "category": "Other",
            "account": "Checking Account",
            "date": datetime.now().strftime("%Y-%m-%d"),
            "is_greeting": True,
            "greeting_response": chat_response
        }

    # Execute regex transaction parser
    parsed_res = _parse_fallback_transaction(prompt, categories, accounts)
    
    # If no amount was extracted, assume the user was talking to the bot rather than logging a transaction
    if parsed_res["amount"] == 0.0:
        warning_msg = (
            "I couldn't parse a transaction amount from your message. 🔍\n\n"
            "• To log a transaction, please include a value (e.g. *\"Spent ₹150 on coffee\"*)\n"
            "• Or ask me about your *top expenses*, *spending trends*, *budgets*, or *savings goals*!"
        )
        if fallback_warning:
            warning_msg += f"\n\n{fallback_warning}"
            
        return {
            "amount": 0.0,
            "type": "expense",
            "description": "Chat Response",
            "category": "Other",
            "account": "Checking Account",
            "date": datetime.now().strftime("%Y-%m-%d"),
            "is_greeting": True,
            "greeting_response": warning_msg
        }
    return parsed_res

def _parse_fallback_transaction(prompt: str, categories: List[str], accounts: List[str]) -> Dict[str, Any]:
    """
    Core fallback extraction engine using regex and priority dictionary mapping.
    """
    clean_prompt = prompt.lower()
    
    # 1. Amount Extraction (matches e.g., ₹500, Rs. 150, 450.50, 2,000, 10k/10kb)
    amount = 0.0
    # Match explicit currency patterns
    currency_match = re.search(r'(?:rs\.?|inr|₹|rupees?)\s*([\d,]+(?:\.\d+)?)', clean_prompt)
    if not currency_match:
        currency_match = re.search(r'([\d,]+(?:\.\d+)?)\s*(?:rs\.?|inr|₹|rupees?)', clean_prompt)
    
    if currency_match:
        raw_amt = currency_match.group(1).replace(",", "")
        try:
            amount = float(raw_amt)
        except ValueError:
            pass
    else:
        # Search for loose decimal/integer numbers
        numbers = re.findall(r'\b\d+(?:,\d+)*(?:\.\d+)?\b', clean_prompt)
        for num in numbers:
            # Bypass values resembling years or dates (e.g., 2024, 2026, 04/07)
            if '-' not in num and '/' not in num and len(num.replace(",", "")) < 6:
                try:
                    amount = float(num.replace(",", ""))
                    break
                except ValueError:
                    continue

    # Handle 'k' notation (e.g. 5k -> 5000)
    k_match = re.search(r'\b(\d+(?:\.\d+)?)\s*k\b', clean_prompt)
    if k_match and amount == 0.0:
        try:
            amount = float(k_match.group(1)) * 1000
        except ValueError:
            pass

    # 2. Transaction Type detection
    tx_type = "expense"
    income_keywords = ["salary", "received", "earned", "income", "credit", "refund", "gifted", "bonus", "cashback"]
    if any(keyword in clean_prompt for keyword in income_keywords):
        tx_type = "income"

    # 3. Account detection
    account = "Checking Account"
    account_matched = False
    for acc in accounts:
        if acc.lower() in clean_prompt:
            account = acc
            account_matched = True
            break
    
    if not account_matched:
        if "credit" in clean_prompt or "card" in clean_prompt:
            cc_accs = [a for a in accounts if "credit" in a.lower() or "card" in a.lower()]
            account = cc_accs[0] if cc_accs else "Credit Card"
        elif "save" in clean_prompt or "saving" in clean_prompt:
            sav_accs = [a for a in accounts if "saving" in a.lower()]
            account = sav_accs[0] if sav_accs else "Savings Account"
        elif "cash" in clean_prompt:
            cash_accs = [a for a in accounts if "cash" in a.lower()]
            account = cash_accs[0] if cash_accs else "Cash"

    # 4. Category and clean Description logic
    category = "Other"
    description = "AI Transaction"

    keyword_map = {
        "Food & Dining": ["food", "lunch", "dinner", "breakfast", "starbucks", "coffee", "restaurant", "cafe", "mcdonald", "swiggy", "zomato", "eat", "burger", "pizza"],
        "Groceries": ["grocer", "milk", "vegetable", "fruit", "supermarket", "mart", "provisions"],
        "Housing/Rent": ["rent", "maintenance", "landlord", "flat", "apartment", "house"],
        "Transportation": ["cab", "taxi", "uber", "ola", "train", "flight", "bus", "metro", "auto", "travel", "fare"],
        "Fuel": ["petrol", "diesel", "fuel", "gas", "refuel"],
        "Bills & Utilities": ["electricity", "water", "wifi", "internet", "bill", "recharge", "subscription", "netflix", "mobile", "phone"],
        "Shopping": ["clothes", "shoes", "amazon", "flipkart", "myntra", "mall", "shopping", "store"],
        "Healthcare": ["hospital", "doctor", "medicine", "pharmacy", "clinic", "health", "dentist"],
        "Education": ["fee", "school", "college", "book", "course", "tuition"],
        "Savings": ["saved", "savings", "invest", "mutual fund", "stock", "fd"],
        "Income": ["salary", "stipend", "paycheck", "interest", "dividend", "bonus"]
    }

    # Match category dynamically based on available categories
    category_found = False
    for cat in categories:
        kws = keyword_map.get(cat, [cat.lower()])
        if any(kw in clean_prompt for kw in kws):
            category = cat
            category_found = True
            description = cat.split(" & ")[0].split("/")[0]
            break

    # If not matched directly, check default keyword maps
    if not category_found:
        for cat_name, kws in keyword_map.items():
            if any(kw in clean_prompt for kw in kws):
                matched_user_cat = next((c for c in categories if c.lower() == cat_name.lower()), None)
                if matched_user_cat:
                    category = matched_user_cat
                    description = matched_user_cat.split(" & ")[0].split("/")[0]
                    break

    # Precise description extractor
    desc_patterns = [
        r'(?:spent|paid|gave)\s+(?:rs\.?|inr|₹)?\s*\d*(?:\.\d+)?\s*(?:on|for|to)\s+([a-zA-Z0-9\s\'\-]+?)(?:\s+(?:today|yesterday|tomorrow|using|from|via|at|$))',
        r'(?:received|got)\s+(?:rs\.?|inr|₹)?\s*\d*(?:\.\d+)?\s*(?:for|from|as)\s+([a-zA-Z0-9\s\'\-]+?)(?:\s+(?:today|yesterday|tomorrow|using|from|via|at|$))',
        r'(?:on|for|at)\s+([a-zA-Z0-9\s\'\-]+?)(?:\s+(?:today|yesterday|tomorrow|from|using|rs|inr|₹|$))'
    ]
    
    for pattern in desc_patterns:
        desc_match = re.search(pattern, clean_prompt)
        if desc_match:
            extracted = desc_match.group(1).strip()
            extracted = re.sub(r'\b(my|the|some)\b', '', extracted).strip()
            if extracted and len(extracted) > 1:
                description = extracted.title()
                break

    # 5. Date processing
    tx_date = datetime.now()
    if "yesterday" in clean_prompt:
        tx_date = datetime.now() - timedelta(days=1)
    elif "tomorrow" in clean_prompt:
        tx_date = datetime.now() + timedelta(days=1)
    
    date_pattern = re.search(r'\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b', clean_prompt)
    if date_pattern:
        try:
            val1, val2, val3 = int(date_pattern.group(1)), int(date_pattern.group(2)), int(date_pattern.group(3))
            if val1 > 12:
                tx_date = datetime(val3, val2, val1)
            else:
                tx_date = datetime(val3, val1, val2)
        except Exception:
            pass

    return {
        "amount": amount,
        "type": tx_type,
        "description": description,
        "category": category,
        "account": account,
        "date": tx_date.strftime("%Y-%m-%d"),
        "is_greeting": False
    }
