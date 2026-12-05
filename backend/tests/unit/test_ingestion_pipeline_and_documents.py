import io
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID, uuid4

import pymupdf as fitz
import pytest
from httpx import ASGITransport, AsyncClient

from app.application.pipeline.filters.clean import clean_page_markdown
from app.application.pipeline.ingestion_pipeline import build_ingestion_pipeline
from app.application.use_cases.documents import (
    DeleteDocumentUseCase,
    GetDocumentMarkdownUseCase,
    GetDocumentUseCase,
    RunIngestionPipelineUseCase,
    UploadDocumentUseCase,
)
from app.domain.entities.document import (
    Document,
    DocumentChunk,
    DocumentPage,
    DocumentStatus,
)
from app.domain.entities.user import User
from app.domain.exceptions import (
    AiProviderError,
    DocumentNotFoundError,
    DuplicateDocumentError,
    FileTooLargeError,
    InvalidPdfError,
)
from app.domain.value_objects.ingestion import ChunkDraft, PageMarkdown
from app.infrastructure.chunking.text_splitter import LangChainMarkdownChunker
from app.infrastructure.config.settings import Settings
from app.infrastructure.pdf.pymupdf_markdown_converter import PyMuPdfMarkdownConverter
from app.main import create_app
from app.presentation.dependencies import get_current_user, get_document_repository


class InMemoryByteStream:
    def __init__(self, data: bytes) -> None:
        self._buffer = io.BytesIO(data)

    async def read(self, size: int = -1) -> bytes:
        return self._buffer.read(size)


class InMemoryDocumentRepository:
    def __init__(self) -> None:
        self.documents: dict[UUID, Document] = {}
        self.pages_by_doc: dict[UUID, list[DocumentPage]] = {}
        self.chunks_by_doc: dict[UUID, list[DocumentChunk]] = {}

    async def get_by_id(self, document_id: UUID, user_id: UUID) -> Document | None:
        doc = self.documents.get(document_id)
        if doc is None or doc.user_id != user_id:
            return None
        return doc

    async def find_active_by_hash(self, user_id: UUID, file_hash: str) -> Document | None:
        for doc in self.documents.values():
            if (
                doc.user_id == user_id
                and doc.file_hash == file_hash
                and doc.status != DocumentStatus.FAILED
            ):
                return doc
        return None

    async def list_all(self, user_id: UUID) -> list[Document]:
        return [doc for doc in self.documents.values() if doc.user_id == user_id]

    async def create(self, document: Document) -> Document:
        self.documents[document.id] = document
        return document

    async def mark_processing(self, document_id: UUID) -> None:
        self.documents[document_id].status = DocumentStatus.PROCESSING

    async def save_pages(
        self,
        document_id: UUID,
        page_count: int,
        pages: list[DocumentPage],
    ) -> None:
        self.documents[document_id].page_count = page_count
        self.pages_by_doc[document_id] = sorted(pages, key=lambda page: page.page_number)

    async def list_pages(self, document_id: UUID, user_id: UUID) -> list[DocumentPage]:
        doc = self.documents.get(document_id)
        if doc is None or doc.user_id != user_id:
            return []
        return list(self.pages_by_doc.get(document_id, []))

    async def mark_ready_with_chunks(
        self,
        document_id: UUID,
        page_count: int,
        chunks: list[DocumentChunk],
    ) -> None:
        doc = self.documents[document_id]
        doc.page_count = page_count
        doc.status = DocumentStatus.READY
        doc.error_message = None
        self.chunks_by_doc[document_id] = chunks

    async def mark_failed(self, document_id: UUID, error_message: str) -> None:
        doc = self.documents[document_id]
        doc.status = DocumentStatus.FAILED
        doc.error_message = error_message

    async def delete(self, document_id: UUID, user_id: UUID) -> bool:
        doc = self.documents.get(document_id)
        if doc is None or doc.user_id != user_id:
            return False
        del self.documents[document_id]
        self.pages_by_doc.pop(document_id, None)
        self.chunks_by_doc.pop(document_id, None)
        return True


class FakePdfMarkdownConverter:
    def __init__(self, pages: list[PageMarkdown]) -> None:
        self._pages = pages

    async def convert_pages(self, _file_path: Path) -> list[PageMarkdown]:
        return self._pages


class FakeTextChunker:
    async def split_pages(self, pages: list[PageMarkdown]) -> list[ChunkDraft]:
        return [
            ChunkDraft(chunk_index=idx, page_number=page.page_number, content=page.markdown)
            for idx, page in enumerate(pages)
        ]


class FakeEmbeddingProvider:
    def __init__(self, dimensions: int = 768, should_fail: bool = False) -> None:
        self._dimensions = dimensions
        self._should_fail = should_fail

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if self._should_fail:
            raise AiProviderError("Simulated upstream embedding outage.")
        return [[0.01] * self._dimensions for _ in texts]

    async def embed_query(self, _query: str) -> list[float]:
        return [0.01] * self._dimensions


