from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.document import DocumentStatus
from app.domain.value_objects.rag import RetrievedChunk
from app.infrastructure.database.models import DocumentChunkModel, DocumentModel


class PostgresVectorSearchRepository:
    """Executes user-scoped cosine similarity queries over READY documents in pgvector."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def search_similar_chunks(
        self,
        user_id: UUID,
        query_embedding: list[float],
        top_k: int,
        min_similarity: float,
        document_ids: list[UUID] | None = None,
    ) -> list[RetrievedChunk]:
        if document_ids is not None and len(document_ids) == 0:
            return []

        distance_expr = DocumentChunkModel.embedding.cosine_distance(query_embedding)
        similarity_expr = (1.0 - distance_expr).label("similarity_score")

        stmt = (
            select(
                DocumentChunkModel.id,
                DocumentChunkModel.document_id,
                DocumentModel.filename,
                DocumentChunkModel.page_number,
                DocumentChunkModel.content,
                similarity_expr,
            )
            .join(DocumentModel, DocumentModel.id == DocumentChunkModel.document_id)
            .where(
                DocumentModel.user_id == user_id,
                DocumentModel.status == DocumentStatus.READY.value,
                (1.0 - distance_expr) >= min_similarity,
            )
            .order_by(distance_expr.asc())
            .limit(top_k)
        )

        if document_ids is not None:
            stmt = stmt.where(DocumentChunkModel.document_id.in_(document_ids))

        result = await self._session.execute(stmt)
        rows = result.all()

        return [
            RetrievedChunk(
                chunk_id=row.id,
                document_id=row.document_id,
                filename=row.filename,
                page_number=row.page_number,
                content=row.content,
                similarity_score=float(row.similarity_score),
            )
            for row in rows
        ]
