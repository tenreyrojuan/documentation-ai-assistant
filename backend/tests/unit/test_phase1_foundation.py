import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.domain.exceptions import DuplicateDocumentError
from app.infrastructure.config.settings import Settings
from app.main import create_app
from app.presentation.dependencies import get_health_checker


class StubHealthChecker:
    def __init__(self, healthy: bool) -> None:
        self._healthy = healthy

    async def check_connection(self) -> bool:
        return self._healthy


def test_settings_rejects_invalid_chunk_overlap() -> None:
    with pytest.raises(ValidationError):
        Settings(chunk_size=500, chunk_overlap=500)


async def test_health_endpoint_returns_ok_when_db_is_healthy() -> None:
    app = create_app(Settings())
    app.dependency_overrides[get_health_checker] = lambda: StubHealthChecker(healthy=True)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


async def test_health_endpoint_returns_503_when_db_is_unavailable() -> None:
    app = create_app(Settings())
    app.dependency_overrides[get_health_checker] = lambda: StubHealthChecker(healthy=False)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health")

    assert response.status_code == 503
    assert response.json() == {"status": "degraded", "database": "unavailable"}


async def test_domain_error_handler_maps_to_structured_http_response() -> None:
    app = create_app(Settings())

    @app.get("/api/v1/_test-duplicate")
    async def raise_duplicate() -> None:
        raise DuplicateDocumentError("File already indexed.")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/_test-duplicate")

    assert response.status_code == 409
    assert response.json() == {
        "code": "DOCUMENT_ALREADY_EXISTS",
        "detail": "File already indexed.",
    }
