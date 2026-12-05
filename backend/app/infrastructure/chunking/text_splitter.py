import asyncio

from langchain_text_splitters import (
    Language,
    MarkdownHeaderTextSplitter,
    RecursiveCharacterTextSplitter,
)

from app.domain.value_objects.ingestion import ChunkDraft, PageMarkdown

_MARKDOWN_HEADERS: list[tuple[str, str]] = [
    ("#", "h1"),
    ("##", "h2"),
    ("###", "h3"),
    ("####", "h4"),
]


def _has_visible_characters(value: str) -> bool:
    return any(not char.isspace() for char in value)


def _format_heading_prefix(metadata: dict[str, object]) -> str:
    heading_lines = [
        f"{marker} {value}"
        for marker, key in _MARKDOWN_HEADERS
        if isinstance((value := metadata.get(key)), str) and value
    ]
    return "\n".join(heading_lines)


class LangChainMarkdownChunker:
    """Splits Markdown pages by heading structure and size while preserving exact page numbers."""

    def __init__(self, chunk_size: int = 1000, chunk_overlap: int = 200) -> None:
        self._chunk_size = chunk_size
        self._header_splitter = MarkdownHeaderTextSplitter(
            headers_to_split_on=_MARKDOWN_HEADERS,
            strip_headers=False,
        )
        self._markdown_splitter = RecursiveCharacterTextSplitter.from_language(
            language=Language.MARKDOWN,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )

    def _split_sync(self, pages: list[PageMarkdown]) -> list[ChunkDraft]:
        drafts: list[ChunkDraft] = []
        current_index = 0
        max_prefix_length = self._chunk_size // 2

        for page in pages:
            sections = self._header_splitter.split_text(page.markdown)
            for section in sections:
                heading_prefix = _format_heading_prefix(section.metadata)
                pieces = self._markdown_splitter.split_text(section.page_content)
                for piece_index, piece in enumerate(pieces):
                    if not _has_visible_characters(piece):
                        continue
                    content = (
                        f"{heading_prefix}\n\n{piece}"
                        if (
                            piece_index > 0
                            and heading_prefix
                            and not piece.startswith("#")
                            and len(heading_prefix) < max_prefix_length
                        )
                        else piece
                    )
                    drafts.append(
                        ChunkDraft(
                            chunk_index=current_index,
                            page_number=page.page_number,
                            content=content,
                        )
                    )
                    current_index += 1
        return drafts

    async def split_pages(self, pages: list[PageMarkdown]) -> list[ChunkDraft]:
        return await asyncio.to_thread(self._split_sync, pages)
