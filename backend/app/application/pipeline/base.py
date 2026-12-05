from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol
from uuid import UUID

from app.domain.entities.document import DocumentChunk, DocumentPage
from app.domain.value_objects.ingestion import ChunkDraft, PageMarkdown


@dataclass(slots=True)
class IngestionPayload:
    document_id: UUID
    filename: str
    file_path: Path
    total_pages: int = 0
    pages: list[PageMarkdown] = field(default_factory=list)
    persisted_pages: list[DocumentPage] = field(default_factory=list)
    chunks: list[ChunkDraft] = field(default_factory=list)
    persisted_chunks: list[DocumentChunk] = field(default_factory=list)


class IngestionFilter(Protocol):
    """Single stage in the Pipes and Filters ingestion pipeline."""

    async def process(self, payload: IngestionPayload) -> IngestionPayload: ...


class IngestionPipeline:
    """Executes an ordered sequence of decoupled ingestion filters."""

    def __init__(self, filters: Sequence[IngestionFilter]) -> None:
        self._filters = list(filters)

    async def run(self, payload: IngestionPayload) -> IngestionPayload:
        current = payload
        for stage in self._filters:
            current = await stage.process(current)
        return current
