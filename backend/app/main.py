from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.infrastructure.config.settings import Settings
from app.infrastructure.database.session import DatabaseSessionManager
from app.infrastructure.logging import configure_logging
from app.presentation.api.v1.routers.auth import router as auth_router
from app.presentation.api.v1.routers.chat import router as chat_router
from app.presentation.api.v1.routers.documents import router as documents_router
from app.presentation.api.v1.routers.health import router as health_router
from app.presentation.dependencies import get_settings
from app.presentation.error_handlers import register_exception_handlers
from app.presentation.middleware import request_observability_middleware


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    settings.temp_upload_dir.mkdir(parents=True, exist_ok=True)
    session_manager = DatabaseSessionManager(settings.database_url)
    app.state.session_manager = session_manager
    try:
        yield
    finally:
        await session_manager.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings if settings is not None else get_settings()
    configure_logging(resolved_settings.log_level)

    app = FastAPI(
        title="Internal Documentation RAG Assistant API",
        version="0.2.0",
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.middleware("http")(request_observability_middleware)

    register_exception_handlers(app)
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(auth_router, prefix="/api/v1")
    app.include_router(documents_router, prefix="/api/v1")
    app.include_router(chat_router, prefix="/api/v1")
    return app


app = create_app()