def test_clean_page_markdown_preserves_structure_and_repairs_artifacts() -> None:
    dirty = (
        "\n\n# Política de docu-\nmentación\x00   \n\n"
        "- Item uno  \n"
        "- Item dos\n\n\n"
        "| Campo | Valor |\n"
        "| --- | --- |\n"
        "| Días | 15 |\n\n"
        "```python\n"
        "keep_hyphen-\n"
        "inside_code = True\n"
        "```\n\n"
    )
    cleaned = clean_page_markdown(dirty)
    assert cleaned == (
        "# Política de documentación\n\n"
        "- Item uno\n"
        "- Item dos\n\n"
        "| Campo | Valor |\n"
        "| --- | --- |\n"
        "| Días | 15 |\n\n"
        "```python\n"
        "keep_hyphen-\n"
        "inside_code = True\n"
        "```"
    )


async def test_pymupdf_markdown_converter_extracts_structured_pages_and_validates_errors(
    tmp_path: Path,
) -> None:
    converter = PyMuPdfMarkdownConverter()

    valid_pdf = tmp_path / "handbook.pdf"
    with fitz.open() as doc:
        page_one = doc.new_page()
        page_one.insert_text((72, 72), "Manual Corporativo", fontsize=20)
        page_one.insert_text((72, 110), "Vacaciones anuales de 15 días hábiles.", fontsize=11)
        doc.new_page()
        page_three = doc.new_page()
        page_three.insert_text((72, 72), "Trabajo Remoto", fontsize=16)
        page_three.insert_text((72, 110), "Modalidad híbrida disponible.", fontsize=11)
        doc.save(valid_pdf)

    pages = await converter.convert_pages(valid_pdf)
    assert len(pages) == 3
    assert [page.page_number for page in pages] == [1, 2, 3]
    assert "Manual Corporativo" in pages[0].markdown
    assert pages[1].markdown == ""
    assert "Trabajo Remoto" in pages[2].markdown

    encrypted_pdf = tmp_path / "encrypted.pdf"
    with fitz.open() as doc:
        page = doc.new_page()
        page.insert_text((72, 72), "Confidential")
        doc.save(
            encrypted_pdf,
            encryption=fitz.PDF_ENCRYPT_AES_256,
            user_pw="secret",
            owner_pw="owner",
        )

    with pytest.raises(InvalidPdfError, match="Encrypted"):
        await converter.convert_pages(encrypted_pdf)

    corrupt_pdf = tmp_path / "corrupt.pdf"
    corrupt_pdf.write_bytes(b"%PDF-1.7 truncated-invalid-content")
    with pytest.raises(InvalidPdfError, match="corrupted"):
        await converter.convert_pages(corrupt_pdf)


async def test_markdown_chunker_preserves_page_numbers_and_propagates_headings() -> None:
    chunker = LangChainMarkdownChunker(chunk_size=140, chunk_overlap=20)
    long_section = (
        "# Manual\n\n"
        "## Vacaciones\n\n"
        "Los empleados tienen derecho a quince días hábiles de descanso remunerado al año. "
        "Las solicitudes deben enviarse con treinta días de anticipación al equipo de personas "
        "para coordinar reemplazos operativos sin afectar entregas.\n\n"
        "## Remoto\n\n"
        "Se permite trabajo remoto tres días por semana."
    )

    chunks = await chunker.split_pages([PageMarkdown(page_number=4, markdown=long_section)])

    assert len(chunks) >= 3
    assert all(chunk.page_number == 4 for chunk in chunks)
    assert [chunk.chunk_index for chunk in chunks] == list(range(len(chunks)))
    continuation_chunks = [c for c in chunks if "coordinar reemplazos" in c.content]
    assert len(continuation_chunks) == 1
    assert continuation_chunks[0].content.startswith("# Manual\n## Vacaciones\n\n")
    assert any("## Remoto" in chunk.content for chunk in chunks)


async def test_upload_rejects_non_pdf_mime_and_missing_magic_header(tmp_path: Path) -> None:
    repo = InMemoryDocumentRepository()
    use_case = UploadDocumentUseCase(repository=repo, temp_upload_dir=tmp_path)
    user_id = uuid4()

    with pytest.raises(InvalidPdfError):
        await use_case.execute(
            user_id=user_id,
            filename="notes.txt",
            content_type="text/plain",
            stream=InMemoryByteStream(b"%PDF-1.7 fake"),
        )

    with pytest.raises(InvalidPdfError):
        await use_case.execute(
            user_id=user_id,
            filename="spoofed.pdf",
            content_type="application/pdf",
            stream=InMemoryByteStream(b"NOT_A_PDF_HEADER"),
        )


