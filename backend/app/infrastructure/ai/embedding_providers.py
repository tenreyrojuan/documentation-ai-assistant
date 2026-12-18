import asyncio
import logging
from collections.abc import Awaitable, Callable
from typing import Any

import httpx

from app.domain.exceptions import AiProviderError
from app.domain.ports.documents import EmbeddingProvider
from app.infrastructure.config.settings import Settings

logger = logging.getLogger(__name__)

_GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
_RETRYABLE_STATUS_CODES: frozenset[int] = frozenset({429, 500, 502, 503, 504})
_MAX_PROVIDER_ERROR_CHARS = 240

SleepCallable = Callable[[float], Awaitable[None]]


def _extract_provider_error_summary(response: httpx.Response) -> str | None:
    try:
        body: Any = response.json()
    except ValueError:
        text = response.text.strip()
        return text[:_MAX_PROVIDER_ERROR_CHARS] if text else None

    if not isinstance(body, dict):
        return None
    error_obj = body.get("error")
    if not isinstance(error_obj, dict):
        return None

    status_label = error_obj.get("status") or error_obj.get("type")
    message = error_obj.get("message")
    parts: list[str] = []
    if isinstance(status_label, str) and status_label:
        parts.append(status_label)
    if isinstance(message, str) and message:
        parts.append(message)
    if not parts:
        return None
    return ": ".join(parts)[:_MAX_PROVIDER_ERROR_CHARS]


def _parse_retry_after_seconds(response: httpx.Response) -> float | None:
    raw = response.headers.get("Retry-After")
    if not raw:
        return None
    try:
        parsed = float(raw)
    except ValueError:
        return None
    return parsed if parsed > 0 else None


async def _post_json_with_retry(
    *,
    provider_name: str,
    operation: str,
    url: str,
    headers: dict[str, str],
    json_payload: dict[str, Any],
    timeout_seconds: float,
    max_retries: int,
    retry_base_seconds: float,
    retry_max_seconds: float,
    sleep_fn: SleepCallable = asyncio.sleep,
) -> httpx.Response:
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        for attempt in range(max_retries + 1):
            try:
                response = await client.post(url, headers=headers, json=json_payload)
            except httpx.HTTPError as exc:
                if attempt < max_retries:
                    wait_seconds = min(retry_base_seconds * (2**attempt), retry_max_seconds)
                    logger.warning(
                        "Embedding provider network error; retrying",
                        extra={
                            "provider": provider_name,
                            "operation": operation,
                            "attempt": attempt + 1,
                            "max_retries": max_retries,
                            "wait_seconds": wait_seconds,
                            "error_type": type(exc).__name__,
                        },
                    )
                    await sleep_fn(wait_seconds)
                    continue
                logger.error(
                    "Embedding provider unreachable after retries",
                    extra={
                        "provider": provider_name,
                        "operation": operation,
                        "attempts": attempt + 1,
                        "error_type": type(exc).__name__,
                    },
                )
                raise AiProviderError(
                    f"Failed to reach {provider_name} embedding service."
                ) from exc

            if response.status_code < 400:
                return response

            summary = _extract_provider_error_summary(response)
            if response.status_code in _RETRYABLE_STATUS_CODES and attempt < max_retries:
                retry_after = _parse_retry_after_seconds(response)
                backoff = min(retry_base_seconds * (2**attempt), retry_max_seconds)
                wait_seconds = min(retry_after, retry_max_seconds) if retry_after else backoff
                logger.warning(
                    "Embedding provider transient or rate-limit response; retrying",
                    extra={
                        "provider": provider_name,
                        "operation": operation,
                        "status_code": response.status_code,
                        "attempt": attempt + 1,
                        "max_retries": max_retries,
                        "wait_seconds": wait_seconds,
                        "provider_error": summary or "no error body",
                    },
                )
                await sleep_fn(wait_seconds)
                continue

            logger.error(
                "Embedding provider request failed",
                extra={
                    "provider": provider_name,
                    "operation": operation,
                    "status_code": response.status_code,
                    "attempts": attempt + 1,
                    "provider_error": summary or "no error body",
                },
            )
            detail = f"{provider_name} {operation} failed with HTTP {response.status_code}."
            if summary:
                detail = f"{detail} {summary}"
            raise AiProviderError(detail)

    raise AiProviderError(f"{provider_name} {operation} exhausted retry attempts.")


