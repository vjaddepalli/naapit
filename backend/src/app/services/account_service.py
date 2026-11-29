import bcrypt


def validate_password(password: str) -> None:
    byte_count = len(password.encode("utf-8"))
    if byte_count == 0 or byte_count > 72:
        raise ValueError("Password must be non-empty and at most 72 UTF-8 bytes.")


def hash_password(password: str) -> str:
    validate_password(password)
    return bcrypt.hashpw(
        password.encode("utf-8"), bcrypt.gensalt(rounds=12)
    ).decode("ascii")
