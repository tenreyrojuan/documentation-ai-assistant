from collections.abc import AsyncIterator
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Protocol
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.application.pipeline.ingestion_pipeline import build_ingestion_pipeline
from app.application.use_cases.auth import (
    AuthenticateTokenUseCase,
    LoginUserUseCase,
    RegisterUserUseCase,
)
from app.application.use_cases.chat import (
    CreateChatSessionUseCase,
    DeleteChatSessionUseCase,
    GetChatSessionDetailUseCase,
    ListChatSessionsUseCase,
    StreamRagAnswerUseCase,
)
from app.application.use_cases.documents import (
    DeleteDocumentUseCase,
    GetDocumentMarkdownUseCase,
    GetDocumentUseCase,
    ListDocumentsUseCase,
    RunIngestionPipelineUseCase,
    UploadDocumentUseCase,
)
from app.domain.entities.user import User
from app.domain.exceptions import UnauthorizedError
from app.domain.ports.auth import PasswordHasher, TokenService, UserRepository
from app.domain.ports.chat import ChatRepository, LlmProvider, VectorSearchPort
from app.domain.ports.documents import (
    DocumentRepository,
    EmbeddingProvider,
    PdfMarkdownConverter,
    TextChunker,
)
from app.domain.ports.health import DatabaseHealthPort
from app.infrastructure.ai.embedding_providers import create_embedding_provider
from app.infrastructure.ai.llm_providers import create_llm_provider
from app.infrastructure.chunking.text_splitter import LangChainMarkdownChunker
from app.infrastructure.config.settings import Settings
from app.infrastructure.database.health import PostgresHealthChecker
from app.infrastructure.database.repositories.chat_repository import PostgresChatRepository
from app.infrastructure.database.repositories.document_repository import (
    PostgresDocumentRepository,
)
from app.infrastructure.database.repositories.user_repository import PostgresUserRepository
from app.infrastructure.database.repositories.vector_search_repository import (
    PostgresVectorSearchRepository,
)
from app.infrastructure.database.session import DatabaseSessionManager
from app.infrastructure.pdf.pymupdf_markdown_converter import PyMuPdfMarkdownConverter
from app.infrastructure.security.jwt_service import JwtTokenService
from app.infrastructure.security.password_hasher import ScryptPasswordHasher
from app.presentation.rate_limit import SlidingWindowRateLimiter, extract_client_ip

_bearer_scheme = HTTPBearer(auto_error=False)


class BackgroundIngestionRunner(Protocol):
    async def __call__(
        self,
        document_id: UUID,
        filename: str,
        temp_file_path: Path,
    ) -> None: ...


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


def get_app_settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def get_session_manager(request: Request) -> DatabaseSessionManager:
    manager: DatabaseSessionManager = request.app.state.session_manager
    return manager


async def get_db_session(
    session_manager: Annotated[DatabaseSessionManager, Depends(get_session_manager)],
) -> AsyncIterator[AsyncSession]:
    async with session_manager.session() as session:
        yield session


