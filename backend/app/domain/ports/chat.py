from collections.abc import AsyncIterator
from typing import Protocol
from uuid import UUID

from app.domain.entities.chat import ChatMessage, ChatSession, ChatSessionDetail, MessageRole
from app.domain.value_objects.rag import RetrievedChunk


class VectorSearchPort(Protocol):
    """Port for user-scoped cosine-similarity retrieval over READY document chunks."""

    async def search_similar_chunks(
        self,
        user_id: UUID,
        query_embedding: list[float],
        top_k: int,
        min_similarity: float,
        document_ids: list[UUID] | None = None,
    ) -> list[RetrievedChunk]: ...


class ChatRepository(Protocol):
    """Persistence port for user-scoped chat sessions, messages, and citations."""

    async def create_session(self, user_id: UUID, title: str) -> ChatSession: ...

    async def list_sessions(self, user_id: UUID) -> list[ChatSession]: ...

    async def get_session_detail(
        self, session_id: UUID, user_id: UUID
    ) -> ChatSessionDetail | None: ...

    async def delete_session(self, session_id: UUID, user_id: UUID) -> bool: ...

    async def append_message(
        self,
        message: ChatMessage,
        updated_session_title: str | None = None,
    ) -> ChatMessage: ...


class LlmProvider(Protocol):
    """Port for streaming grounded answers from a Large Language Model."""

    def stream_answer(
        self,
        system_prompt: str,
        conversation_history: list[tuple[MessageRole, str]],
        user_prompt: str,
    ) -> AsyncIterator[str]: ...
