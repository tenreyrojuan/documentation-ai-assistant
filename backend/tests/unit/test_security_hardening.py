from pathlib import Path
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

from app.application.pipeline.base import IngestionPayload
from app.application.pipeline.filters.chunk import ChunkingFilter
from app.application.use_cases.documents import UploadDocumentUseCase
from app.domain.entities.document import Document, DocumentChunk, DocumentPage
from app.domain.exceptions import (
    DocumentLimitReachedError,
    FileTooLargeError,
    InvalidPdfError,
    RateLimitExceededError,
)
from app.domain.value_objects.ingestion import ChunkDraft, PageMarkdown
from app.infrastructure.config.settings import Settings
from app.infrastructure.database.session import normalize_async_database_url
from app.presentation.rate_limit import SlidingWindowRateLimiter


class _MemoryStream:
    def __init__(self, data: bytes) -> None:
        self._data = data
        self._offset = 0

    async def read(self, size: int = -1) -> bytes:
        if self._offset >= len(self._data):
            return b""
        if size < 0:
            chunk = self._data[self._offset :]
            self._offset = len(self._data)
            return chunk
        chunk = self._data[self._offset : self._offset + size]
        self._offset += len(chunk)
        return chunk


class _StubDocRepo:
    def __init__(self, existing_docs: list[Document] | None = None) -> None:
        self._docs: list[Document] = list(existing_docs or [])

    async def create(self, document: Document) -> Document:
        self._docs.append(document)
        return document

    async def get_by_id(self, document_id: UUID, user_id: UUID) -> Document | None:
        return None

    async def find_active_by_hash(self, user_id: UUID, file_hash: str) -> Document | None:
        return None

    async def list_all(self, user_id: UUID) -> list[Document]:
        return list(self._docs)

    async def mark_processing(self, document_id: UUID) -> None:
        return None

    async def save_pages(
        self, document_id: UUID, page_count: int, pages: list[DocumentPage]
    ) -> None:
        return None

    async def list_pages(self, document_id: UUID, user_id: UUID) -> list[DocumentPage]:
        return []

    async def mark_ready_with_chunks(
        self, document_id: UUID, page_count: int, chunks: list[DocumentChunk]
    ) -> None:
        return None

    async def mark_failed(self, document_id: UUID, error_message: str) -> None:
        return None

    async def delete(self, document_id: UUID, user_id: UUID) -> bool:
        return False


class _StubChunker:
    def __init__(self, count: int) -> None:
        self._count = count

    async def split_pages(self, pages: list[PageMarkdown]) -> list[ChunkDraft]:
        return [
            ChunkDraft(chunk_index=i, page_number=1, content=f"chunk {i}")
            for i in range(self._count)
        ]


def test_production_settings_reject_weak_jwt_secret() -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        Settings(
            environment="production",
            jwt_secret_key="change_me_to_a_long_random_secret_at_least_32_chars",
        )


def test_rate_limiter_enforces_limit_and_reports_retry_after() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("user:1")
    limiter.check("user:1")

    with pytest.raises(RateLimitExceededError) as exc_info:
        limiter.check("user:1")

    assert exc_info.value.code == "RATE_LIMIT_EXCEEDED"
    assert 1 <= exc_info.value.retry_after_seconds <= 60


@pytest.mark.asyncio
async def test_upload_rejects_files_above_4_5_mb_and_enforces_per_user_cap(
    tmp_path: Path,
) -> None:
    repo = _StubDocRepo()
    use_case = UploadDocumentUseCase(
        repository=repo,
        temp_upload_dir=tmp_path,
        max_upload_size_bytes=4_500_000,
        max_documents_per_user=1,
    )
    user_id = uuid4()

    oversized = b"%PDF-1.7" + (b"x" * 4_500_000)
    with pytest.raises(FileTooLargeError, match=r"4\.5 MB"):
        await use_case.execute(
            user_id=user_id,
            filename="huge.pdf",
            content_type="application/pdf",
            stream=_MemoryStream(oversized),
        )

    await use_case.execute(
        user_id=user_id,
        filename="valid.pdf",
        content_type="application/pdf",
        stream=_MemoryStream(b"%PDF-1.7 valid"),
    )

    with pytest.raises(DocumentLimitReachedError):
        await use_case.execute(
            user_id=user_id,
            filename="second.pdf",
            content_type="application/pdf",
            stream=_MemoryStream(b"%PDF-1.7 second"),
        )


@pytest.mark.asyncio
async def test_chunking_filter_rejects_documents_exceeding_chunk_cap() -> None:
    chunk_filter = ChunkingFilter(chunker=_StubChunker(count=15), max_chunks=10)
    payload = IngestionPayload(
        document_id=uuid4(),
        filename="bomb.pdf",
        file_path=Path("/tmp/bomb.pdf"),
        pages=[PageMarkdown(page_number=1, markdown="text")],
    )
    with pytest.raises(InvalidPdfError, match="exceeding the maximum"):
        await chunk_filter.process(payload)


def test_normalize_async_database_url_handles_neon_pooler_and_sslmode() -> None:
    raw = (
        "postgresql://user:pass@ep-cool-123-pooler.us-east-1.aws.neon.tech/"
        "neondb?sslmode=require&channel_binding=require"
    )
    clean_url, connect_args = normalize_async_database_url(raw)
    assert clean_url.startswith("postgresql+asyncpg://user:pass@ep-cool-123-pooler")
    assert "sslmode" not in clean_url
    assert "channel_binding" not in clean_url
    assert connect_args == {"ssl": True, "statement_cache_size": 0}
