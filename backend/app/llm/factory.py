from fastapi import HTTPException, status

from app.core.config import settings
from app.db.models import User
from app.llm.base import LLMClient
from app.llm.gemini import DemoFallbackLLMClient, GeminiLLMClient

DEMO_USER_EMAIL = "demo@mento.study"


def get_llm_client(user: User | None = None) -> LLMClient:
    """Return user-scoped Gemini client when personal key exists; demo fallback only for demo/test mode."""
    if settings.llm_provider == "demo":
        return DemoFallbackLLMClient()
    if user is not None:
        if user.email.lower() == DEMO_USER_EMAIL:
            return DemoFallbackLLMClient()
        if user.gemini_api_key and user.gemini_api_key.strip():
            return GeminiLLMClient(api_key=user.gemini_api_key.strip())
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Personal Gemini API key required. Add your key in Profile settings.",
    )


def get_embedding_client(user: User | None = None) -> LLMClient:
    """Use user's Gemini embeddings when available, else local deterministic hash embeddings."""
    if (
        settings.llm_provider != "demo"
        and user is not None
        and user.email.lower() != DEMO_USER_EMAIL
        and user.gemini_api_key
        and user.gemini_api_key.strip()
    ):
        return GeminiLLMClient(api_key=user.gemini_api_key.strip())
    return DemoFallbackLLMClient()
