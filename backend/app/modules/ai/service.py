import httpx
import logging
from datetime import datetime
from typing import Dict, Any, List, Optional
from backend.app.core.config import settings
from .fallback import check_greeting, parse_fallback

logger = logging.getLogger("uvicorn.error")

DEFAULT_CATEGORIES = [
    "Food & Dining", "Groceries", "Housing/Rent", "Transportation", 
    "Fuel", "Income", "Entertainment", "Bills & Utilities", 
    "Shopping", "Healthcare", "Education", "Savings", "Other"
]

DEFAULT_ACCOUNTS = ["Checking Account", "Savings Account", "Credit Card", "Cash", "Other"]

class AIService:
    # Class-level HTTPX Async Client singleton to reuse connections and avoid socket exhaustion
    _client: Optional[httpx.AsyncClient] = None

    @classmethod
    def get_client(cls) -> httpx.AsyncClient:
        if cls._client is None:
            # Configure a production-ready client pool
            limits = httpx.Limits(max_keepalive_connections=5, max_connections=20)
            cls._client = httpx.AsyncClient(limits=limits, timeout=10.0)
        return cls._client

    async def parse_transaction(
        self, 
        prompt: str, 
        user_categories: Optional[List[str]] = None, 
        user_accounts: Optional[List[str]] = None,
        financial_context: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Parses a natural language transaction prompt into structured details.
        Leverages Gemini Flash API with schema compliance if a key is present,
        otherwise falls back to a highly optimized rule-based keyword/regex parser.
        """
        categories = user_categories or DEFAULT_CATEGORIES
        accounts = user_accounts or DEFAULT_ACCOUNTS

        # 1. Handle conversational greetings and help requests locally if Gemini is not available
        if not settings.GEMINI_API_KEY:
            greeting_data = check_greeting(prompt)
            if greeting_data:
                return greeting_data

        # 2. Primary Parse: Gemini API
        logger.info(f"[AI Service] settings.GEMINI_API_KEY value is set: {bool(settings.GEMINI_API_KEY)}")
        fallback_warning = None
        if settings.GEMINI_API_KEY:
            try:
                today_str = datetime.now().strftime("%Y-%m-%d")
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
                logger.info(f"[AI Service] Using model: {settings.GEMINI_MODEL}")
                logger.info(f"[AI Service] Calling Gemini API URL: {url.split('?key=')[0]}?key=***")
                
                system_instruction = (
                    f"You are a personal finance assistant. Today's date is {today_str}.\n"
                    f"Available Categories: {', '.join(categories)}\n"
                    f"Available Accounts: {', '.join(accounts)}\n"
                    "Determine if the user wants to log a transaction or is having a general conversational/financial chat:\n"
                    "1. If they want to log a transaction, set is_chat=false, analyze the details and populate the transaction fields.\n"
                    "2. If they are asking about spending habits, trends, budgets, savings goals, previous months' data/history, or general financial questions, set is_chat=true. "
                    "Use the provided 'User Financial Context' (including current month summary and historical monthly summaries) to generate a highly detailed, structured, and comprehensive response. "
                    "You can answer questions about previous months, trends, or compare spending across different months using the 'historical_monthly_summaries' data in the context. "
                    "Include sections for Monthly Summary (Total Income, Total Expenses, Net Savings), Top spending categories (sorted by amount), Active budgets, and Savings goals progress if present and relevant. "
                    "Use markdown lists, bold headers, and clean line breaks to present a premium and readable breakdown. "
                    "If they just say hello or ask general assistance, greet them and list examples of how they can track transactions or ask about their finances.\n"
                    "3. Always format all monetary values in chat response using the Indian Rupee symbol (₹); do not use dollars ($)."
                )
                
                user_text = f"User prompt: '{prompt}'"
                if financial_context:
                    user_text += f"\n\nUser Financial Context:\n{financial_context}"
                
                payload = {
                    "contents": [{
                        "parts": [{"text": user_text}]
                    }],
                    "systemInstruction": {
                        "parts": [{"text": system_instruction}]
                    },
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "maxOutputTokens": 2000,
                        "responseSchema": {
                            "type": "OBJECT",
                            "properties": {
                                "is_chat": {"type": "BOOLEAN"},
                                "chat_response": {"type": "STRING", "description": "Conversational reply or advice. Leave empty if is_chat is false."},
                                "amount": {"type": "NUMBER"},
                                "type": {"type": "STRING", "enum": ["expense", "income"]},
                                "description": {"type": "STRING"},
                                "category": {"type": "STRING"},
                                "account": {"type": "STRING"},
                                "date": {"type": "STRING"}
                            },
                            "required": ["is_chat", "chat_response", "amount", "type", "description", "category", "account", "date"]
                        }
                    }
                }
                
                client = self.get_client()
                res = await client.post(url, json=payload)
                logger.info(f"[AI Service] Gemini API returned status code: {res.status_code}")
                if res.status_code == 200:
                    data = res.json()
                    text_response = data["candidates"][0]["content"]["parts"][0]["text"]
                    logger.info(f"[AI Service] Gemini API raw response: {text_response}")
                    import json
                    parsed = json.loads(text_response.strip())
                    
                    if parsed.get("is_chat"):
                        return {
                            "amount": 0.0,
                            "type": "expense",
                            "description": "Chat Response",
                            "category": "Other",
                            "account": "Checking Account",
                            "date": today_str,
                            "is_greeting": True,
                            "greeting_response": parsed.get("chat_response", ""),
                            "is_gemini": True
                        }

                    # Normalize response to match constraints
                    parsed["amount"] = abs(float(parsed.get("amount", 0.0)))
                    parsed["type"] = parsed.get("type", "expense")
                    parsed["category"] = parsed.get("category") if parsed.get("category") in categories else "Other"
                    parsed["account"] = parsed.get("account") if parsed.get("account") in accounts else "Checking Account"
                    parsed["is_greeting"] = False
                    return parsed
                else:
                    logger.warning(f"Gemini API returned status code {res.status_code}: {res.text}")
                    if res.status_code == 429:
                        import re
                        try:
                            err_data = res.json()
                            err_msg = err_data.get("error", {}).get("message", "")
                            match = re.search(r'Please retry in ([\d\.]+)s', err_msg)
                            if match:
                                delay = float(match.group(1))
                                fallback_warning = f"⚡ **Paisa AI is processing a high volume of queries. Operating in local Smart Mode. Full cloud analysis will restore in {int(delay)} seconds.**"
                            else:
                                fallback_warning = "⚡ **Paisa AI is processing a high volume of queries. Operating in local Smart Mode. Full cloud analysis will restore in a few seconds.**"
                        except Exception:
                            fallback_warning = "⚡ **Paisa AI is operating in secure local Smart Mode due to heavy cloud load.**"
                    else:
                        fallback_warning = "⚡ **Paisa AI is operating in secure local ledger mode.**"
            except Exception as e:
                logger.exception(f"Gemini AI parsing failed. Falling back to rule-based parser. Error: {e}")
                fallback_warning = "⚡ **Network latency detected. Switched to secure local ledger mode.**"

        # 3. Fallback Parse: Regex & Keyword Engine
        logger.info("[AI Service] Triggering fallback parser")
        return parse_fallback(prompt, categories, accounts, financial_context, fallback_warning)

    async def generate_ai_insights(self, context: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        Generates deep financial insights and recommendations using Gemini.
        Returns a dictionary matching the schema or None if it fails.
        """
        logger.info(f"[AI Service] settings.GEMINI_API_KEY value is set: {bool(settings.GEMINI_API_KEY)}")
        if not settings.GEMINI_API_KEY:
            return None

        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
            logger.info(f"[AI Service] Calling Gemini API for Insights using model: {settings.GEMINI_MODEL}")
            
            system_instruction = (
                "You are a personal finance expert and financial planner AI. "
                "Analyze the user's monthly financial data (income, expenses, budgets, savings goals, category distribution, and recurring bills) "
                "and generate personalized, high-value smart recommendations, deeper insights, and a concrete action plan.\n\n"
                "CRITICAL Rules:\n"
                "1. All output must be valid, fully-formed JSON. Do not truncate the JSON structure.\n"
                "2. Do not use unescaped double quotes inside string values; use single quotes for internal quoting (e.g. use 'Netflix' instead of \"Netflix\").\n"
                "3. Ensure the JSON is completely valid and properly closed.\n"
                "4. Always format all monetary amounts and currency values using the Indian Rupee symbol (₹) (e.g. ₹500). Never use the dollar symbol ($).\n"
                "5. Only recommend actions for savings goals that are explicitly listed in the user's active goals (inside 'goals' in the context). Do not create, hallucinate, or recommend placeholder goals (such as 'Buy a Car' or 'New Car') if they are not in the list. If 'goals' is empty, suggest the user create their first goal."
            )
            
            payload = {
                "contents": [{
                    "parts": [{"text": f"User Financial Context: {context}"}]
                }],
                "systemInstruction": {
                    "parts": [{"text": system_instruction}]
                },
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "maxOutputTokens": 8192,
                    "responseSchema": {
                        "type": "OBJECT",
                        "properties": {
                            "deeperInsights": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "type": {"type": "STRING", "enum": ["success", "warning", "danger", "info"]},
                                        "title": {"type": "STRING"},
                                        "text": {"type": "STRING"}
                                    },
                                    "required": ["type", "title", "text"]
                                }
                            },
                            "actionPlan": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "text": {"type": "STRING"},
                                        "dotColor": {"type": "STRING"}
                                    },
                                    "required": ["text", "dotColor"]
                                }
                            },
                            "smartRecommendations": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "type": {"type": "STRING", "enum": ["warning", "success", "info", "opportunity"]},
                                        "title": {"type": "STRING"},
                                        "message": {"type": "STRING"},
                                        "buttonText": {"type": "STRING"},
                                        "buttonType": {"type": "STRING", "enum": ["outline", "solid"]},
                                        "icon": {"type": "STRING", "enum": ["alert-triangle", "check-circle", "target", "trending-up", "alert-circle", "calendar"]}
                                    },
                                    "required": ["type", "title", "message", "buttonText", "buttonType", "icon"]
                                }
                            }
                        },
                        "required": ["deeperInsights", "actionPlan", "smartRecommendations"]
                    }
                }
            }
            
            client = self.get_client()
            res = await client.post(url, json=payload, timeout=30.0)
            logger.info(f"[AI Service] Gemini Insights API returned status: {res.status_code}")
            if res.status_code == 200:
                data = res.json()
                logger.info(f"[AI Service] Gemini Insights Full Response Data: {data}")
                
                # Retrieve candidate text
                try:
                    text_response = data["candidates"][0]["content"]["parts"][0]["text"]
                except (KeyError, IndexError) as e:
                    logger.error(f"[AI Service] Candidates structure missing text part. response: {data}")
                    return None
                
                # Sanitize response text
                cleaned = text_response.strip()
                if cleaned.startswith("```json"):
                    cleaned = cleaned[7:]
                elif cleaned.startswith("```"):
                    cleaned = cleaned[3:]
                if cleaned.endswith("```"):
                    cleaned = cleaned[:-3]
                cleaned = cleaned.strip()
                
                import json
                parsed = json.loads(cleaned)
                return parsed
            else:
                logger.warning(f"[AI Service] Gemini Insights API returned status code {res.status_code}: {res.text}")
                return None
        except Exception as e:
            logger.exception(f"[AI Service] Gemini AI insights failed. Error: {e}")
            return None
