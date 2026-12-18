class DomainError(Exception):
    """Base class for all business domain exceptions."""

    code: str = "DOMAIN_ERROR"

    def __init__(self, detail: str, code: str | None = None) -> None:
        super().__init__(detail)
        self.detail = detail
        if code is not None:
            self.code = code


class InvalidPdfError(DomainError):
    code = "INVALID_PDF_FILE"


class FileTooLargeError(DomainError):
    code = "FILE_TOO_LARGE"


class DuplicateDocumentError(DomainError):
    code = "DOCUMENT_ALREADY_EXISTS"


class DocumentLimitReachedError(DomainError):
    code = "DOCUMENT_LIMIT_REACHED"


class DocumentNotFoundError(DomainError):
    code = "DOCUMENT_NOT_FOUND"


class EmptyDocumentTextError(DomainError):
    code = "EMPTY_DOCUMENT_TEXT"


class ChatSessionNotFoundError(DomainError):
    code = "CHAT_SESSION_NOT_FOUND"


class EmailAlreadyRegisteredError(DomainError):
    code = "EMAIL_ALREADY_REGISTERED"


class InvalidCredentialsError(DomainError):
    code = "INVALID_CREDENTIALS"


class UnauthorizedError(DomainError):
    code = "UNAUTHORIZED"


class RateLimitExceededError(DomainError):
    code = "RATE_LIMIT_EXCEEDED"

    def __init__(self, detail: str, retry_after_seconds: int = 60) -> None:
        super().__init__(detail)
        self.retry_after_seconds = retry_after_seconds


class AiProviderError(DomainError):
    code = "AI_PROVIDER_ERROR"
