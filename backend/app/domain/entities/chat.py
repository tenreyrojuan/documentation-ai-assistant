from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from uuid import UUID


class MessageRole(StrEnum):
    USER = "USER"
    ASSISTANT = "ASSISTANT"


@dataclass(frozen=True, slots=True)
class Citation:
    citation_index: int
    document_id: UUID
    chunk_id: UUID | None
    filename: str
    page_number: int
    excerpt: str
    similarity_score: float


@dataclass(slots=True)
class ChatMessage:
    id: UUID
    session_id: UUID
    role: MessageRole
    content: str
    selected_document_ids: list[UUID] | None
    created_at: datetime
    citations: list[Citation] = field(default_factory=list)


@dataclass(slots=True)
class ChatSession:
    id: UUID
    user_id: UUID
    title: str
    created_at: datetime
    updated_at: datetime


@dataclass(slots=True)
class ChatSessionDetail:
    session: ChatSession
    messages: list[ChatMessage]
