from dataclasses import dataclass
from uuid import UUID

from app.domain.entities.chat import Citation


@dataclass(frozen=True, slots=True)
class RetrievedChunk:
    chunk_id: UUID
    document_id: UUID
    filename: str
    page_number: int
    content: str
    similarity_score: float


@dataclass(frozen=True, slots=True)
class RagCitationsEvent:
    citations: list[Citation]


@dataclass(frozen=True, slots=True)
class RagTokenEvent:
    content: str


@dataclass(frozen=True, slots=True)
class RagDoneEvent:
    message_id: UUID
    session_title: str


@dataclass(frozen=True, slots=True)
class RagErrorEvent:
    code: str
    detail: str


RagStreamEvent = RagCitationsEvent | RagTokenEvent | RagDoneEvent | RagErrorEvent