class GeminiEmbeddingProvider:
    """Google Gemini REST adapter for text embeddings with rate-limit retry."""

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-embedding-001",
        dimensions: int = 768,
        timeout_seconds: float = 60.0,
        max_retries: int = 5,
        retry_base_seconds: float = 2.0,
        retry_max_seconds: float = 60.0,
        sleep_fn: SleepCallable = asyncio.sleep,
    ) -> None:
        self._api_key = api_key
        self._model = model if model.startswith("models/") else f"models/{model}"
        self._dimensions = dimensions
        self._timeout = timeout_seconds
        self._max_retries = max_retries
        self._retry_base_seconds = retry_base_seconds
        self._retry_max_seconds = retry_max_seconds
        self._sleep = sleep_fn

    def _ensure_api_key(self) -> None:
        if not self._api_key:
            raise AiProviderError("GEMINI_API_KEY is not configured.")

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        self._ensure_api_key()

        url = f"{_GEMINI_API_BASE}/{self._model}:batchEmbedContents"
        requests_payload = [
            {
                "model": self._model,
                "content": {"parts": [{"text": text}]},
                "taskType": "RETRIEVAL_DOCUMENT",
                "outputDimensionality": self._dimensions,
            }
            for text in texts
        ]

        response = await _post_json_with_retry(
            provider_name="Gemini",
            operation="embedding request",
            url=url,
            headers={"x-goog-api-key": self._api_key},
            json_payload={"requests": requests_payload},
            timeout_seconds=self._timeout,
            max_retries=self._max_retries,
            retry_base_seconds=self._retry_base_seconds,
            retry_max_seconds=self._retry_max_seconds,
            sleep_fn=self._sleep,
        )

        data: dict[str, Any] = response.json()
        raw_embeddings = data.get("embeddings")
        if not isinstance(raw_embeddings, list):
            raise AiProviderError("Malformed response from Gemini embedding service.")

        vectors: list[list[float]] = []
        for item in raw_embeddings:
            values = item.get("values") if isinstance(item, dict) else None
            if not isinstance(values, list):
                raise AiProviderError("Missing vector values in Gemini embedding response.")
            vectors.append([float(v) for v in values])
        return vectors

    async def embed_query(self, query: str) -> list[float]:
        self._ensure_api_key()
        url = f"{_GEMINI_API_BASE}/{self._model}:embedContent"
        payload = {
            "model": self._model,
            "content": {"parts": [{"text": query}]},
            "taskType": "RETRIEVAL_QUERY",
            "outputDimensionality": self._dimensions,
        }

        response = await _post_json_with_retry(
            provider_name="Gemini",
            operation="query embedding",
            url=url,
            headers={"x-goog-api-key": self._api_key},
            json_payload=payload,
            timeout_seconds=self._timeout,
            max_retries=self._max_retries,
            retry_base_seconds=self._retry_base_seconds,
            retry_max_seconds=self._retry_max_seconds,
            sleep_fn=self._sleep,
        )

        data: dict[str, Any] = response.json()
        embedding_obj = data.get("embedding")
        values = embedding_obj.get("values") if isinstance(embedding_obj, dict) else None
        if not isinstance(values, list):
            raise AiProviderError("Malformed query embedding response from Gemini.")
        return [float(v) for v in values]


class OpenAiEmbeddingProvider:
    """OpenAI / OpenAI-compatible REST adapter for text embeddings with rate-limit retry."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://api.openai.com/v1",
        model: str = "text-embedding-3-small",
        dimensions: int = 768,
        timeout_seconds: float = 60.0,
        max_retries: int = 5,
        retry_base_seconds: float = 2.0,
        retry_max_seconds: float = 60.0,
        sleep_fn: SleepCallable = asyncio.sleep,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.removesuffix("/")
        self._model = model
        self._dimensions = dimensions
        self._timeout = timeout_seconds
        self._max_retries = max_retries
        self._retry_base_seconds = retry_base_seconds
        self._retry_max_seconds = retry_max_seconds
        self._sleep = sleep_fn

    def _ensure_api_key(self) -> None:
        if not self._api_key:
            raise AiProviderError("OPENAI_API_KEY is not configured.")

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        self._ensure_api_key()

        url = f"{self._base_url}/embeddings"
        payload = {
            "model": self._model,
            "input": texts,
            "dimensions": self._dimensions,
        }

        response = await _post_json_with_retry(
            provider_name="OpenAI",
            operation="embedding request",
            url=url,
            headers={"Authorization": f"Bearer {self._api_key}"},
            json_payload=payload,
            timeout_seconds=self._timeout,
            max_retries=self._max_retries,
            retry_base_seconds=self._retry_base_seconds,
            retry_max_seconds=self._retry_max_seconds,
            sleep_fn=self._sleep,
        )

        data: dict[str, Any] = response.json()
        raw_items = data.get("data")
        if not isinstance(raw_items, list):
            raise AiProviderError("Malformed response from OpenAI embedding service.")

        sorted_items = sorted(
            (item for item in raw_items if isinstance(item, dict)),
            key=lambda item: int(item.get("index", 0)),
        )
        vectors: list[list[float]] = []
        for item in sorted_items:
            values = item.get("embedding")
            if not isinstance(values, list):
                raise AiProviderError("Missing vector values in OpenAI embedding response.")
            vectors.append([float(v) for v in values])
        return vectors

    async def embed_query(self, query: str) -> list[float]:
        vectors = await self.embed_texts([query])
        if not vectors:
            raise AiProviderError("OpenAI returned empty query embedding.")
        return vectors[0]


def create_embedding_provider(settings: Settings) -> EmbeddingProvider:
    if settings.ai_provider == "openai":
        return OpenAiEmbeddingProvider(
            api_key=settings.openai_api_key,
            base_url=settings.openai_base_url,
            model=settings.openai_embedding_model,
            dimensions=settings.embedding_dimensions,
            max_retries=settings.embedding_max_retries,
            retry_base_seconds=settings.embedding_retry_base_seconds,
            retry_max_seconds=settings.embedding_retry_max_seconds,
        )
    return GeminiEmbeddingProvider(
        api_key=settings.gemini_api_key,
        model=settings.gemini_embedding_model,
        dimensions=settings.embedding_dimensions,
        max_retries=settings.embedding_max_retries,
        retry_base_seconds=settings.embedding_retry_base_seconds,
        retry_max_seconds=settings.embedding_retry_max_seconds,
    )
