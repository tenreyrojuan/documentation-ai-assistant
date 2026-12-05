from uuid import uuid4

from app.application.pipeline.base import IngestionPayload
from app.domain.entities.document import DocumentChunk
from app.domain.exceptions import AiProviderError
from app.domain.ports.documents import EmbeddingProvider


class EmbeddingFilter:
    """Stage 4: Computes vector embeddings in batches and validates dimensionality."""

    def __init__(
        self,
        embedding_provider: EmbeddingProvider,
        batch_size: int = 32,
        expected_dimensions: int = 768,
    ) -> None:
        self._embedding_provider = embedding_provider
        self._batch_size = batch_size
        self._expected_dimensions = expected_dimensions

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        persisted_chunks: list[DocumentChunk] = []
        total = len(payload.chunks)

        for offset in range(0, total, self._batch_size):
            batch = payload.chunks[offset : offset + self._batch_size]
            texts = [item.content for item in batch]
            vectors = await self._embedding_provider.embed_texts(texts)

            if len(vectors) != len(batch):
                raise AiProviderError(
                    f"Embedding provider returned {len(vectors)} vectors for {len(batch)} chunks."
                )

            for draft, vector in zip(batch, vectors, strict=True):
                if len(vector) != self._expected_dimensions:
                    raise AiProviderError(
                        f"Expected {self._expected_dimensions}-d embedding, got {len(vector)}-d."
                    )
                persisted_chunks.append(
                    DocumentChunk(
                        id=uuid4(),
                        document_id=payload.document_id,
                        chunk_index=draft.chunk_index,
                        page_number=draft.page_number,
                        content=draft.content,
                        char_count=len(draft.content),
                        embedding=vector,
                    )
                )

        payload.persisted_chunks = persisted_chunks
        return payload
