"""Request-scoped credentials used only while processing one API request."""
from contextvars import ContextVar, Token

_api_key: ContextVar[str | None] = ContextVar("request_api_key", default=None)


def set_request_api_key(value: str) -> Token:
    """Set a temporary API key and return the token needed to restore context."""
    return _api_key.set(value.strip())


def reset_request_api_key(token: Token) -> None:
    """Restore the API-key context after the request finishes."""
    _api_key.reset(token)


def get_request_api_key() -> str | None:
    """Return the current request's key, if one was supplied."""
    return _api_key.get()
