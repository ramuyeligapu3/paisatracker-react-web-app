"""
Production-Grade Enterprise AI Tooling Architecture.
Implements:
1. Code-first Pydantic Argument Schemas (Single source of truth).
2. Automatic Gemini OpenAPI/JSON Schema conversion (no manually typed dicts).
3. Pre-execution Type Validation & Coercion (catches LLM hallucinations before DB writes).
4. Self-healing Error Envelopes for LLM Reflection.
5. Decoupled Tool Registry Pattern (Open/Closed Principle).
6. State-Mutation & Safety Classification (Read-only vs Write).
7. Execution Observability & Latency Tracking.
"""

from abc import ABC, abstractmethod
from datetime import datetime
from enum import Enum
import logging
import time
from typing import Any, Callable, Dict, List, Optional, Type
from beanie import PydanticObjectId
from bson import ObjectId
from pydantic import BaseModel, Field, ValidationError, field_validator

from backend.app.models.models import TransactionModel, BudgetModel, SavingsGoalModel

logger = logging.getLogger("uvicorn.error")


# ── 1. Strictly-Typed Pydantic Schemas (Code-First) ──────────────────────────

class TransactionType(str, Enum):
    EXPENSE = "expense"
    INCOME = "income"


class LogTransactionArgs(BaseModel):
    """Schema for logging a transaction."""
    amount: float = Field(
        ...,
        gt=0,
        description="The transaction amount in INR. Must be a positive number greater than 0."
    )
    type: TransactionType = Field(
        ...,
        description="Type of transaction: 'expense' or 'income'."
    )
    category: str = Field(
        ...,
        min_length=1,
        max_length=50,
        description="Category name (e.g., Food & Dining, Groceries, Shopping, Transportation, Entertainment, Utilities, Healthcare, Salary)."
    )
    account: str = Field(
        default="Checking Account",
        max_length=50,
        description="Account used for transaction (e.g., Checking Account, Savings Account, Cash, Credit Card)."
    )
    description: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Brief natural language note or payee description (e.g., Dinner with friends at BBQ Nation)."
    )
    date: Optional[str] = Field(
        default=None,
        description="Transaction date in YYYY-MM-DD format. Defaults to current date if omitted."
    )

    @field_validator("date")
    @classmethod
    def validate_date(cls, v: Optional[str]) -> Optional[str]:
        if not v:
            return None
        try:
            datetime.strptime(v, "%Y-%m-%d")
            return v
        except ValueError:
            raise ValueError(f"Invalid date format: '{v}'. Expected YYYY-MM-DD.")


class SetBudgetArgs(BaseModel):
    """Schema for setting or updating a monthly spending budget."""
    category: str = Field(
        ...,
        min_length=1,
        max_length=50,
        description="The spending category to set a budget limit for (e.g., Food & Dining, Shopping, Entertainment)."
    )
    amount: float = Field(
        ...,
        gt=0,
        description="Monthly spending limit in INR (must be positive)."
    )
    month: int = Field(
        default_factory=lambda: datetime.now().month,
        ge=1,
        le=12,
        description="Month number (1-12). Defaults to current month."
    )
    year: int = Field(
        default_factory=lambda: datetime.now().year,
        ge=2020,
        le=2100,
        description="Year (e.g., 2026). Defaults to current year."
    )


class CreateSavingsGoalArgs(BaseModel):
    """Schema for creating a new savings goal target."""
    name: str = Field(
        ...,
        min_length=2,
        max_length=100,
        description="Title or purpose of the savings goal (e.g., Emergency Fund, Europe Vacation, New Laptop)."
    )
    target_amount: float = Field(
        ...,
        gt=0,
        description="Total target amount to save in INR."
    )
    target_date: Optional[str] = Field(
        default=None,
        description="Target completion date in YYYY-MM-DD format (optional)."
    )

    @field_validator("target_date")
    @classmethod
    def validate_target_date(cls, v: Optional[str]) -> Optional[str]:
        if not v:
            return None
        try:
            datetime.strptime(v, "%Y-%m-%d")
            return v
        except ValueError:
            raise ValueError(f"Invalid target_date format: '{v}'. Expected YYYY-MM-DD.")


