from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.document import Document, DocumentChunk, DocumentPage, DocumentStatus
from app.domain.exceptions import DuplicateDocumentError
from app.infrastructure.database.models import (
    DocumentChunkModel,
    DocumentModel,
    DocumentPageModel,
)


def _to_domain_document(model: DocumentModel) -> Document:
    return Document(
        id=model.id,
        user_id=model.user_id,
        filename=model.filename,
        file_hash=model.file_hash,
        mime_type=model.mime_type,
        file_size_bytes=model.file_size_bytes,
        page_count=model.page_count,
        status=DocumentStatus(model.status),
        error_message=model.error_message,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _to_domain_page(model: DocumentPageModel) -> DocumentPage:
    return DocumentPage(
        id=model.id,
        document_id=model.document_id,
        page_number=model.page_number,
        markdown_content=model.markdown_content,
        char_count=model.char_count,
    )


class PostgresDocumentRepository:
    """User-scoped PostgreSQL + pgvector implementation of DocumentRepository."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, document_id: UUID, user_id: UUID) -> Document | None:
        stmt = select(DocumentModel).where(
            DocumentModel.id == document_id,
            DocumentModel.user_id == user_id,
        )
        result = await self._session.execute(stmt)
        model = result.scalar_one_or_none()
        return _to_domain_document(model) if model is not None else None

    async def find_active_by_hash(self, user_id: UUID, file_hash: str) -> Document | None:
        active_statuses = [
            DocumentStatus.PENDING.value,
            DocumentStatus.PROCESSING.value,
            DocumentStatus.READY.value,
        ]
        stmt = (
            select(DocumentModel)
            .where(
                DocumentModel.user_id == user_id,
                DocumentModel.file_hash == file_hash,
                DocumentModel.status.in_(active_statuses),
            )
            .limit(1)
        )
        result = await self._session.execute(stmt)
        model = result.scalar_one_or_none()
        return _to_domain_document(model) if model is not None else None

    async def list_all(self, user_id: UUID) -> list[Document]:
        stmt = (
            select(DocumentModel)
            .where(DocumentModel.user_id == user_id)
            .order_by(DocumentModel.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return [_to_domain_document(model) for model in result.scalars().all()]

    async def create(self, document: Document) -> Document:
        model = DocumentModel(
            id=document.id,
            user_id=document.user_id,
            filename=document.filename,
            file_hash=document.file_hash,
            mime_type=document.mime_type,
            file_size_bytes=document.file_size_bytes,
            page_count=document.page_count,
            status=document.status.value,
            error_message=document.error_message,
            created_at=document.created_at,
            updated_at=document.updated_at,
        )
        self._session.add(model)
        try:
            await self._session.commit()
        except IntegrityError as exc:
            await self._session.rollback()
            raise DuplicateDocumentError(
                "A document with identical content is already indexed or being processed."
            ) from exc
        await self._session.refresh(model)
        return _to_domain_document(model)

    async def mark_processing(self, document_id: UUID) -> None:
        stmt = (
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                status=DocumentStatus.PROCESSING.value,
                error_message=None,
                updated_at=datetime.now(UTC),
            )
        )
        await self._session.execute(stmt)
        await self._session.commit()

    async def save_pages(
        self,
        document_id: UUID,
        page_count: int,
        pages: list[DocumentPage],
    ) -> None:
        await self._session.execute(
            delete(DocumentPageModel).where(DocumentPageModel.document_id == document_id)
        )

        page_models = [
            DocumentPageModel(
                id=page.id,
                document_id=document_id,
                page_number=page.page_number,
                markdown_content=page.markdown_content,
                char_count=page.char_count,
            )
            for page in pages
        ]
        self._session.add_all(page_models)

        await self._session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                page_count=page_count,
                updated_at=datetime.now(UTC),
            )
        )
        await self._session.commit()

    async def list_pages(self, document_id: UUID, user_id: UUID) -> list[DocumentPage]:
        stmt = (
            select(DocumentPageModel)
            .join(DocumentModel, DocumentModel.id == DocumentPageModel.document_id)
            .where(
                DocumentPageModel.document_id == document_id,
                DocumentModel.user_id == user_id,
            )
            .order_by(DocumentPageModel.page_number.asc())
        )
        result = await self._session.execute(stmt)
        return [_to_domain_page(model) for model in result.scalars().all()]

    async def mark_ready_with_chunks(
        self,
        document_id: UUID,
        page_count: int,
        chunks: list[DocumentChunk],
    ) -> None:
        await self._session.execute(
            delete(DocumentChunkModel).where(DocumentChunkModel.document_id == document_id)
        )

        chunk_models = [
            DocumentChunkModel(
                id=chunk.id,
                document_id=document_id,
                chunk_index=chunk.chunk_index,
                page_number=chunk.page_number,
                content=chunk.content,
                char_count=chunk.char_count,
                embedding=chunk.embedding,
            )
            for chunk in chunks
        ]
        self._session.add_all(chunk_models)

        await self._session.execute(
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                page_count=page_count,
                status=DocumentStatus.READY.value,
                error_message=None,
                updated_at=datetime.now(UTC),
            )
        )
        await self._session.commit()

    async def mark_failed(self, document_id: UUID, error_message: str) -> None:
        stmt = (
            update(DocumentModel)
            .where(DocumentModel.id == document_id)
            .values(
                status=DocumentStatus.FAILED.value,
                error_message=error_message,
                updated_at=datetime.now(UTC),
            )
        )
        await self._session.execute(stmt)
        await self._session.commit()

    async def delete(self, document_id: UUID, user_id: UUID) -> bool:
        stmt = (
            delete(DocumentModel)
            .where(DocumentModel.id == document_id, DocumentModel.user_id == user_id)
            .returning(DocumentModel.id)
        )
        result = await self._session.execute(stmt)
        deleted_id = result.scalar_one_or_none()
        await self._session.commit()
        return deleted_id is not None
