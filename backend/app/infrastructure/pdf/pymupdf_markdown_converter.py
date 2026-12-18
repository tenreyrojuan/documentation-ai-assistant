import asyncio
from pathlib import Path
from typing import Any

import pymupdf as fitz
import pymupdf4llm

from app.domain.exceptions import InvalidPdfError
from app.domain.value_objects.ingestion import PageMarkdown


def _resolve_page_number(raw_chunk: dict[str, Any], fallback_page_number: int) -> int:
    metadata = raw_chunk.get("metadata")
    if isinstance(metadata, dict):
        raw_page = metadata.get("page_number")
        if isinstance(raw_page, int) and raw_page >= 1:
            return raw_page
    return fallback_page_number


def _convert_pages_sync(file_path: Path, max_pages: int) -> list[PageMarkdown]:
    try:
        with fitz.open(file_path) as pdf_document:
            if pdf_document.is_encrypted:
                raise InvalidPdfError("Encrypted or password-protected PDFs are not supported.")
            if pdf_document.page_count > max_pages:
                raise InvalidPdfError(
                    f"PDF exceeds the maximum supported length of {max_pages} pages."
                )
            raw_chunks = pymupdf4llm.to_markdown(
                pdf_document,
                page_chunks=True,
                show_progress=False,
                use_ocr=False,
            )
    except InvalidPdfError:
        raise
    except (fitz.FileDataError, RuntimeError, ValueError) as exc:
        raise InvalidPdfError("The uploaded PDF file is corrupted or unreadable.") from exc

    if not isinstance(raw_chunks, list):
        raise InvalidPdfError("PDF-to-Markdown converter returned an unexpected structure.")

    pages: list[PageMarkdown] = []
    for index, item in enumerate(raw_chunks, start=1):
        if not isinstance(item, dict):
            continue
        page_number = _resolve_page_number(item, fallback_page_number=index)
        markdown_text = str(item.get("text", ""))
        pages.append(PageMarkdown(page_number=page_number, markdown=markdown_text))
    return pages


class PyMuPdfMarkdownConverter:
    """Converts a PDF into page-indexed Markdown using pymupdf4llm inside a worker thread."""

    def __init__(self, max_pages: int = 200) -> None:
        self._max_pages = max_pages

    async def convert_pages(self, file_path: Path) -> list[PageMarkdown]:
        return await asyncio.to_thread(_convert_pages_sync, file_path, self._max_pages)