async def test_upload_rejects_files_exceeding_max_size(tmp_path: Path) -> None:
    repo = InMemoryDocumentRepository()
    use_case = UploadDocumentUseCase(
        repository=repo,
        temp_upload_dir=tmp_path,
        max_upload_size_bytes=1024,
    )
    oversized = b"%PDF-1.7 " + (b"x" * 2048)

    with pytest.raises(FileTooLargeError):
        await use_case.execute(
            user_id=uuid4(),
            filename="huge.pdf",
            content_type="application/pdf",
            stream=InMemoryByteStream(oversized),
        )


async def test_upload_detects_sha256_duplicate_per_user_and_allows_retry_after_failed(
    tmp_path: Path,
) -> None:
    repo = InMemoryDocumentRepository()
    use_case = UploadDocumentUseCase(repository=repo, temp_upload_dir=tmp_path)
    user_a = uuid4()
    user_b = uuid4()
    pdf_bytes = b"%PDF-1.7 corporate handbook v1"

    first_job = await use_case.execute(
        user_id=user_a,
        filename="handbook.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(pdf_bytes),
    )
    assert first_job.document.status == DocumentStatus.PENDING

    with pytest.raises(DuplicateDocumentError):
        await use_case.execute(
            user_id=user_a,
            filename="handbook-copy.pdf",
            content_type="application/pdf",
            stream=InMemoryByteStream(pdf_bytes),
        )

    other_user_job = await use_case.execute(
        user_id=user_b,
        filename="handbook.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(pdf_bytes),
    )
    assert other_user_job.document.user_id == user_b

    await repo.mark_failed(first_job.document.id, "Temporary network outage")
    retry_job = await use_case.execute(
        user_id=user_a,
        filename="handbook.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(pdf_bytes),
    )
    assert retry_job.document.id != first_job.document.id


async def test_ingestion_pipeline_marks_scanned_pdf_without_text_as_failed(
    tmp_path: Path,
) -> None:
    repo = InMemoryDocumentRepository()
    user_id = uuid4()
    upload_uc = UploadDocumentUseCase(repository=repo, temp_upload_dir=tmp_path)
    job = await upload_uc.execute(
        user_id=user_id,
        filename="scanned.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(b"%PDF-1.7 scanned image bytes"),
    )

    pipeline = build_ingestion_pipeline(
        converter=FakePdfMarkdownConverter(
            pages=[
                PageMarkdown(page_number=1, markdown="   \n\t  "),
                PageMarkdown(page_number=2, markdown=""),
            ]
        ),
        chunker=FakeTextChunker(),
        embedding_provider=FakeEmbeddingProvider(),
        repository=repo,
    )
    run_uc = RunIngestionPipelineUseCase(repository=repo, pipeline=pipeline)
    await run_uc.execute(job.document.id, job.document.filename, job.temp_file_path)

    updated = await GetDocumentUseCase(repo).execute(job.document.id, user_id=user_id)
    assert updated.status == DocumentStatus.FAILED
    assert updated.error_message is not None
    assert "no extractable text" in updated.error_message
    assert not job.temp_file_path.exists()
    assert repo.pages_by_doc.get(job.document.id, []) == []


async def test_ingestion_pipeline_persists_markdown_pages_chunks_and_cleans_temp_file(
    tmp_path: Path,
) -> None:
    repo = InMemoryDocumentRepository()
    user_id = uuid4()
    upload_uc = UploadDocumentUseCase(repository=repo, temp_upload_dir=tmp_path)
    job = await upload_uc.execute(
        user_id=user_id,
        filename="policy.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(b"%PDF-1.7 valid pdf"),
    )

    pipeline = build_ingestion_pipeline(
        converter=FakePdfMarkdownConverter(
            pages=[
                PageMarkdown(page_number=1, markdown="   "),
                PageMarkdown(page_number=2, markdown="# Vacaciones \n\nVacaciones anua-\nles."),
                PageMarkdown(page_number=3, markdown="## Horario\n\n- Lunes a viernes"),
            ]
        ),
        chunker=FakeTextChunker(),
        embedding_provider=FakeEmbeddingProvider(dimensions=768),
        repository=repo,
        embedding_batch_size=1,
        expected_dimensions=768,
    )
    run_uc = RunIngestionPipelineUseCase(repository=repo, pipeline=pipeline)
    await run_uc.execute(job.document.id, job.document.filename, job.temp_file_path)

    updated = await GetDocumentUseCase(repo).execute(job.document.id, user_id=user_id)
    assert updated.status == DocumentStatus.READY
    assert updated.page_count == 3
    assert not job.temp_file_path.exists()

    markdown_result = await GetDocumentMarkdownUseCase(repo).execute(
        job.document.id, user_id=user_id
    )
    assert [page.page_number for page in markdown_result.pages] == [2, 3]
    assert markdown_result.pages[0].markdown_content == "# Vacaciones\n\nVacaciones anuales."
    assert markdown_result.pages[1].markdown_content == "## Horario\n\n- Lunes a viernes"
    assert markdown_result.render_combined_markdown() == (
        "<!-- page: 2 -->\n# Vacaciones\n\nVacaciones anuales.\n\n"
        "<!-- page: 3 -->\n## Horario\n\n- Lunes a viernes"
    )

    stored_chunks = repo.chunks_by_doc[job.document.id]
    assert len(stored_chunks) == 2
    assert stored_chunks[0].page_number == 2
    assert stored_chunks[0].content == "# Vacaciones\n\nVacaciones anuales."
    assert stored_chunks[1].page_number == 3


