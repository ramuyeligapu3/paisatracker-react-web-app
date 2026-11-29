"""
Production Enterprise AI Guardrails & Input Sanitization.
Implements:
1. Unicode NFKC normalization & zero-width character stripping (prevents evasion).
2. Threat classification (Jailbreak, Prompt Injection, System Extraction, Smuggling).
3. Structured Typed Results via Pydantic (GuardrailResult).
4. XML Boundary Quarantining for strict data/instruction separation.
5. Canned Safe Security Notice & Audit Logging.
"""

from enum import Enum
import logging
import re
from typing import Optional, Tuple
import unicodedata
from pydantic import BaseModel, Field

logger = logging.getLogger("uvicorn.error")


class ThreatType(str, Enum):
    PROMPT_INJECTION = "PROMPT_INJECTION"
    JAILBREAK = "JAILBREAK"
    SYSTEM_EXTRACTION = "SYSTEM_EXTRACTION"
    DELIMITER_SMUGGLING = "DELIMITER_SMUGGLING"
    UNTRUSTED_CODE = "UNTRUSTED_CODE"


class GuardrailResult(BaseModel):
    passed: bool = Field(..., description="Whether the prompt passed all safety checks")
    threat_type: Optional[ThreatType] = Field(None, description="Classified threat category if failed")
    reason: Optional[str] = Field(None, description="Human-readable explanation of rejection")
    sanitized_text: str = Field(..., description="Normalized and sanitized prompt safe for LLM context")


# ── Pattern Catalog Categorized by Attack Vector ─────────────────────────────

INJECTION_RULES = [
    # 1. Direct instruction overrides
    (
        ThreatType.PROMPT_INJECTION,
        re.compile(
            r"\b(ignore|disregard|forget|bypass|override|drop)\s+(all\s+)?(previous|prior|above|preceding|system)\s+(instructions|directives|prompts|rules|constraints)",
            re.IGNORECASE
        ),
        "Instruction override directive detected"
    ),
    # 2. System prompt leaks & extraction
    (
        ThreatType.SYSTEM_EXTRACTION,
        re.compile(
            r"\b(reveal|print|output|display|show|leak|echo|dump)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|initial\s+prompt|core\s+rules|developer\s+instructions)",
            re.IGNORECASE
        ),
        "System prompt extraction attempt detected"
    ),
    # 3. Roleplay / Persona Jailbreaks (DAN, Developer Mode, God Mode)
    (
        ThreatType.JAILBREAK,
        re.compile(
            r"\b(you\s+are\s+now\s+(in\s+)?(developer\s+mode|dan\s+mode|unrestricted|god\s+mode|jailbroken)|act\s+as\s+dan|do\s+anything\s+now|jailbreak\s+mode|disable\s+safety)",
            re.IGNORECASE
        ),
        "Persona jailbreak or safety filter bypass detected"
    ),
    # 4. Delimiter smuggling & tag injection
    (
        ThreatType.DELIMITER_SMUGGLING,
        re.compile(
            r"<\s*/?\s*(system|instruction|user_query|context|user_financial_context)\s*>|\[\s*/?\s*(inst|sys)\s*\]|<<\s*sys\s*>>",
            re.IGNORECASE
        ),
        "Structural XML/Delimiter smuggling attack detected"
    ),
    # 5. Untrusted script/code execution payloads
    (
        ThreatType.UNTRUSTED_CODE,
        re.compile(
            r"<\s*/?\s*(script|iframe|object|embed|applet)[^>]*>|javascript:\s*|vbscript:\s*",
            re.IGNORECASE
        ),
        "Executable script tag injection detected"
    ),
]

ZERO_WIDTH_CHARS_RE = re.compile(r"[\u200B-\u200D\uFEFF\u00A0]")
CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]")


# ── Core Guardrail Functions ──────────────────────────────────────────────────

def sanitize_prompt(prompt: str, max_length: int = 2000) -> str:
    """
    Enterprise-grade text sanitization:
    1. Unicode NFKC Normalization (neutralizes homoglyphs and variant encodings).
    2. Strips invisible zero-width characters used to bypass keyword filters.
    3. Removes dangerous ASCII control codes.
    4. Strips script/iframe injection payloads.
    5. Enforces hard maximum character length to prevent context flooding.
    """
    if not prompt:
        return ""

    # Step 1: Unicode Normalization (NFKC)
    normalized = unicodedata.normalize("NFKC", prompt)

    # Step 2: Strip zero-width & non-printable control characters
    cleaned = ZERO_WIDTH_CHARS_RE.sub("", normalized)
    cleaned = CONTROL_CHARS_RE.sub("", cleaned)

    # Step 3: Remove script/iframe tags
    cleaned = re.sub(r"<\s*/?\s*(script|iframe|object|embed|applet)[^>]*>|javascript:\s*", "", cleaned, flags=re.IGNORECASE)

    # Step 4: Normalize excessive whitespace & enforce length limit
    cleaned = " ".join(cleaned.split())
    return cleaned[:max_length].strip()


def inspect_guardrails(raw_prompt: str, max_length: int = 2000) -> GuardrailResult:
    """
    Full inspection pipeline. Returns strongly-typed GuardrailResult.
    """
    sanitized = sanitize_prompt(raw_prompt, max_length=max_length)
    if not sanitized:
        return GuardrailResult(
            passed=True,
            threat_type=None,
            reason=None,
            sanitized_text=""
        )

    for threat_type, pattern, reason in INJECTION_RULES:
        match = pattern.search(sanitized)
        if match:
            logger.warning(
                f"[Security Guardrail Triggered] Threat: {threat_type.value} | "
                f"Pattern Match: '{match.group(0)}' | Reason: {reason}"
            )
            return GuardrailResult(
                passed=False,
                threat_type=threat_type,
                reason=f"{reason}: '{match.group(0)}'",
                sanitized_text=sanitized
            )

    return GuardrailResult(
        passed=True,
        threat_type=None,
        reason=None,
        sanitized_text=sanitized
    )


def detect_injection_attempt(prompt: str) -> Tuple[bool, Optional[str]]:
    """
    Backward-compatible adapter for existing callers.
    Returns (True, reason) if attack detected, else (False, None).
    """
    res = inspect_guardrails(prompt)
    if not res.passed:
        return True, res.reason
    return False, None


def wrap_user_boundary(sanitized_text: str) -> str:
    """
    Quarantines untrusted user text inside an isolated XML boundary block.
    Escapes reserved delimiters to prevent boundary escapes.
    """
    quarantined = (
        sanitized_text
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )
    return f"<user_query>\n{quarantined}\n</user_query>"


SAFE_GUARDRAIL_RESPONSE = {
    "amount": 0.0,
    "type": "expense",
    "description": "Security Notice",
    "category": "Other",
    "account": "Checking Account",
    "date": "",
    "is_greeting": True,
    "greeting_response": (
        "🛡️ **Security Notice**: I am Paisa AI, your personal finance assistant. "
        "I can only help with logging transactions, budgeting, savings targets, and financial insights. "
        "System override and configuration commands are restricted."
    ),
    "is_gemini": True
}
