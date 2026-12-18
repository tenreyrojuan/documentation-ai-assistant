from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Validated application configuration injected via environment variables."""

    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(default="")

    ai_provider: Literal["gemini", "openai"] = Field(default="gemini")
    embedding_dimensions: int = Field(default=768, gt=0)

    gemini_api_key: str = Field(default="")
    gemini_embedding_model: str = Field(default="gemini-embedding-001")
    gemini_chat_model: str = Field(default="gemini-2.5-flash")

    openai_api_key: str = Field(default="")
    openai_base_url: str = Field(default="https://api.openai.com/v1")
    openai_embedding_model: str = Field(default="text-embedding-3-small")
    openai_chat_model: str = Field(default="gpt-4o-mini")

    max_upload_size_bytes: int = Field(default=20_971_520, gt=0)
    chunk_size: int = Field(default=1000, gt=100)
    chunk_overlap: int = Field(default=200, ge=0)
    embedding_batch_size: int = Field(default=32, gt=0)
    embedding_batch_delay_seconds: float = Field(default=0.5, ge=0.0)
    embedding_max_retries: int = Field(default=5, ge=0, le=10)
    embedding_retry_base_seconds: float = Field(default=2.0, gt=0.0)
    embedding_retry_max_seconds: float = Field(default=60.0, gt=0.0)
    rag_top_k: int = Field(default=6, gt=0)
    rag_min_similarity_score: float = Field(default=0.35, ge=0.0, le=1.0)
    temp_upload_dir: Path = Field(default=Path("/tmp/doc_ai_uploads"))
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = Field(default="INFO")

    jwt_secret_key: str = Field(default="")
    jwt_algorithm: str = Field(default="HS256")
    jwt_access_token_expire_minutes: int = Field(default=120, gt=0)

    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://localhost:3000"]
    )

    @model_validator(mode="after")
    def validate_chunk_bounds(self) -> "Settings":
        if self.chunk_overlap >= self.chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size")
        return self
