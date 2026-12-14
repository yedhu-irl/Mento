import pytest

from app.llm import factory
from app.llm.gemini import DemoFallbackLLMClient


@pytest.fixture(autouse=True)
def use_deterministic_llm_for_tests(monkeypatch):
    """Keep pytest deterministic and independent of external API quota/keys."""
    monkeypatch.setattr(factory, "get_llm_client", lambda _user=None: DemoFallbackLLMClient())
    monkeypatch.setattr(factory, "get_embedding_client", lambda _user=None: DemoFallbackLLMClient())
    import app.api.routers.study as study_router
    import app.api.routers.materials as materials_router
    import app.api.routers.feynman as feynman_router
    import app.api.routers.curriculum as curriculum_router

    monkeypatch.setattr(study_router, "get_llm_client", lambda _user=None: DemoFallbackLLMClient())
    monkeypatch.setattr(materials_router, "get_embedding_client", lambda _user=None: DemoFallbackLLMClient())
    monkeypatch.setattr(feynman_router, "get_llm_client", lambda _user=None: DemoFallbackLLMClient())
    monkeypatch.setattr(curriculum_router, "get_llm_client", lambda _user=None: DemoFallbackLLMClient())
