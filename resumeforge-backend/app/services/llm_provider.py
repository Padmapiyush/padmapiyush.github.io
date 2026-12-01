from __future__ import annotations

import json
import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

from app.core.config import settings

logger = logging.getLogger(__name__)


class LLMProvider(ABC):
    """Modular LLM provider interface so additional providers can be plugged in."""

    @abstractmethod
    def is_available(self) -> bool:
        ...

    @abstractmethod
    def generate_json(self, system_prompt: str, user_prompt: str) -> Optional[Dict[str, Any]]:
        ...


class OpenAILLMProvider(LLMProvider):
    def __init__(self, api_key: str, model: str = "gpt-4o-mini") -> None:
        self.api_key = api_key
        self.model = model

    def is_available(self) -> bool:
        return bool(self.api_key and "your_" not in self.api_key)

    def generate_json(self, system_prompt: str, user_prompt: str) -> Optional[Dict[str, Any]]:
        if not self.is_available():
            return None
        try:
            from openai import OpenAI

            client = OpenAI(api_key=self.api_key, timeout=25.0)
            resp = client.chat.completions.create(
                model=self.model,
                response_format={"type": "json_object"},
                temperature=0.2,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            )
            content = resp.choices[0].message.content
            if not content:
                return None
            return json.loads(content)
        except Exception as exc:
            logger.warning("OpenAI structured JSON call failed, falling back to deterministic engine: %s", exc)
            return None


def get_llm_provider(provider_override: Optional[str] = None) -> LLMProvider:
    selected = (provider_override or settings.llm_provider or "openai").lower()
    if selected == "openai":
        return OpenAILLMProvider(api_key=settings.openai_api_key, model=settings.openai_model)
    return OpenAILLMProvider(api_key="", model=settings.openai_model)
