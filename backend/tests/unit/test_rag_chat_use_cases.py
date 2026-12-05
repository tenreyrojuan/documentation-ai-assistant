from collections.abc import AsyncIterator
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest

from app.application.use_cases.chat import (
    INSUFFICIENT_CONTEXT_RESPONSE,
    CreateChatSessionUseCase,
    GetChatSessionDetailUseCase,
    StreamRagAnswerUseCase,
)
from app.domain.entities.chat import ChatMessage, ChatSession, ChatSessionDetail, MessageRole
from app.domain.exceptions import ChatSessionNotFoundError
from app.domain.value_objects.rag import (
    RagCitationsEvent,
    RagDoneEvent,
    RagStreamEvent,
    RagTokenEvent,
    RetrievedChunk,
)


class InMemoryChatRepository:
    def __init__(self) -> None:
        self.sessions: dict[UUID, ChatSession] = {}
        self.messages: dict[UUID, list[ChatMessage]] = {}

    async def create_session(self, user_id: UUID, title: str) -> ChatSession:
        now = datetime.now(UTC)
        session = ChatSession(
            id=uuid4(),
            user_id=user_id,
            title=title,
            created_at=now,
            updated_at=now,
        )
        self.sessions[session.id] = session
        self.messages[session.id] = []
        return session

    async def list_sessions(self, user_id: UUID) -> list[ChatSession]:
        return [s for s in self.sessions.values() if s.user_id == user_id]

    async def get_session_detail(self, session_id: UUID, user_id: UUID) -> ChatSessionDetail | None:
        session = self.sessions.get(session_id)
        if session is None or session.user_id != user_id:
            return None
        return ChatSessionDetail(session=session, messages=list(self.messages[session_id]))

    async def delete_session(self, session_id: UUID, user_id: UUID) -> bool:
        session = self.sessions.get(session_id)
        if session is None or session.user_id != user_id:
            return False
        del self.sessions[session_id]
        self.messages.pop(session_id, None)
        return True

    async def append_message(
        self,
        message: ChatMessage,
        updated_session_title: str | None = None,
    ) -> ChatMessage:
        self.messages[message.session_id].append(message)
        if updated_session_title is not None:
            self.sessions[message.session_id].title = updated_session_title
        return message


class FakeVectorSearch:
    def __init__(self, chunks: list[RetrievedChunk]) -> None:
        self._chunks = chunks
        self.last_user_id: UUID | None = None
        self.last_document_ids: list[UUID] | None = None

    async def search_similar_chunks(
        self,
        user_id: UUID,
        query_embedding: list[float],
        top_k: int,
        min_similarity: float,
        document_ids: list[UUID] | None = None,
    ) -> list[RetrievedChunk]:
        assert len(query_embedding) == 768
        self.last_user_id = user_id
        self.last_document_ids = document_ids
        filtered = [c for c in self._chunks if c.similarity_score >= min_similarity]
        if document_ids is not None:
            allowed = set(document_ids)
            filtered = [c for c in filtered if c.document_id in allowed]
        return filtered[:top_k]


class FakeQueryEmbedder:
    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [[0.1] * 768 for _ in texts]

    async def embed_query(self, _query: str) -> list[float]:
        return [0.1] * 768


class SpyStreamingLlm:
    def __init__(self, tokens: list[str]) -> None:
        self._tokens = tokens
        self.called = False
        self.last_user_prompt = ""

    async def stream_answer(
        self,
        system_prompt: str,
        conversation_history: list[tuple[MessageRole, str]],
        user_prompt: str,
    ) -> AsyncIterator[str]:
        assert "EXCLUSIVELY" in system_prompt
        _ = conversation_history
        self.called = True
        self.last_user_prompt = user_prompt
        for token in self._tokens:
            yield token


async def _collect_events(stream: AsyncIterator[RagStreamEvent]) -> list[RagStreamEvent]:
    return [event async for event in stream]


