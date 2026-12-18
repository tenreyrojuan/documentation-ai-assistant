import logging

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.domain.exceptions import (
    AiProviderError,
    ChatSessionNotFoundError,
    DocumentLimitReachedError,
    DocumentNotFoundError,
    DomainError,
    DuplicateDocumentError,
    EmailAlreadyRegisteredError,
    EmptyDocumentTextError,
    FileTooLargeError,
    InvalidCredentialsError,
    InvalidPdfError,
    RateLimitExceededError,
    UnauthorizedError,
)
from app.presentation.api.v1.schemas.common import ApiErrorResponse

logger = logging.getLogger(__name__)

DOMAIN_STATUS_MAP: dict[type[DomainError], int] = {
    InvalidPdfError: status.HTTP_400_BAD_REQUEST,
    EmptyDocumentTextError: status.HTTP_400_BAD_REQUEST,
    InvalidCredentialsError: status.HTTP_401_UNAUTHORIZED,
    UnauthorizedError: status.HTTP_401_UNAUTHORIZED,
    DocumentNotFoundError: status.HTTP_404_NOT_FOUND,
    ChatSessionNotFoundError: status.HTTP_404_NOT_FOUND,
    DuplicateDocumentError: status.HTTP_409_CONFLICT,
    DocumentLimitReachedError: status.HTTP_409_CONFLICT,
    EmailAlreadyRegisteredError: status.HTTP_409_CONFLICT,
    FileTooLargeError: status.HTTP_413_CONTENT_TOO_LARGE,
    RateLimitExceededError: status.HTTP_429_TOO_MANY_REQUESTS,
    AiProviderError: status.HTTP_502_BAD_GATEWAY,
}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def handle_domain_error(request: Request, exc: DomainError) -> JSONResponse:
        http_status = DOMAIN_STATUS_MAP.get(type(exc), status.HTTP_400_BAD_REQUEST)
        logger.warning(
            "Domain error handled",
            extra={
                "code": exc.code,
                "detail": exc.detail,
                "status_code": http_status,
                "method": request.method,
                "path": request.url.path,
            },
        )
        headers: dict[str, str] = {}
        if isinstance(exc, RateLimitExceededError):
            headers["Retry-After"] = str(exc.retry_after_seconds)
        payload = ApiErrorResponse(code=exc.code, detail=exc.detail)
        return JSONResponse(
            status_code=http_status,
            content=payload.model_dump(),
            headers=headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first_error = exc.errors()[0] if exc.errors() else {"msg": "Invalid request payload"}
        detail = str(first_error.get("msg", "Invalid request payload"))
        logger.warning(
            "Request validation error",
            extra={
                "code": "VALIDATION_ERROR",
                "detail": detail,
                "method": request.method,
                "path": request.url.path,
            },
        )
        payload = ApiErrorResponse(code="VALIDATION_ERROR", detail=detail)
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content=payload.model_dump(),
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: HTTPException) -> JSONResponse:
        logger.warning(
            "HTTP exception handled",
            extra={
                "code": "HTTP_ERROR",
                "detail": str(exc.detail),
                "status_code": exc.status_code,
                "method": request.method,
                "path": request.url.path,
            },
        )
        payload = ApiErrorResponse(code="HTTP_ERROR", detail=str(exc.detail))
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception(
            "Unhandled server exception",
            extra={
                "path": request.url.path,
                "method": request.method,
                "error_type": type(exc).__name__,
            },
        )
        payload = ApiErrorResponse(
            code="INTERNAL_ERROR",
            detail="An unexpected internal error occurred.",
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=payload.model_dump(),
        )
