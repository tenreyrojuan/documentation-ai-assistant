import logging
from pathlib import Path
from typing import Any
from uuid import uuid4

import httpx
import pytest

from app.application.pipeline.base import IngestionPayload
from app.application.pipeline.filters.embed import EmbeddingFilter
from app.domain.exceptions import AiProviderError
from app.domain.value_objects.ingestion import ChunkDraft
from app.infrastructure.ai.embedding_providers import GeminiEmbeddingProvider
from app.infrastructure.logging import StructuredKeyValueFormatter, request_id_var


class _StubEmbeddingProvider:
    def __init__(self, dimensions: int = 3) -> None:
        self._dimensions = dimensions

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [[0.1] * self._dimensions for _ in texts]

    async def embed_query(self, query: str) -> list[float]:
        return [0.1] * self._dimensions


def test_structured_formatter_includes_extra_request_id_and_redacts_secrets() -> None:
    formatter = StructuredKeyValueFormatter()
    record = logging.LogRecord(
        name="app.application.use_cases.documents",
        level=logging.WARNING,
        pathname=__file__,
        lineno=10,
        msg="Document ingestion failed with domain error",
        args=(),
        exc_info=None,
    )
    record.document_id = "doc-123"
    record.code = "AI_PROVIDER_ERROR"
    record.detail = "Gemini embedding request failed with HTTP 429."
    record.api_key = "super-secret-value"

    token = request_id_var.set("req-abc-999")
    try:
        formatted = formatter.format(record)
    finally:
        request_id_var.reset(token)

    assert "Document ingestion failed with domain error" in formatted
    assert "request_id=req-abc-999" in formatted
    assert "document_id=doc-123" in formatted
    assert "code=AI_PROVIDER_ERROR" in formatted
    assert 'detail="Gemini embedding request failed with HTTP 429."' in formatted
    assert "api_key=[REDACTED]" in formatted
    assert "super-secret-value" not in formatted


@pytest.mark.asyncio
async def test_gemini_embedding_provider_retries_429_and_succeeds(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    responses = iter(
        [
            httpx.Response(
                status_code=429,
                headers={"Retry-After": "3"},
                json={
                    "error": {
                        "status": "RESOURCE_EXHAUSTED",
                        "message": "Quota exceeded for requests per minute.",
                    }
                },
            ),
            httpx.Response(
                status_code=200,
                json={"embeddings": [{"values": [0.25, 0.5, 0.75]}]},
            ),
        ]
    )
    sleep_calls: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleep_calls.append(seconds)

    async def fake_post(
        self: httpx.AsyncClient,
        url: str,
        **kwargs: Any,
    ) -> httpx.Response:
        return next(responses)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    provider = GeminiEmbeddingProvider(
        api_key="test-key",
        dimensions=3,
        max_retries=3,
        retry_base_seconds=1.0,
        retry_max_seconds=10.0,
        sleep_fn=fake_sleep,
    )

    vectors = await provider.embed_texts(["chunk one"])
    assert vectors == [[0.25, 0.5, 0.75]]
    assert sleep_calls == [3.0]


@pytest.mark.asyncio
async def test_gemini_embedding_provider_includes_provider_error_after_exhausting_retries(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sleep_calls: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleep_calls.append(seconds)

    async def fake_post(
        self: httpx.AsyncClient,
        url: str,
        **kwargs: Any,
    ) -> httpx.Response:
        return httpx.Response(
            status_code=429,
            json={
                "error": {
                    "status": "RESOURCE_EXHAUSTED",
                    "message": "Free tier quota exceeded.",
                }
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    provider = GeminiEmbeddingProvider(
        api_key="test-key",
        dimensions=3,
        max_retries=2,
        retry_base_seconds=1.5,
        retry_max_seconds=10.0,
        sleep_fn=fake_sleep,
    )

    with pytest.raises(AiProviderError) as exc_info:
        await provider.embed_texts(["chunk one"])

    assert "HTTP 429" in exc_info.value.detail
    assert "RESOURCE_EXHAUSTED" in exc_info.value.detail
    assert "Free tier quota exceeded." in exc_info.value.detail
    assert sleep_calls == [1.5, 3.0]


@pytest.mark.asyncio
async def test_embedding_filter_applies_delay_only_between_batches() -> None:
    sleep_calls: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleep_calls.append(seconds)

    embed_filter = EmbeddingFilter(
        embedding_provider=_StubEmbeddingProvider(dimensions=3),
        batch_size=2,
        expected_dimensions=3,
        batch_delay_seconds=0.5,
        sleep_fn=fake_sleep,
    )
    payload = IngestionPayload(
        document_id=uuid4(),
        filename="sample.pdf",
        file_path=Path("/tmp/sample.pdf"),
        chunks=[ChunkDraft(chunk_index=i, page_number=1, content=f"chunk {i}") for i in range(5)],
    )

    result = await embed_filter.process(payload)
    assert len(result.persisted_chunks) == 5
    assert sleep_calls == [0.5, 0.5]
