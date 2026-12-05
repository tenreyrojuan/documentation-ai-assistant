import json
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pymupdf as fitz
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.domain.entities.chat import MessageRole
from app.infrastructure.config.settings import Settings
from app.infrastructure.database.models import UserModel
from app.main import create_app
from app.presentation.dependencies import get_embedding_provider, get_llm_provider

_INTEGRATION_JWT_SECRET = "integration-test-signing-key-minimum-32-bytes"


class DirectionalEmbeddingProvider:
    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            if "vacaciones" in text.lower():
                vectors.append([1.0] + [0.0] * 767)
            else:
                vectors.append([0.0, 1.0] + [0.0] * 766)
        return vectors

    async def embed_query(self, query: str) -> list[float]:
        if "vacaciones" in query.lower():
            return [1.0] + [0.0] * 767
        return [0.0, 0.0, 1.0] + [0.0] * 765


class StubStreamingLlmProvider:
    async def stream_answer(
        self,
        system_prompt: str,
        conversation_history: list[tuple[MessageRole, str]],
        user_prompt: str,
    ) -> AsyncIterator[str]:
        _ = (system_prompt, conversation_history, user_prompt)
        yield "Tenés "
        yield "15 días hábiles [1]."


def _build_pdf_bytes(pages_text: list[str]) -> bytes:
    with fitz.open() as doc:
        for text in pages_text:
            page = doc.new_page()
            page.insert_text((72, 72), text)
        return bytes(doc.tobytes())


def _parse_sse_frames(raw_body: str) -> list[dict[str, Any]]:
    frames: list[dict[str, Any]] = []
    for block in raw_body.split("\n\n"):
        if block.startswith("data: "):
            frames.append(json.loads(block[6:]))
    return frames


async def test_end_to_end_rag_sse_auth_and_citation_survival_after_doc_delete(
    tmp_path: Path,
) -> None:
    settings = Settings(
        temp_upload_dir=tmp_path,
        rag_min_similarity_score=0.5,
        jwt_secret_key=_INTEGRATION_JWT_SECRET,
    )
    if not settings.database_url:
        pytest.skip("DATABASE_URL is not configured for integration tests.")
    app = create_app(settings)
    app.dependency_overrides[get_embedding_provider] = lambda: DirectionalEmbeddingProvider()
    app.dependency_overrides[get_llm_provider] = lambda: StubStreamingLlmProvider()

    pdf_bytes = _build_pdf_bytes(
        [
            "Introducción general a la compañía.",
            "Política de vacaciones: corresponden 15 días hábiles por año.",
        ]
    )

    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        reg_resp = await client.post(
            "/api/v1/auth/register",
            json={
                "email": f"chat-test-{uuid4()}@example.com",
                "full_name": "Chat Tester",
                "password": "StrongPassword123!",
            },
        )
        assert reg_resp.status_code == 201
        user_id = UUID(reg_resp.json()["user"]["id"])
        headers = {"Authorization": f"Bearer {reg_resp.json()['access_token']}"}

        try:
            me_resp = await client.get("/api/v1/auth/me", headers=headers)
            assert me_resp.status_code == 200
            assert me_resp.json()["full_name"] == "Chat Tester"

            upload_resp = await client.post(
                "/api/v1/documents",
                headers=headers,
                files={"file": ("manual-rrhh.pdf", pdf_bytes, "application/pdf")},
            )
            assert upload_resp.status_code == 202
            doc_id = upload_resp.json()["id"]

            session_resp = await client.post("/api/v1/chat/sessions", headers=headers)
            assert session_resp.status_code == 201
            session_id = session_resp.json()["id"]

            stream_resp = await client.post(
                f"/api/v1/chat/sessions/{session_id}/messages/stream",
                headers=headers,
                json={
                    "question": "¿Cuántos días de vacaciones corresponden?",
                    "document_ids": [doc_id],
                },
            )
            assert stream_resp.status_code == 200
            assert "text/event-stream" in stream_resp.headers["content-type"]

            events = _parse_sse_frames(stream_resp.text)
            assert events[0]["type"] == "citations"
            assert len(events[0]["citations"]) == 1
            assert events[0]["citations"][0]["filename"] == "manual-rrhh.pdf"
            assert events[0]["citations"][0]["page_number"] == 2

            token_contents = [ev["content"] for ev in events if ev["type"] == "token"]
            assert "".join(token_contents) == "Tenés 15 días hábiles [1]."
            assert events[-1]["type"] == "done"

            unrelated_resp = await client.post(
                f"/api/v1/chat/sessions/{session_id}/messages/stream",
                headers=headers,
                json={
                    "question": "¿Cuál es la clave del WiFi de invitados?",
                    "document_ids": [doc_id],
                },
            )
            unrelated_events = _parse_sse_frames(unrelated_resp.text)
            assert unrelated_events[0] == {"type": "citations", "citations": []}

            del_doc_resp = await client.delete(f"/api/v1/documents/{doc_id}", headers=headers)
            assert del_doc_resp.status_code == 204

            history_resp = await client.get(f"/api/v1/chat/sessions/{session_id}", headers=headers)
            assert history_resp.status_code == 200
            history = history_resp.json()
            assert len(history["messages"]) == 4
            first_assistant_msg = history["messages"][1]
            assert first_assistant_msg["citations"][0]["filename"] == "manual-rrhh.pdf"
            assert first_assistant_msg["citations"][0]["page_number"] == 2
        finally:
            async with app.state.session_manager.session() as session:
                await session.execute(delete(UserModel).where(UserModel.id == user_id))
                await session.commit()
