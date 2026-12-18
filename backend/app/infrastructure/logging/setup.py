import logging
import sys
from contextvars import ContextVar
from typing import TextIO

request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)

_STANDARD_RECORD_ATTRS: frozenset[str] = frozenset(
    {
        "args",
        "asctime",
        "created",
        "exc_info",
        "exc_text",
        "filename",
        "funcName",
        "levelname",
        "levelno",
        "lineno",
        "module",
        "msecs",
        "message",
        "msg",
        "name",
        "pathname",
        "process",
        "processName",
        "relativeCreated",
        "stack_info",
        "taskName",
        "thread",
        "threadName",
    }
)

_SENSITIVE_KEY_FRAGMENTS: tuple[str, ...] = (
    "password",
    "secret",
    "token",
    "api_key",
    "authorization",
)


def _format_extra_value(key: str, value: object) -> str:
    lower_key = key.lower()
    if any(fragment in lower_key for fragment in _SENSITIVE_KEY_FRAGMENTS):
        return "[REDACTED]"
    text = str(value).replace("\n", "\\n")
    if " " in text or text == "":
        escaped = text.replace('"', '\\"')
        return f'"{escaped}"'
    return text


class StructuredKeyValueFormatter(logging.Formatter):
    """Renders standard log fields alongside structured extra={...} metadata."""

    def format(self, record: logging.LogRecord) -> str:
        timestamp = self.formatTime(record, datefmt="%Y-%m-%d %H:%M:%S")
        base_message = record.getMessage()

        context_pairs: list[str] = []
        current_request_id = request_id_var.get()
        if current_request_id and "request_id" not in record.__dict__:
            context_pairs.append(f"request_id={current_request_id}")

        for key, value in record.__dict__.items():
            if key in _STANDARD_RECORD_ATTRS or key.startswith("_"):
                continue
            context_pairs.append(f"{key}={_format_extra_value(key, value)}")

        line = f"{timestamp} | {record.levelname:<8} | {record.name} | {base_message}"
        if context_pairs:
            line = f"{line} | {' '.join(context_pairs)}"

        if record.exc_info:
            line = f"{line}\n{self.formatException(record.exc_info)}"
        elif record.stack_info:
            line = f"{line}\n{self.formatStack(record.stack_info)}"
        return line


class _AppStreamHandler(logging.StreamHandler[TextIO]):
    """Marker handler so configure_logging remains idempotent."""


def configure_logging(log_level: str = "INFO") -> None:
    level = getattr(logging, log_level.upper(), logging.INFO)
    app_logger = logging.getLogger("app")
    app_logger.setLevel(level)

    if not any(isinstance(handler, _AppStreamHandler) for handler in app_logger.handlers):
        handler = _AppStreamHandler(sys.stderr)
        handler.setFormatter(StructuredKeyValueFormatter())
        app_logger.addHandler(handler)

    # Keep propagation enabled only if a test runner (e.g. pytest caplog) captures root logs.
    root_handlers = logging.getLogger().handlers
    has_pytest_capture = any(
        type(handler).__name__ == "LogCaptureHandler" for handler in root_handlers
    )
    app_logger.propagate = has_pytest_capture
