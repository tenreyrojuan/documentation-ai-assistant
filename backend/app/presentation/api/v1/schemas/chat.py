from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

MessageRoleLiteral = Literal["USER", "ASSISTANT"]


class CitationSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    citation_index: int
    document_id: UUID
    filename: str
    page_number: int
    excerpt: str
    similarity_score: float


class CreateChatSessionRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)


class ChatSessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    created_at: datetime
    updated_at: datetime


class ChatSessionListResponse(BaseModel):
    items: list[ChatSessionResponse]


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    session_id: UUID
    role: MessageRoleLiteral
    content: str
    selected_document_ids: list[UUID] | None
    citations: list[CitationSchema]
    created_at: datetime


class ChatSessionDetailResponse(BaseModel):
    session: ChatSessionResponse
    messages: list[ChatMessageResponse]


class SendChatMessageRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    document_ids: list[UUID] | None = None


class CitationsSseEvent(BaseModel):
    type: Literal["citations"] = "citations"
    citations: list[CitationSchema]


class TokenSseEvent(BaseModel):
    type: Literal["token"] = "token"
    content: str


class DoneSseEvent(BaseModel):
    type: Literal["done"] = "done"
    message_id: UUID
    session_title: str


class ErrorSseEvent(BaseModel):
    type: Literal["error"] = "error"
    code: str
    detail: str