def get_health_checker(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> DatabaseHealthPort:
    return PostgresHealthChecker(session=session)


def get_user_repository(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> UserRepository:
    return PostgresUserRepository(session=session)


def get_password_hasher() -> PasswordHasher:
    return ScryptPasswordHasher()


def get_token_service(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> TokenService:
    return JwtTokenService(
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.jwt_access_token_expire_minutes,
    )


def get_register_user_use_case(
    user_repository: Annotated[UserRepository, Depends(get_user_repository)],
    password_hasher: Annotated[PasswordHasher, Depends(get_password_hasher)],
    token_service: Annotated[TokenService, Depends(get_token_service)],
) -> RegisterUserUseCase:
    return RegisterUserUseCase(
        user_repository=user_repository,
        password_hasher=password_hasher,
        token_service=token_service,
    )


def get_login_user_use_case(
    user_repository: Annotated[UserRepository, Depends(get_user_repository)],
    password_hasher: Annotated[PasswordHasher, Depends(get_password_hasher)],
    token_service: Annotated[TokenService, Depends(get_token_service)],
) -> LoginUserUseCase:
    return LoginUserUseCase(
        user_repository=user_repository,
        password_hasher=password_hasher,
        token_service=token_service,
    )


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    user_repository: Annotated[UserRepository, Depends(get_user_repository)],
    token_service: Annotated[TokenService, Depends(get_token_service)],
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication token is required.")
    use_case = AuthenticateTokenUseCase(
        user_repository=user_repository,
        token_service=token_service,
    )
    return await use_case.execute(credentials.credentials)


def get_document_repository(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> DocumentRepository:
    return PostgresDocumentRepository(session=session)


def get_chat_repository(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> ChatRepository:
    return PostgresChatRepository(session=session)


def get_vector_search_port(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> VectorSearchPort:
    return PostgresVectorSearchRepository(session=session)


def enforce_auth_rate_limit(request: Request) -> None:
    limiter: SlidingWindowRateLimiter = request.app.state.auth_rate_limiter
    limiter.check(f"auth:{extract_client_ip(request)}")


def get_upload_rate_limiter(request: Request) -> SlidingWindowRateLimiter:
    limiter: SlidingWindowRateLimiter = request.app.state.upload_rate_limiter
    return limiter


def get_chat_rate_limiter(request: Request) -> SlidingWindowRateLimiter:
    limiter: SlidingWindowRateLimiter = request.app.state.chat_rate_limiter
    return limiter


def get_pdf_markdown_converter(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> PdfMarkdownConverter:
    return PyMuPdfMarkdownConverter(max_pages=settings.max_pdf_pages)


def get_text_chunker(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> TextChunker:
    return LangChainMarkdownChunker(
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )


def get_embedding_provider(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> EmbeddingProvider:
    return create_embedding_provider(settings)


def get_llm_provider(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> LlmProvider:
    return create_llm_provider(settings)


def get_upload_document_use_case(
    repository: Annotated[DocumentRepository, Depends(get_document_repository)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> UploadDocumentUseCase:
    return UploadDocumentUseCase(
        repository=repository,
        temp_upload_dir=settings.temp_upload_dir,
        max_upload_size_bytes=settings.max_upload_size_bytes,
        max_documents_per_user=settings.max_documents_per_user,
    )


def get_list_documents_use_case(
    repository: Annotated[DocumentRepository, Depends(get_document_repository)],
) -> ListDocumentsUseCase:
    return ListDocumentsUseCase(repository=repository)


def get_get_document_use_case(
    repository: Annotated[DocumentRepository, Depends(get_document_repository)],
) -> GetDocumentUseCase:
    return GetDocumentUseCase(repository=repository)


def get_document_markdown_use_case(
    repository: Annotated[DocumentRepository, Depends(get_document_repository)],
) -> GetDocumentMarkdownUseCase:
    return GetDocumentMarkdownUseCase(repository=repository)


def get_delete_document_use_case(
    repository: Annotated[DocumentRepository, Depends(get_document_repository)],
) -> DeleteDocumentUseCase:
    return DeleteDocumentUseCase(repository=repository)


def get_background_ingestion_runner(
    session_manager: Annotated[DatabaseSessionManager, Depends(get_session_manager)],
    converter: Annotated[PdfMarkdownConverter, Depends(get_pdf_markdown_converter)],
    chunker: Annotated[TextChunker, Depends(get_text_chunker)],
    embedding_provider: Annotated[EmbeddingProvider, Depends(get_embedding_provider)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> BackgroundIngestionRunner:
    async def _run(document_id: UUID, filename: str, temp_file_path: Path) -> None:
        async with session_manager.session() as bg_session:
            bg_repository = PostgresDocumentRepository(session=bg_session)
            pipeline = build_ingestion_pipeline(
                converter=converter,
                chunker=chunker,
                embedding_provider=embedding_provider,
                repository=bg_repository,
                embedding_batch_size=settings.embedding_batch_size,
                expected_dimensions=settings.embedding_dimensions,
                embedding_batch_delay_seconds=settings.embedding_batch_delay_seconds,
                max_chunks_per_document=settings.max_chunks_per_document,
            )
            use_case = RunIngestionPipelineUseCase(
                repository=bg_repository,
                pipeline=pipeline,
            )
            await use_case.execute(
                document_id=document_id,
                filename=filename,
                temp_file_path=temp_file_path,
            )

    return _run


def get_create_chat_session_use_case(
    repository: Annotated[ChatRepository, Depends(get_chat_repository)],
) -> CreateChatSessionUseCase:
    return CreateChatSessionUseCase(repository=repository)


def get_list_chat_sessions_use_case(
    repository: Annotated[ChatRepository, Depends(get_chat_repository)],
) -> ListChatSessionsUseCase:
    return ListChatSessionsUseCase(repository=repository)


def get_get_chat_session_detail_use_case(
    repository: Annotated[ChatRepository, Depends(get_chat_repository)],
) -> GetChatSessionDetailUseCase:
    return GetChatSessionDetailUseCase(repository=repository)


def get_delete_chat_session_use_case(
    repository: Annotated[ChatRepository, Depends(get_chat_repository)],
) -> DeleteChatSessionUseCase:
    return DeleteChatSessionUseCase(repository=repository)


def get_stream_rag_answer_use_case(
    chat_repository: Annotated[ChatRepository, Depends(get_chat_repository)],
    vector_search: Annotated[VectorSearchPort, Depends(get_vector_search_port)],
    embedding_provider: Annotated[EmbeddingProvider, Depends(get_embedding_provider)],
    llm_provider: Annotated[LlmProvider, Depends(get_llm_provider)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> StreamRagAnswerUseCase:
    return StreamRagAnswerUseCase(
        chat_repository=chat_repository,
        vector_search=vector_search,
        embedding_provider=embedding_provider,
        llm_provider=llm_provider,
        top_k=settings.rag_top_k,
        min_similarity=settings.rag_min_similarity_score,
    )
