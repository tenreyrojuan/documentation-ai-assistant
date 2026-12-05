import asyncio
import re

from app.application.pipeline.base import IngestionPayload
from app.domain.exceptions import EmptyDocumentTextError
from app.domain.value_objects.ingestion import PageMarkdown

_HYPHENATED_LINE_BREAK_RE = re.compile(r"([^\W\d_])-\n([^\W\d_])")
_TRAILING_HORIZONTAL_SPACE_RE = re.compile(r"[ \t]+$", flags=re.MULTILINE)
_EXCESS_BLANK_LINES_RE = re.compile(r"\n{3,}")
_OUTER_NEWLINES_RE = re.compile(r"^\n+|\n+$")
_FENCE_MARKER_RE = re.compile(r"^[ \t]*(`{3,}|~{3,})")


def _has_visible_characters(value: str) -> bool:
    return any(not char.isspace() for char in value)


def _clean_prose_block(prose: str) -> str:
    without_trailing_spaces = _TRAILING_HORIZONTAL_SPACE_RE.sub("", prose)
    dehyphenated = _HYPHENATED_LINE_BREAK_RE.sub(r"\1\2", without_trailing_spaces)
    return _EXCESS_BLANK_LINES_RE.sub("\n\n", dehyphenated)


def clean_page_markdown(raw_markdown: str) -> str:
    without_nuls = raw_markdown.replace("\x00", "")
    unix_newlines = without_nuls.replace("\r\n", "\n").replace("\r", "\n")

    segments: list[str] = []
    prose_lines: list[str] = []
    fence_char: str | None = None
    fence_length = 0

    for line in unix_newlines.split("\n"):
        fence_match = _FENCE_MARKER_RE.match(line)
        if fence_char is None:
            if fence_match is not None:
                if prose_lines:
                    segments.append(_clean_prose_block("\n".join(prose_lines)))
                    prose_lines = []
                marker = fence_match.group(1)
                fence_char = marker[0]
                fence_length = len(marker)
                segments.append(line)
            else:
                prose_lines.append(line)
        else:
            segments.append(line)
            if fence_match is not None:
                marker = fence_match.group(1)
                if marker[0] == fence_char and len(marker) >= fence_length:
                    fence_char = None
                    fence_length = 0

    if prose_lines:
        segments.append(_clean_prose_block("\n".join(prose_lines)))

    return _OUTER_NEWLINES_RE.sub("", "\n".join(segments))


def _clean_pages_sync(pages: list[PageMarkdown]) -> list[PageMarkdown]:
    cleaned_pages: list[PageMarkdown] = []
    for page in pages:
        cleaned = clean_page_markdown(page.markdown)
        if _has_visible_characters(cleaned):
            cleaned_pages.append(PageMarkdown(page_number=page.page_number, markdown=cleaned))
    return cleaned_pages


class MarkdownCleaningFilter:
    """Stage 2: Normalizes Markdown artifacts while preserving headings, lists, tables, and code."""

    async def process(self, payload: IngestionPayload) -> IngestionPayload:
        cleaned_pages = await asyncio.to_thread(_clean_pages_sync, payload.pages)
        if not cleaned_pages:
            raise EmptyDocumentTextError(
                "The uploaded PDF contains no usable text after cleaning extraction artifacts."
            )
        payload.pages = cleaned_pages
        return payload
