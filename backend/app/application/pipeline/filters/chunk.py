from app.application.pipeline.base import IngestionPayload
from app.domain.exceptions import EmptyDocumentTextError, InvalidPdfError
from app.domain.ports.documents import TextChunker


class ChunkingFilter:
    """Stage 3: Splits cleaned pages into overlapping chunks with exact page numbers."""

    def __init__(self, chunker: TextChunker, max_chunks: int = 400) -> None:
        self._chunker = chunker
        self._max_chunks = max_chunks

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        chunks = await self._chunker.split_pages(payload.pages)
        if not chunks:
            raise EmptyDocumentTextError("No text chunks could be generated from the uploaded PDF.")
        if len(chunks) > self._max_chunks:
            raise InvalidPdfError(
                f"Document produces {len(chunks)} text sections, exceeding the maximum of "
                f"{self._max_chunks}."
            )
        payload.chunks = chunks
        return payload