async def test_ingestion_pipeline_persists_markdown_pages_before_embedding_failure(
    tmp_path: Path,
) -> None:
    repo = InMemoryDocumentRepository()
    user_id = uuid4()
    upload_uc = UploadDocumentUseCase(repository=repo, temp_upload_dir=tmp_path)
    job = await upload_uc.execute(
        user_id=user_id,
        filename="resilient.pdf",
        content_type="application/pdf",
        stream=InMemoryByteStream(b"%PDF-1.7 valid pdf"),
    )

    pipeline = build_ingestion_pipeline(
        converter=FakePdfMarkdownConverter(
            pages=[PageMarkdown(page_number=1, markdown="# Guardado primero\n\nContenido útil.")]
        ),
        chunker=FakeTextChunker(),
        embedding_provider=FakeEmbeddingProvider(should_fail=True),
        repository=repo,
    )
    run_uc = RunIngestionPipelineUseCase(repository=repo, pipeline=pipeline)
    await run_uc.execute(job.document.id, job.document.filename, job.temp_file_path)

    updated = await GetDocumentUseCase(repo).execute(job.document.id, user_id=user_id)
    assert updated.status == DocumentStatus.FAILED
    assert updated.page_count == 1
    stored_pages = await repo.list_pages(job.document.id, user_id=user_id)
    assert len(stored_pages) == 1
    assert stored_pages[0].page_number == 1
    assert stored_pages[0].markdown_content == "# Guardado primero\n\nContenido útil."


async def test_document_markdown_and_delete_enforce_user_ownership() -> None:
    repo = InMemoryDocumentRepository()
    markdown_uc = GetDocumentMarkdownUseCase(repository=repo)
    with pytest.raises(DocumentNotFoundError):
        await markdown_uc.execute(uuid4(), user_id=uuid4())

    delete_uc = DeleteDocumentUseCase(repository=repo)
    with pytest.raises(DocumentNotFoundError):
        await delete_uc.execute(uuid4(), user_id=uuid4())


async def test_get_document_markdown_endpoint_returns_pages_and_combined_guide() -> None:
    repo = InMemoryDocumentRepository()
    now = datetime.now(UTC)
    owner = User(
        id=uuid4(),
        email="owner@company.com",
        full_name="Owner User",
        password_hash="scrypt$stub",
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    doc_id = uuid4()
    await repo.create(
        Document(
            id=doc_id,
            user_id=owner.id,
            filename="manual.pdf",
            file_hash="a" * 64,
            mime_type="application/pdf",
            file_size_bytes=512,
            page_count=2,
            status=DocumentStatus.READY,
            error_message=None,
            created_at=now,
            updated_at=now,
        )
    )
    await repo.save_pages(
        document_id=doc_id,
        page_count=2,
        pages=[
            DocumentPage(
                id=uuid4(),
                document_id=doc_id,
                page_number=1,
                markdown_content="# Intro\n\nWelcome.",
                char_count=17,
            ),
            DocumentPage(
                id=uuid4(),
                document_id=doc_id,
                page_number=2,
                markdown_content="## Rules\n\n- Follow policy",
                char_count=25,
            ),
        ],
    )

    app = create_app(Settings())
    app.dependency_overrides[get_current_user] = lambda: owner
    app.dependency_overrides[get_document_repository] = lambda: repo

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get(f"/api/v1/documents/{doc_id}/markdown")
        missing_response = await client.get(f"/api/v1/documents/{uuid4()}/markdown")

    assert response.status_code == 200
    body = response.json()
    assert body["document_id"] == str(doc_id)
    assert body["filename"] == "manual.pdf"
    assert body["page_count"] == 2
    assert [page["page_number"] for page in body["pages"]] == [1, 2]
    assert body["full_markdown"] == (
        "<!-- page: 1 -->\n# Intro\n\nWelcome.\n\n<!-- page: 2 -->\n## Rules\n\n- Follow policy"
    )
    assert missing_response.status_code == 404
    assert missing_response.json()["code"] == "DOCUMENT_NOT_FOUND"
