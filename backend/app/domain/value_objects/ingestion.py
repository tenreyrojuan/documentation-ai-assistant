from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class PageMarkdown:
    page_number: int
    markdown: str


@dataclass(frozen=True, slots=True)
class ChunkDraft:
    chunk_index: int
    page_number: int
    content: str
