from app.application.pipeline.base import IngestionPayload
from app.domain.exceptions import EmptyDocumentTextError
from app.domain.ports.documents import PdfMarkdownConverter


def _has_visible_characters(value: str) -> bool:
    return any(not char.isspace() for char in value)


class PdfToMarkdownFilter:
    """Stage 1: Converts a PDF into page-indexed Markdown and rejects scanned/empty PDFs."""

    def __init__(self, converter: PdfMarkdownConverter) -> None:
        self._converter = converter

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        pages = await self._converter.convert_pages(payload.file_path)
        if not pages or not any(_has_visible_characters(page.markdown) for page in pages):
            raise EmptyDocumentTextError(
                "The uploaded PDF contains no extractable text layer (scanned or empty document)."
            )
        payload.total_pages = len(pages)
        payload.pages = pages
        return payload
