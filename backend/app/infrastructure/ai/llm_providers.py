import json
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.domain.entities.chat import MessageRole
from app.domain.exceptions import AiProviderError
from app.domain.ports.chat import LlmProvider
from app.infrastructure.config.settings import Settings

_GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"


class GeminiLlmProvider:
    """Google Gemini SSE streaming adapter implementing LlmProvider."""

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-2.5-flash",
        timeout_seconds: float = 120.0,
    ) -> None:
        self._api_key = api_key
        self._model = model if model.startswith("models/") else f"models/{model}"
        self._timeout = timeout_seconds

    async def stream_answer(
        self,
        system_prompt: str,
        conversation_history: list[tuple[MessageRole, str]],
        user_prompt: str,
    ) -> AsyncIterator[str]:
        if not self._api_key:
            raise AiProviderError("GEMINI_API_KEY is not configured.")

        url = f"{_GEMINI_API_BASE}/{self._model}:streamGenerateContent?alt=sse"
        contents: list[dict[str, Any]] = []
        for role, text in conversation_history:
            gemini_role = "user" if role == MessageRole.USER else "model"
            contents.append({"role": gemini_role, "parts": [{"text": text}]})
        contents.append({"role": "user", "parts": [{"text": user_prompt}]})

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.1},
        }

        try:
            async with (
                httpx.AsyncClient(timeout=self._timeout) as client,
                client.stream(
                    "POST",
                    url,
                    headers={"x-goog-api-key": self._api_key},
                    json=payload,
                ) as response,
            ):
                if response.status_code >= 400:
                    raise AiProviderError(
                        f"Gemini chat streaming failed with HTTP {response.status_code}."
                    )

                async for line in response.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    raw_json = line[6:]
                    if not raw_json or raw_json == "[DONE]":
                        continue
                    try:
                        chunk_data: dict[str, Any] = json.loads(raw_json)
                    except json.JSONDecodeError as exc:
                        raise AiProviderError("Malformed JSON frame from Gemini stream.") from exc

                    candidates = chunk_data.get("candidates")
                    if not isinstance(candidates, list) or not candidates:
                        continue
                    content = candidates[0].get("content")
                    parts = content.get("parts") if isinstance(content, dict) else None
                    if not isinstance(parts, list):
                        continue
                    for part in parts:
                        text_piece = part.get("text") if isinstance(part, dict) else None
                        if isinstance(text_piece, str) and text_piece:
                            yield text_piece
        except AiProviderError:
            raise
        except httpx.HTTPError as exc:
            raise AiProviderError("Network failure while streaming from Gemini.") from exc


class OpenAiLlmProvider:
    """OpenAI / OpenAI-compatible SSE streaming adapter implementing LlmProvider."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://api.openai.com/v1",
        model: str = "gpt-4o-mini",
        timeout_seconds: float = 120.0,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.removesuffix("/")
        self._model = model
        self._timeout = timeout_seconds

    async def stream_answer(
        self,
        system_prompt: str,
        conversation_history: list[tuple[MessageRole, str]],
        user_prompt: str,
    ) -> AsyncIterator[str]:
        if not self._api_key:
            raise AiProviderError("OPENAI_API_KEY is not configured.")

        url = f"{self._base_url}/chat/completions"
        messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        for role, text in conversation_history:
            openai_role = "user" if role == MessageRole.USER else "assistant"
            messages.append({"role": openai_role, "content": text})
        messages.append({"role": "user", "content": user_prompt})

        payload = {
            "model": self._model,
            "messages": messages,
            "temperature": 0.1,
            "stream": True,
        }

        try:
            async with (
                httpx.AsyncClient(timeout=self._timeout) as client,
                client.stream(
                    "POST",
                    url,
                    headers={"Authorization": f"Bearer {self._api_key}"},
                    json=payload,
                ) as response,
            ):
                if response.status_code >= 400:
                    raise AiProviderError(
                        f"OpenAI chat streaming failed with HTTP {response.status_code}."
                    )

                async for line in response.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    raw_json = line[6:]
                    if raw_json == "[DONE]":
                        break
                    if not raw_json:
                        continue
                    try:
                        chunk_data: dict[str, Any] = json.loads(raw_json)
                    except json.JSONDecodeError as exc:
                        raise AiProviderError("Malformed JSON frame from OpenAI stream.") from exc

                    choices = chunk_data.get("choices")
                    if not isinstance(choices, list) or not choices:
                        continue
                    delta = choices[0].get("delta")
                    text_piece = delta.get("content") if isinstance(delta, dict) else None
                    if isinstance(text_piece, str) and text_piece:
                        yield text_piece
        except AiProviderError:
            raise
        except httpx.HTTPError as exc:
            raise AiProviderError("Network failure while streaming from OpenAI.") from exc


def create_llm_provider(settings: Settings) -> LlmProvider:
    if settings.ai_provider == "openai":
        return OpenAiLlmProvider(
            api_key=settings.openai_api_key,
            base_url=settings.openai_base_url,
            model=settings.openai_chat_model,
        )
    return GeminiLlmProvider(
        api_key=settings.gemini_api_key,
        model=settings.gemini_chat_model,
    )