async def test_stream_rag_skips_llm_when_chunks_below_similarity_threshold() -> None:
    chat_repo = InMemoryChatRepository()
    user_id = uuid4()
    session = await CreateChatSessionUseCase(chat_repo).execute(user_id=user_id)

    low_sim_chunk = RetrievedChunk(
        chunk_id=uuid4(),
        document_id=uuid4(),
        filename="handbook.pdf",
        page_number=2,
        content="Unrelated cafeteria menu.",
        similarity_score=0.18,
    )
    llm_spy = SpyStreamingLlm(["Should never be emitted"])
    use_case = StreamRagAnswerUseCase(
        chat_repository=chat_repo,
        vector_search=FakeVectorSearch([low_sim_chunk]),
        embedding_provider=FakeQueryEmbedder(),
        llm_provider=llm_spy,
        top_k=5,
        min_similarity=0.40,
    )

    stream = await use_case.prepare_stream(
        session_id=session.id,
        user_id=user_id,
        question="¿Cuál es el bono anual ejecutivo?",
    )
    events = await _collect_events(stream)

    assert not llm_spy.called
    assert isinstance(events[0], RagCitationsEvent)
    assert events[0].citations == []
    assert isinstance(events[1], RagTokenEvent)
    assert events[1].content == INSUFFICIENT_CONTEXT_RESPONSE
    assert isinstance(events[2], RagDoneEvent)
    assert events[2].session_title == "¿Cuál es el bono anual ejecutivo?"


async def test_stream_rag_filters_selected_documents_emits_citations_and_persists() -> None:
    chat_repo = InMemoryChatRepository()
    user_id = uuid4()
    session = await CreateChatSessionUseCase(chat_repo).execute(user_id=user_id)

    allowed_doc = uuid4()
    excluded_doc = uuid4()
    chunks = [
        RetrievedChunk(
            chunk_id=uuid4(),
            document_id=excluded_doc,
            filename="other.pdf",
            page_number=1,
            content="Excluded content.",
            similarity_score=0.95,
        ),
        RetrievedChunk(
            chunk_id=uuid4(),
            document_id=allowed_doc,
            filename="vacaciones.pdf",
            page_number=4,
            content="Corresponden 15 días hábiles anuales.",
            similarity_score=0.87,
        ),
    ]
    llm_spy = SpyStreamingLlm(["Corresponden ", "15 días hábiles [1]."])
    vector_search = FakeVectorSearch(chunks)
    use_case = StreamRagAnswerUseCase(
        chat_repository=chat_repo,
        vector_search=vector_search,
        embedding_provider=FakeQueryEmbedder(),
        llm_provider=llm_spy,
        top_k=5,
        min_similarity=0.35,
    )

    stream = await use_case.prepare_stream(
        session_id=session.id,
        user_id=user_id,
        question="¿Cuántos días de vacaciones corresponden?",
        document_ids=[allowed_doc],
    )
    events = await _collect_events(stream)

    assert llm_spy.called
    assert vector_search.last_user_id == user_id
    assert "vacaciones.pdf (Page 4)" in llm_spy.last_user_prompt
    assert "other.pdf" not in llm_spy.last_user_prompt

    assert isinstance(events[0], RagCitationsEvent)
    assert len(events[0].citations) == 1
    assert events[0].citations[0].filename == "vacaciones.pdf"
    assert events[0].citations[0].page_number == 4

    detail = await GetChatSessionDetailUseCase(chat_repo).execute(session.id, user_id=user_id)
    assert len(detail.messages) == 2
    assert detail.messages[0].role == MessageRole.USER
    assert detail.messages[1].role == MessageRole.ASSISTANT
    assert detail.messages[1].content == "Corresponden 15 días hábiles [1]."
    assert len(detail.messages[1].citations) == 1


async def test_prepare_stream_raises_404_domain_error_for_other_users_session() -> None:
    chat_repo = InMemoryChatRepository()
    owner_id = uuid4()
    other_user_id = uuid4()
    session = await CreateChatSessionUseCase(chat_repo).execute(user_id=owner_id)

    use_case = StreamRagAnswerUseCase(
        chat_repository=chat_repo,
        vector_search=FakeVectorSearch([]),
        embedding_provider=FakeQueryEmbedder(),
        llm_provider=SpyStreamingLlm([]),
    )

    with pytest.raises(ChatSessionNotFoundError):
        await use_case.prepare_stream(
            session_id=session.id,
            user_id=other_user_id,
            question="Hello?",
        )