class QueryExpenseHistoryArgs(BaseModel):
    """Schema for querying previous transaction history with filters."""
    category: Optional[str] = Field(
        default=None,
        description="Filter by specific category name (optional)."
    )
    start_date: Optional[str] = Field(
        default=None,
        description="Filter records starting from date YYYY-MM-DD (optional)."
    )
    end_date: Optional[str] = Field(
        default=None,
        description="Filter records ending at date YYYY-MM-DD (optional)."
    )
    limit: int = Field(
        default=10,
        ge=1,
        le=30,
        description="Maximum number of transaction records to return (1-30, default 10)."
    )


# ── 2. Pydantic-to-Gemini OpenAPI Schema Converter ───────────────────────────

def pydantic_to_gemini_schema(model: Type[BaseModel]) -> Dict[str, Any]:
    """
    Dynamically converts a Pydantic V2 Model into Google Gemini's FunctionDeclaration schema.
    Eliminates manual JSON schema drafting and prevents schema drift in production.
    """
    json_schema = model.model_json_schema()
    properties: Dict[str, Any] = {}
    
    type_map = {
        "string": "STRING",
        "number": "NUMBER",
        "integer": "INTEGER",
        "boolean": "BOOLEAN",
        "array": "ARRAY",
        "object": "OBJECT"
    }

    for prop_name, prop_data in json_schema.get("properties", {}).items():
        raw_type = prop_data.get("type", "string")
        g_type = type_map.get(raw_type, "STRING")
        
        gemini_prop: Dict[str, Any] = {
            "type": g_type,
            "description": prop_data.get("description", "")
        }
        
        # Handle Enums
        if "enum" in prop_data:
            gemini_prop["enum"] = prop_data["enum"]
            
        properties[prop_name] = gemini_prop

    return {
        "type": "OBJECT",
        "properties": properties,
        "required": json_schema.get("required", [])
    }


# ── 3. Base Tool Definition (Command Pattern) ────────────────────────────────

class BaseAITool(ABC):
    """
    Abstract Base Class for Enterprise AI Tools.
    Enforces typing, schema declaration, safety tiering, and execution contract.
    """
    name: str
    description: str
    args_schema: Type[BaseModel]
    is_mutation: bool = False
    requires_confirmation: bool = False

    def to_gemini_declaration(self) -> Dict[str, Any]:
        """Generates the OpenAPI FunctionDeclaration structure for Gemini API."""
        return {
            "name": self.name,
            "description": self.description,
            "parameters": pydantic_to_gemini_schema(self.args_schema)
        }

    @abstractmethod
    async def execute(self, user_id: str, args: BaseModel) -> Dict[str, Any]:
        """Execute the tool action against persistence layer."""
        pass


# ── 4. Concrete Tool Implementations ──────────────────────────────────────────

class LogTransactionTool(BaseAITool):
    name = "log_transaction"
    description = "Logs an expense or income transaction in the user's financial ledger."
    args_schema = LogTransactionArgs
    is_mutation = True
    requires_confirmation = False

    async def execute(self, user_id: str, args: LogTransactionArgs) -> Dict[str, Any]:
        tx_date = datetime.strptime(args.date, "%Y-%m-%d") if args.date else datetime.now()
        is_expense = args.type == TransactionType.EXPENSE
        signed_amount = -abs(args.amount) if is_expense else abs(args.amount)

        new_tx = TransactionModel(
            user_id=PydanticObjectId(user_id),
            amount=signed_amount,
            category=args.category,
            account=args.account,
            description=args.description,
            date=tx_date
        )
        await new_tx.insert()
        logger.info(f"[Tool:log_transaction] Created TX {new_tx.id} for user {user_id}")

        return {
            "status": "success",
            "message": f"Successfully recorded {args.type.value} of ₹{args.amount:.2f} for '{args.description}' under '{args.category}'.",
            "transaction_id": str(new_tx.id),
            "amount": args.amount,
            "type": args.type.value,
            "category": args.category,
            "account": args.account,
            "date": tx_date.strftime("%Y-%m-%d")
        }


