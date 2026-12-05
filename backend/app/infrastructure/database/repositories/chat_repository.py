from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.entities.chat import (
    ChatMessage,
    ChatSession,
    ChatSessionDetail,
    Citation,
    MessageRole,
)
from app.infrastructure.database.models import (
    ChatMessageModel,
    ChatSessionModel,
    MessageCitationModel,
)


def _to_domain_session(model: ChatSessionModel) -> ChatSession:
    return ChatSession(
        id=model.id,
        user_id=model.user_id,
        title=model.title,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _to_domain_citation(model: MessageCitationModel) -> Citation:
    return Citation(
        citation_index=model.citation_index,
        document_id=model.document_id,
        chunk_id=model.chunk_id,
        filename=model.filename,
        page_number=model.page_number,
        excerpt=model.excerpt,
        similarity_score=model.similarity_score,
    )


def _to_domain_message(model: ChatMessageModel) -> ChatMessage:
    return ChatMessage(
        id=model.id,
        session_id=model.session_id,
        role=MessageRole(model.role),
        content=model.content,
        selected_document_ids=model.selected_document_ids,
        created_at=model.created_at,
        citations=[_to_domain_citation(item) for item in model.citations],
    )


class PostgresChatRepository:
    """User-scoped PostgreSQL implementation of ChatRepository."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_session(self, user_id: UUID, title: str) -> ChatSession:
        now = datetime.now(UTC)
        model = ChatSessionModel(
            id=uuid4(),
            user_id=user_id,
            title=title,
            created_at=now,
            updated_at=now,
        )
        self._session.add(model)
        await self._session.commit()
        await self._session.refresh(model)
        return _to_domain_session(model)

    async def list_sessions(self, user_id: UUID) -> list[ChatSession]:
        stmt = (
            select(ChatSessionModel)
            .where(ChatSessionModel.user_id == user_id)
            .order_by(ChatSessionModel.updated_at.desc())
        )
        result = await self._session.execute(stmt)
        return [_to_domain_session(model) for model in result.scalars().all()]

    async def get_session_detail(self, session_id: UUID, user_id: UUID) -> ChatSessionDetail | None:
        stmt = (
            select(ChatSessionModel)
            .where(
                ChatSessionModel.id == session_id,
                ChatSessionModel.user_id == user_id,
            )
            .options(
                selectinload(ChatSessionModel.messages).selectinload(ChatMessageModel.citations)
            )
        )
        result = await self._session.execute(stmt)
        model = result.scalar_one_or_none()
        if model is None:
            return None
        return ChatSessionDetail(
            session=_to_domain_session(model),
            messages=[_to_domain_message(msg) for msg in model.messages],
        )

    async def delete_session(self, session_id: UUID, user_id: UUID) -> bool:
        stmt = (
            delete(ChatSessionModel)
            .where(
                ChatSessionModel.id == session_id,
                ChatSessionModel.user_id == user_id,
            )
            .returning(ChatSessionModel.id)
        )
        result = await self._session.execute(stmt)
        deleted_id = result.scalar_one_or_none()
        await self._session.commit()
        return deleted_id is not None

    async def append_message(
        self,
        message: ChatMessage,
        updated_session_title: str | None = None,
    ) -> ChatMessage:
        message_model = ChatMessageModel(
            id=message.id,
            session_id=message.session_id,
            role=message.role.value,
            content=message.content,
            selected_document_ids=message.selected_document_ids,
            created_at=message.created_at,
        )
        self._session.add(message_model)

        if message.citations:
            citation_models = [
                MessageCitationModel(
                    id=uuid4(),
                    message_id=message.id,
                    document_id=citation.document_id,
                    chunk_id=citation.chunk_id,
                    citation_index=citation.citation_index,
                    filename=citation.filename,
                    page_number=citation.page_number,
                    excerpt=citation.excerpt,
                    similarity_score=citation.similarity_score,
                )
                for citation in message.citations
            ]
            self._session.add_all(citation_models)

        update_values: dict[str, object] = {"updated_at": datetime.now(UTC)}
        if updated_session_title is not None:
            update_values["title"] = updated_session_title

        await self._session.execute(
            update(ChatSessionModel)
            .where(ChatSessionModel.id == message.session_id)
            .values(**update_values)
        )
        await self._session.commit()
        return message
