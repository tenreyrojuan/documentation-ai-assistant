from app.application.pipeline.base import IngestionPayload
from app.domain.ports.documents import DocumentRepository


class PersistenceFilter:
    """Stage 5: Persists chunks + vectors and transitions document status to READY."""

    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        await self._repository.mark_ready_with_chunks(
            document_id=payload.document_id,
            page_count=payload.total_pages,
            chunks=payload.persisted_chunks,
        )
        return payload
