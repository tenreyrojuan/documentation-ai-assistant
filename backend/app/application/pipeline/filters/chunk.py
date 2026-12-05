from app.application.pipeline.base import IngestionPayload
from app.domain.exceptions import EmptyDocumentTextError
from app.domain.ports.documents import TextChunker


class ChunkingFilter:
    """Stage 3: Splits cleaned pages into overlapping chunks with exact page numbers."""

    def __init__(self, chunker: TextChunker) -> None:
        self._chunker = chunker

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        chunks = await self._chunker.split_pages(payload.pages)
        if not chunks:
            raise EmptyDocumentTextError("No text chunks could be generated from the uploaded PDF.")
        payload.chunks = chunks
        return payload
