import pytest
from httpx import ASGITransport, AsyncClient

from app.infrastructure.config.settings import Settings
from app.main import create_app


async def test_health_endpoint_connects_to_real_postgres() -> None:
    settings = Settings()
    if not settings.database_url:
        pytest.skip("DATABASE_URL is not configured for integration tests.")

    app = create_app(settings)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        response = await client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
