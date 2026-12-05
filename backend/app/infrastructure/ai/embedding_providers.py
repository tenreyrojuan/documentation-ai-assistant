from typing import Any

import httpx

from app.domain.exceptions import AiProviderError
from app.domain.ports.documents import EmbeddingProvider
from app.infrastructure.config.settings import Settings

_GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"


class GeminiEmbeddingProvider:
    """Google Gemini REST adapter for text embeddings."""

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-embedding-001",
        dimensions: int = 768,
        timeout_seconds: float = 60.0,
    ) -> None:
        self._api_key = api_key
        self._model = model if model.startswith("models/") else f"models/{model}"
        self._dimensions = dimensions
        self._timeout = timeout_seconds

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

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(
                    url,
                    headers={"x-goog-api-key": self._api_key},
                    json={"requests": requests_payload},
                )
        except httpx.HTTPError as exc:
            raise AiProviderError("Failed to reach Gemini embedding service.") from exc

        if response.status_code >= 400:
            raise AiProviderError(
                f"Gemini embedding request failed with HTTP {response.status_code}."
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

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(
                    url,
                    headers={"x-goog-api-key": self._api_key},
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise AiProviderError("Failed to reach Gemini embedding service.") from exc

        if response.status_code >= 400:
            raise AiProviderError(
                f"Gemini query embedding failed with HTTP {response.status_code}."
            )

        data: dict[str, Any] = response.json()
        embedding_obj = data.get("embedding")
        values = embedding_obj.get("values") if isinstance(embedding_obj, dict) else None
        if not isinstance(values, list):
            raise AiProviderError("Malformed query embedding response from Gemini.")
        return [float(v) for v in values]


class OpenAiEmbeddingProvider:
    """OpenAI / OpenAI-compatible REST adapter for text embeddings."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://api.openai.com/v1",
        model: str = "text-embedding-3-small",
        dimensions: int = 768,
        timeout_seconds: float = 60.0,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.removesuffix("/")
        self._model = model
        self._dimensions = dimensions
        self._timeout = timeout_seconds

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

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(
                    url,
                    headers={"Authorization": f"Bearer {self._api_key}"},
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise AiProviderError("Failed to reach OpenAI embedding service.") from exc

        if response.status_code >= 400:
            raise AiProviderError(
                f"OpenAI embedding request failed with HTTP {response.status_code}."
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
        )
    return GeminiEmbeddingProvider(
        api_key=settings.gemini_api_key,
        model=settings.gemini_embedding_model,
        dimensions=settings.embedding_dimensions,
    )
