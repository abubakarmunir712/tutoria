from functools import lru_cache

from .base import LlmProvider


@lru_cache
def get_llm_provider() -> LlmProvider:
    from .openai_provider import OpenAIProvider

    return OpenAIProvider()
