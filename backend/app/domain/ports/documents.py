from pathlib import Path
from typing import Protocol
from uuid import UUID

from app.domain.entities.document import Document, DocumentChunk, DocumentPage
from app.domain.value_objects.ingestion import ChunkDraft, PageMarkdown


class DocumentRepository(Protocol):
    """Persistence port for user-scoped documents, Markdown pages, and vector chunks."""

    async def get_by_id(self, document_id: UUID, user_id: UUID) -> Document | None: ...

    async def find_active_by_hash(self, user_id: UUID, file_hash: str) -> Document | None: ...

    async def list_all(self, user_id: UUID) -> list[Document]: ...

    async def create(self, document: Document) -> Document: ...

    async def mark_processing(self, document_id: UUID) -> None: ...

    async def save_pages(
        self,
        document_id: UUID,
        page_count: int,
        pages: list[DocumentPage],
    ) -> None: ...

    async def list_pages(self, document_id: UUID, user_id: UUID) -> list[DocumentPage]: ...

    async def mark_ready_with_chunks(
        self,
        document_id: UUID,
        page_count: int,
        chunks: list[DocumentChunk],
    ) -> None: ...

    async def mark_failed(self, document_id: UUID, error_message: str) -> None: ...

    async def delete(self, document_id: UUID, user_id: UUID) -> bool: ...


class PdfMarkdownConverter(Protocol):
    """Port for converting a PDF file into Markdown while preserving 1-based page numbers."""

    async def convert_pages(self, file_path: Path) -> list[PageMarkdown]: ...


class TextChunker(Protocol):
    """Port for splitting cleaned Markdown pages into overlapping chunks with page metadata."""

    async def split_pages(self, pages: list[PageMarkdown]) -> list[ChunkDraft]: ...


class EmbeddingProvider(Protocol):
    """Port for generating vector embeddings from text."""

    async def embed_texts(self, texts: list[str]) -> list[list[float]]: ...

    async def embed_query(self, query: str) -> list[float]: ...
