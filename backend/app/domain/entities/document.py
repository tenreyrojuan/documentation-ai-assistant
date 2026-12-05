from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID


class DocumentStatus(StrEnum):
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    READY = "READY"
    FAILED = "FAILED"


@dataclass(slots=True)
class Document:
    id: UUID
    user_id: UUID
    filename: str
    file_hash: str
    mime_type: str
    file_size_bytes: int
    page_count: int | None
    status: DocumentStatus
    error_message: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(slots=True)
class DocumentPage:
    id: UUID
    document_id: UUID
    page_number: int
    markdown_content: str
    char_count: int


@dataclass(slots=True)
class DocumentMarkdown:
    document: Document
    pages: list[DocumentPage]

    def render_combined_markdown(self) -> str:
        sections = [
            f"<!-- page: {page.page_number} -->\n{page.markdown_content}" for page in self.pages
        ]
        return "\n\n".join(sections)


@dataclass(slots=True)
class DocumentChunk:
    id: UUID
    document_id: UUID
    chunk_index: int
    page_number: int
    content: str
    char_count: int
    embedding: list[float]
