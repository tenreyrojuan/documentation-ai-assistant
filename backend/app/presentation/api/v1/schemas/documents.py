from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

DocumentStatusLiteral = Literal["PENDING", "PROCESSING", "READY", "FAILED"]


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    filename: str
    file_size_bytes: int
    page_count: int | None
    status: DocumentStatusLiteral
    error_message: str | None
    created_at: datetime
    updated_at: datetime


class DocumentListResponse(BaseModel):
    items: list[DocumentResponse]


class DocumentPageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    page_number: int
    markdown_content: str
    char_count: int


class DocumentMarkdownResponse(BaseModel):
    document_id: UUID
    filename: str
    page_count: int | None
    pages: list[DocumentPageResponse]
    full_markdown: str
