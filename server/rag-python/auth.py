import hmac


def is_valid_secret(provided, expected):
    """Constant-time comparison for the server-to-server RAG secret."""
    if not isinstance(provided, str) or not isinstance(expected, str):
        return False
    if not provided or not expected:
        return False
    try:
        return hmac.compare_digest(provided, expected)
    except TypeError:
        return False