class SetBudgetTool(BaseAITool):
    name = "set_budget"
    description = "Sets or updates a monthly spending budget limit for a category."
    args_schema = SetBudgetArgs
    is_mutation = True
    requires_confirmation = False

    async def execute(self, user_id: str, args: SetBudgetArgs) -> Dict[str, Any]:
        uid = ObjectId(user_id)
        existing_budget = await BudgetModel.find_one(
            BudgetModel.user_id.id == uid,
            BudgetModel.category == args.category,
            BudgetModel.month == args.month,
            BudgetModel.year == args.year
        )

        if existing_budget:
            existing_budget.amount = args.amount
            await existing_budget.save()
            action = "updated"
        else:
            new_budget = BudgetModel(
                user_id=PydanticObjectId(user_id),
                category=args.category,
                month=args.month,
                year=args.year,
                amount=args.amount,
                alert_threshold=80.0
            )
            await new_budget.insert()
            action = "created"

        logger.info(f"[Tool:set_budget] {action} budget for category '{args.category}' user {user_id}")
        return {
            "status": "success",
            "message": f"Monthly budget for '{args.category}' has been {action} to ₹{args.amount:.2f} for {args.month}/{args.year}.",
            "category": args.category,
            "amount": args.amount,
            "month": args.month,
            "year": args.year,
            "action": action
        }


class CreateSavingsGoalTool(BaseAITool):
    name = "create_savings_goal"
    description = "Creates a new savings goal target for the user."
    args_schema = CreateSavingsGoalArgs
    is_mutation = True
    requires_confirmation = False

    async def execute(self, user_id: str, args: CreateSavingsGoalArgs) -> Dict[str, Any]:
        target_dt = datetime.strptime(args.target_date, "%Y-%m-%d") if args.target_date else None
        
        new_goal = SavingsGoalModel(
            user_id=PydanticObjectId(user_id),
            name=args.name,
            target_amount=args.target_amount,
            current_amount=0.0,
            target_date=target_dt
        )
        await new_goal.insert()
        logger.info(f"[Tool:create_savings_goal] Created goal {new_goal.id} for user {user_id}")

        return {
            "status": "success",
            "message": f"Created new savings goal '{args.name}' with a target of ₹{args.target_amount:.2f}.",
            "goal_id": str(new_goal.id),
            "name": args.name,
            "target_amount": args.target_amount,
            "target_date": args.target_date
        }


class QueryExpenseHistoryTool(BaseAITool):
    name = "query_expense_history"
    description = "Queries historical transactions filtered by category, date range, or amount."
    args_schema = QueryExpenseHistoryArgs
    is_mutation = False
    requires_confirmation = False

    async def execute(self, user_id: str, args: QueryExpenseHistoryArgs) -> Dict[str, Any]:
        uid = ObjectId(user_id)
        query = [TransactionModel.user_id.id == uid]

        if args.category:
            query.append(TransactionModel.category == args.category)

        if args.start_date:
            try:
                s_date = datetime.strptime(args.start_date, "%Y-%m-%d")
                query.append(TransactionModel.date >= s_date)
            except ValueError:
                pass

        if args.end_date:
            try:
                e_date = datetime.strptime(args.end_date, "%Y-%m-%d")
                query.append(TransactionModel.date <= e_date)
            except ValueError:
                pass

        txs = await TransactionModel.find(*query).sort("-date").limit(args.limit).to_list()
        
        tx_data = [
            {
                "description": t.description,
                "amount": f"₹{abs(t.amount):.2f}",
                "type": "expense" if t.amount < 0 else "income",
                "category": t.category,
                "date": t.date.strftime("%Y-%m-%d")
            }
            for t in txs
        ]
        total_spent = sum(abs(t.amount) for t in txs if t.amount < 0)

        return {
            "status": "success",
            "count": len(tx_data),
            "total_expense_queried": f"₹{total_spent:.2f}",
            "transactions": tx_data
        }


