from pathlib import Path
from uuid import UUID, uuid4

import pymupdf as fitz
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, func, select

from app.infrastructure.config.settings import Settings
from app.infrastructure.database.models import (
    DocumentChunkModel,
    DocumentPageModel,
    UserModel,
)
from app.main import create_app
from app.presentation.dependencies import get_embedding_provider

_INTEGRATION_JWT_SECRET = "integration-test-signing-key-minimum-32-bytes"


class DeterministicEmbeddingProvider:
    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [[0.02] * 768 for _ in texts]

    async def embed_query(self, _query: str) -> list[float]:
        return [0.02] * 768


def _build_pdf_bytes(pages_text: list[str]) -> bytes:
    with fitz.open() as doc:
        for text in pages_text:
            page = doc.new_page()
            if text:
                page.insert_text((72, 72), text)
        return bytes(doc.tobytes())


async def _register_test_user(client: AsyncClient) -> tuple[UUID, dict[str, str]]:
    email = f"doc-test-{uuid4()}@example.com"
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Test User", "password": "SecurePassword123!"},
    )
    assert resp.status_code == 201
    data = resp.json()
    return UUID(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}


async def test_documents_lifecycle_isolation_and_cascade_delete_in_postgres(
    tmp_path: Path,
) -> None:
    settings = Settings(
        temp_upload_dir=tmp_path,
        chunk_size=200,
        chunk_overlap=30,
        jwt_secret_key=_INTEGRATION_JWT_SECRET,
    )
    if not settings.database_url:
        pytest.skip("DATABASE_URL is not configured for integration tests.")
    app = create_app(settings)
    app.dependency_overrides[get_embedding_provider] = lambda: DeterministicEmbeddingProvider()

    pdf_bytes = _build_pdf_bytes(
        [
            "Page one covers remote work guidelines and equipment stipend.",
            "Page two covers annual vacation leave of fifteen business days.",
        ]
    )

    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        unauth_resp = await client.get("/api/v1/documents")
        assert unauth_resp.status_code == 401
        assert "X-Request-ID" in unauth_resp.headers

        user_a_id, headers_a = await _register_test_user(client)
        user_b_id, headers_b = await _register_test_user(client)

        try:
            upload_resp = await client.post(
                "/api/v1/documents",
                headers=headers_a,
                files={"file": ("employee-guide.pdf", pdf_bytes, "application/pdf")},
            )
            assert upload_resp.status_code == 202
            doc_id = UUID(upload_resp.json()["id"])

            duplicate_resp = await client.post(
                "/api/v1/documents",
                headers=headers_a,
                files={"file": ("duplicate-copy.pdf", pdf_bytes, "application/pdf")},
            )
            assert duplicate_resp.status_code == 409
            assert duplicate_resp.json()["code"] == "DOCUMENT_ALREADY_EXISTS"

            other_user_get = await client.get(f"/api/v1/documents/{doc_id}", headers=headers_b)
            assert other_user_get.status_code == 404

            other_user_md = await client.get(
                f"/api/v1/documents/{doc_id}/markdown", headers=headers_b
            )
            assert other_user_md.status_code == 404

            detail_resp = await client.get(f"/api/v1/documents/{doc_id}", headers=headers_a)
            assert detail_resp.status_code == 200
            detail = detail_resp.json()
            assert detail["status"] == "READY"
            assert detail["page_count"] == 2

            markdown_resp = await client.get(
                f"/api/v1/documents/{doc_id}/markdown", headers=headers_a
            )
            assert markdown_resp.status_code == 200
            markdown_body = markdown_resp.json()
            assert markdown_body["page_count"] == 2
            assert [page["page_number"] for page in markdown_body["pages"]] == [1, 2]
            assert "<!-- page: 1 -->" in markdown_body["full_markdown"]
            assert "<!-- page: 2 -->" in markdown_body["full_markdown"]
            assert "remote work guidelines" in markdown_body["pages"][0]["markdown_content"]
            assert "annual vacation leave" in markdown_body["pages"][1]["markdown_content"]

            async with app.state.session_manager.session() as session:
                pages_before = await session.scalar(
                    select(func.count())
                    .select_from(DocumentPageModel)
                    .where(DocumentPageModel.document_id == doc_id)
                )
                assert pages_before == 2
                count_before = await session.scalar(
                    select(func.count())
                    .select_from(DocumentChunkModel)
                    .where(DocumentChunkModel.document_id == doc_id)
                )
                assert count_before is not None and count_before >= 2

            delete_resp = await client.delete(f"/api/v1/documents/{doc_id}", headers=headers_a)
            assert delete_resp.status_code == 204

            async with app.state.session_manager.session() as session:
                pages_after = await session.scalar(
                    select(func.count())
                    .select_from(DocumentPageModel)
                    .where(DocumentPageModel.document_id == doc_id)
                )
                assert pages_after == 0
                count_after = await session.scalar(
                    select(func.count())
                    .select_from(DocumentChunkModel)
                    .where(DocumentChunkModel.document_id == doc_id)
                )
                assert count_after == 0
        finally:
            async with app.state.session_manager.session() as session:
                await session.execute(
                    delete(UserModel).where(UserModel.id.in_([user_a_id, user_b_id]))
                )
                await session.commit()


async def test_scanned_pdf_without_text_transitions_to_failed_in_postgres(
    tmp_path: Path,
) -> None:
    settings = Settings(temp_upload_dir=tmp_path, jwt_secret_key=_INTEGRATION_JWT_SECRET)
    if not settings.database_url:
        pytest.skip("DATABASE_URL is not configured for integration tests.")
    app = create_app(settings)
    app.dependency_overrides[get_embedding_provider] = lambda: DeterministicEmbeddingProvider()

    blank_pdf_bytes = _build_pdf_bytes([""])

    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        user_id, headers = await _register_test_user(client)
        try:
            upload_resp = await client.post(
                "/api/v1/documents",
                headers=headers,
                files={"file": ("blank-scan.pdf", blank_pdf_bytes, "application/pdf")},
            )
            assert upload_resp.status_code == 202
            doc_id = upload_resp.json()["id"]

            detail_resp = await client.get(f"/api/v1/documents/{doc_id}", headers=headers)
            assert detail_resp.status_code == 200
            detail = detail_resp.json()
            assert detail["status"] == "FAILED"
            assert "no extractable text" in detail["error_message"]
        finally:
            async with app.state.session_manager.session() as session:
                await session.execute(delete(UserModel).where(UserModel.id == user_id))
                await session.commit()
