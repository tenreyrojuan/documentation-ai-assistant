import asyncio
import hashlib
import logging
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol
from uuid import UUID, uuid4

from app.application.pipeline.base import IngestionPayload, IngestionPipeline
from app.domain.entities.document import Document, DocumentMarkdown, DocumentStatus
from app.domain.exceptions import (
    DocumentLimitReachedError,
    DocumentNotFoundError,
    DomainError,
    DuplicateDocumentError,
    FileTooLargeError,
    InvalidPdfError,
)
from app.domain.ports.documents import DocumentRepository

logger = logging.getLogger(__name__)

_PDF_MAGIC_HEADER = b"%PDF-"
_READ_CHUNK_BYTES = 65_536
_MAX_FILENAME_CHARS = 180
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")


def _sanitize_filename(raw_filename: str) -> str:
    safe_name = _CONTROL_CHARS_RE.sub("", Path(raw_filename).name)
    if len(safe_name) > _MAX_FILENAME_CHARS:
        stem = safe_name[: _MAX_FILENAME_CHARS - 4]
        safe_name = f"{stem}.pdf"
    return safe_name or "document.pdf"


class AsyncByteStream(Protocol):
    """Framework-agnostic async binary upload stream."""

    async def read(self, size: int = -1) -> bytes: ...


@dataclass(frozen=True, slots=True)
class PendingIngestionJob:
    document: Document
    temp_file_path: Path


def _write_bytes_sync(target_path: Path, payload: bytes) -> None:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(payload)


def _unlink_if_exists_sync(target_path: Path) -> None:
    target_path.unlink(missing_ok=True)


class UploadDocumentUseCase:
    """Validates PDF upload constraints, checks user-scoped SHA-256 duplicates, and persists."""

    def __init__(
        self,
        repository: DocumentRepository,
        temp_upload_dir: Path,
        max_upload_size_bytes: int = 4_500_000,
        max_documents_per_user: int = 10,
    ) -> None:
        self._repository = repository
        self._temp_upload_dir = temp_upload_dir
        self._max_upload_size_bytes = max_upload_size_bytes
        self._max_documents_per_user = max_documents_per_user

    async def execute(
        self,
        user_id: UUID,
        filename: str | None,
        content_type: str | None,
        stream: AsyncByteStream,
    ) -> PendingIngestionJob:
        if not filename or not filename.lower().endswith(".pdf"):
            raise InvalidPdfError("Only files with a .pdf extension are accepted.")

        if content_type != "application/pdf":
            raise InvalidPdfError("Invalid MIME type. Expected 'application/pdf'.")

        hasher = hashlib.sha256()
        buffer = bytearray()

        while True:
            chunk = await stream.read(_READ_CHUNK_BYTES)
            if not chunk:
                break
            if len(buffer) + len(chunk) > self._max_upload_size_bytes:
                max_mb = self._max_upload_size_bytes / 1_000_000
                formatted_mb = f"{max_mb:.1f}".rstrip("0").rstrip(".")
                raise FileTooLargeError(f"Uploaded file exceeds maximum size of {formatted_mb} MB.")
            buffer.extend(chunk)
            hasher.update(chunk)

        if len(buffer) < len(_PDF_MAGIC_HEADER) or bytes(buffer[:5]) != _PDF_MAGIC_HEADER:
            raise InvalidPdfError("Uploaded file is empty or lacks a valid PDF header.")

        existing_documents = await self._repository.list_all(user_id=user_id)
        if len(existing_documents) >= self._max_documents_per_user:
            raise DocumentLimitReachedError(
                f"Maximum limit of {self._max_documents_per_user} documents per account reached."
            )

        file_hash = hasher.hexdigest()
        existing = await self._repository.find_active_by_hash(user_id=user_id, file_hash=file_hash)
        if existing is not None:
            raise DuplicateDocumentError(
                f"This PDF has already been uploaded as '{existing.filename}'."
            )

        now = datetime.now(UTC)
        document_id = uuid4()
        temp_file_path = self._temp_upload_dir / f"{document_id}.pdf"
        await asyncio.to_thread(_write_bytes_sync, temp_file_path, bytes(buffer))

        try:
            document = Document(
                id=document_id,
                user_id=user_id,
                filename=_sanitize_filename(filename),
                file_hash=file_hash,
                mime_type="application/pdf",
                file_size_bytes=len(buffer),
                page_count=None,
                status=DocumentStatus.PENDING,
                error_message=None,
                created_at=now,
                updated_at=now,
            )
            persisted = await self._repository.create(document)
            return PendingIngestionJob(document=persisted, temp_file_path=temp_file_path)
        except Exception:
            await asyncio.to_thread(_unlink_if_exists_sync, temp_file_path)
            raise


class RunIngestionPipelineUseCase:
    """Runs background ingestion lifecycle: PENDING -> PROCESSING -> READY or FAILED."""

    def __init__(
        self,
        repository: DocumentRepository,
        pipeline: IngestionPipeline,
    ) -> None:
        self._repository = repository
        self._pipeline = pipeline

    async def execute(self, document_id: UUID, filename: str, temp_file_path: Path) -> None:
        try:
            await self._repository.mark_processing(document_id)
            payload = IngestionPayload(
                document_id=document_id,
                filename=filename,
                file_path=temp_file_path,
            )
            result = await self._pipeline.run(payload)
            logger.info(
                "Document ingestion completed",
                extra={
                    "document_id": str(document_id),
                    "document_filename": filename,
                    "page_count": result.total_pages,
                    "chunk_count": len(result.persisted_chunks),
                },
            )
        except DomainError as exc:
            logger.warning(
                "Document ingestion failed with domain error",
                extra={
                    "document_id": str(document_id),
                    "document_filename": filename,
                    "code": exc.code,
                    "detail": exc.detail,
                },
            )
            await self._repository.mark_failed(document_id, exc.detail)
        except Exception as exc:
            logger.exception(
                "Unexpected failure during document ingestion",
                extra={
                    "document_id": str(document_id),
                    "document_filename": filename,
                    "error_type": type(exc).__name__,
                },
            )
            await self._repository.mark_failed(
                document_id,
                "Unexpected error occurred while processing the PDF document.",
            )
        finally:
            await asyncio.to_thread(_unlink_if_exists_sync, temp_file_path)


class ListDocumentsUseCase:
    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def execute(self, user_id: UUID) -> list[Document]:
        return await self._repository.list_all(user_id=user_id)


class GetDocumentUseCase:
    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def execute(self, document_id: UUID, user_id: UUID) -> Document:
        document = await self._repository.get_by_id(document_id=document_id, user_id=user_id)
        if document is None:
            raise DocumentNotFoundError(f"Document '{document_id}' was not found.")
        return document


class GetDocumentMarkdownUseCase:
    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def execute(self, document_id: UUID, user_id: UUID) -> DocumentMarkdown:
        document = await self._repository.get_by_id(document_id=document_id, user_id=user_id)
        if document is None:
            raise DocumentNotFoundError(f"Document '{document_id}' was not found.")
        pages = await self._repository.list_pages(document_id=document_id, user_id=user_id)
        return DocumentMarkdown(document=document, pages=pages)


class DeleteDocumentUseCase:
    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def execute(self, document_id: UUID, user_id: UUID) -> None:
        deleted = await self._repository.delete(document_id=document_id, user_id=user_id)
        if not deleted:
            raise DocumentNotFoundError(f"Document '{document_id}' was not found.")
