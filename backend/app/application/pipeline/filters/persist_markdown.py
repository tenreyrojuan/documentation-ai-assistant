from uuid import uuid4

from app.application.pipeline.base import IngestionPayload
from app.domain.entities.document import DocumentPage
from app.domain.ports.documents import DocumentRepository


class MarkdownPersistenceFilter:
    """Stage 3: Persists cleaned per-page Markdown with PDF page numbers before chunking."""

    def __init__(self, repository: DocumentRepository) -> None:
        self._repository = repository

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        persisted_pages = [
            DocumentPage(
                id=uuid4(),
                document_id=payload.document_id,
                page_number=page.page_number,
                markdown_content=page.markdown,
                char_count=len(page.markdown),
            )
            for page in payload.pages
        ]
        await self._repository.save_pages(
            document_id=payload.document_id,
            page_count=payload.total_pages,
            pages=persisted_pages,
        )
        payload.persisted_pages = persisted_pages
        return payload
