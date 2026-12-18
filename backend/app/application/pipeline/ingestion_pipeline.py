from app.application.pipeline.base import IngestionPipeline
from app.application.pipeline.filters.chunk import ChunkingFilter
from app.application.pipeline.filters.clean import MarkdownCleaningFilter
from app.application.pipeline.filters.convert import PdfToMarkdownFilter
from app.application.pipeline.filters.embed import EmbeddingFilter
from app.application.pipeline.filters.persist import PersistenceFilter
from app.application.pipeline.filters.persist_markdown import MarkdownPersistenceFilter
from app.domain.ports.documents import (
    DocumentRepository,
    EmbeddingProvider,
    PdfMarkdownConverter,
    TextChunker,
)


def build_ingestion_pipeline(
    converter: PdfMarkdownConverter,
    chunker: TextChunker,
    embedding_provider: EmbeddingProvider,
    repository: DocumentRepository,
    embedding_batch_size: int = 32,
    expected_dimensions: int = 768,
    embedding_batch_delay_seconds: float = 0.0,
    max_chunks_per_document: int = 400,
) -> IngestionPipeline:
    return IngestionPipeline(
        filters=[
            PdfToMarkdownFilter(converter=converter),
            MarkdownCleaningFilter(),
            MarkdownPersistenceFilter(repository=repository),
            ChunkingFilter(chunker=chunker, max_chunks=max_chunks_per_document),
            EmbeddingFilter(
                embedding_provider=embedding_provider,
                batch_size=embedding_batch_size,
                expected_dimensions=expected_dimensions,
                batch_delay_seconds=embedding_batch_delay_seconds,
            ),
            PersistenceFilter(repository=repository),
        ]
    )