# ── 5. Enterprise Tool Registry & Execution Pipeline ─────────────────────────

class ToolRegistry:
    """
    Central Tool Registry managing tool discovery, argument validation,
    execution telemetry, and error recovery for LLM reflection.
    """
    def __init__(self):
        self._tools: Dict[str, BaseAITool] = {}

    def register(self, tool: BaseAITool) -> None:
        """Register an enterprise tool instance."""
        self._tools[tool.name] = tool

    def get_tool(self, name: str) -> Optional[BaseAITool]:
        """Look up tool by name."""
        return self._tools.get(name)

    def get_gemini_declarations(self) -> List[Dict[str, Any]]:
        """Generates all tool declarations dynamically for the Gemini API."""
        return [tool.to_gemini_declaration() for tool in self._tools.values()]

    async def execute(self, user_id: str, tool_name: str, raw_args: Dict[str, Any]) -> Dict[str, Any]:
        """
        Production execution pipeline:
        1. Tool Discovery Check
        2. Strict Pydantic Pre-Validation & Coercion
        3. Telemetry & Execution Timing
        4. Error Handling with LLM Self-Healing Hints
        """
        start_time = time.perf_counter()
        tool = self.get_tool(tool_name)

        if not tool:
            logger.warning(f"[ToolRegistry] Unrecognized tool invoked by LLM: '{tool_name}'")
            return {
                "status": "error",
                "error_type": "TOOL_NOT_FOUND",
                "message": f"Tool '{tool_name}' is not registered in the system.",
                "recovery_hint": f"Available tools are: {list(self._tools.keys())}"
            }

        # Step 1: Pre-Execution Validation (Pydantic)
        try:
            validated_args = tool.args_schema.model_validate(raw_args)
        except ValidationError as val_err:
            logger.warning(f"[ToolRegistry] Validation failed for tool '{tool_name}'. Raw args: {raw_args}. Errors: {val_err.errors()}")
            # Return structured error so LLM can self-correct (Reflection Loop)
            formatted_errors = [
                f"{'.'.join(str(loc) for loc in err['loc'])}: {err['msg']}"
                for err in val_err.errors()
            ]
            return {
                "status": "error",
                "error_type": "VALIDATION_ERROR",
                "message": "Invalid arguments provided by AI.",
                "details": formatted_errors,
                "recovery_hint": "Please review the parameter schema and provide valid types/formats."
            }

        # Step 2: Safe Tool Execution
        try:
            result = await tool.execute(user_id, validated_args)
            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            result["latency_ms"] = elapsed_ms
            result["is_mutation"] = tool.is_mutation
            return result
        except Exception as exec_err:
            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            logger.exception(f"[ToolRegistry] Execution error in tool '{tool_name}': {exec_err}")
            return {
                "status": "error",
                "error_type": "EXECUTION_ERROR",
                "message": f"Failed to execute action '{tool_name}': {str(exec_err)}",
                "latency_ms": elapsed_ms
            }


# ── 6. Registry Initialization & Backward-Compatible Exports ──────────────────

tool_registry = ToolRegistry()
tool_registry.register(LogTransactionTool())
tool_registry.register(SetBudgetTool())
tool_registry.register(CreateSavingsGoalTool())
tool_registry.register(QueryExpenseHistoryTool())

# Exported declarations (dynamically generated from Pydantic schemas)
GEMINI_TOOLS_DECLARATIONS = tool_registry.get_gemini_declarations()


async def execute_tool(user_id: str, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """
    Public entry point for executing tools against the registry.
    Retains 100% backward-compatibility with existing service callers.
    """
    return await tool_registry.execute(user_id, tool_name, arguments)
