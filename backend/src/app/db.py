import os
from pathlib import Path

from dotenv import load_dotenv
import psycopg
from psycopg import Connection
from psycopg.rows import dict_row

PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env")


def connect() -> Connection:
    options = {"row_factory": dict_row, "options": "-c timezone=UTC"}
    connection_string = os.getenv("NAAPIT_DB_URL")
    if connection_string:
        if connection_string.startswith("postgresql+psycopg://"):
            connection_string = connection_string.replace(
                "postgresql+psycopg://", "postgresql://", 1
            )
        return psycopg.connect(connection_string, **options)

    return psycopg.connect(
        host=os.getenv("NAAPIT_DB_HOST", "127.0.0.1"),
        port=int(os.getenv("NAAPIT_DB_PORT", "5432")),
        dbname=os.getenv("NAAPIT_DB_NAME", "naapit"),
        user=os.getenv("NAAPIT_DB_USER", "postgres"),
        password=os.getenv("NAAPIT_DB_PASSWORD", ""),
        sslmode=os.getenv("NAAPIT_DB_SSLMODE", "prefer"),
        connect_timeout=int(os.getenv("NAAPIT_DB_CONNECT_TIMEOUT", "10")),
        **options,
    )


def sqlalchemy_url():
    from sqlalchemy.engine import URL
    from sqlalchemy.engine.url import make_url

    connection_string = os.getenv("NAAPIT_DB_URL")
    if connection_string:
        url = make_url(connection_string)
        if url.drivername in {"postgres", "postgresql"}:
            return url.set(drivername="postgresql+psycopg")
        if url.drivername == "postgresql+psycopg":
            return url
        raise RuntimeError("NAAPIT_DB_URL must use the PostgreSQL driver.")

    return URL.create(
        "postgresql+psycopg",
        username=os.getenv("NAAPIT_DB_USER", "postgres"),
        password=os.getenv("NAAPIT_DB_PASSWORD", ""),
        host=os.getenv("NAAPIT_DB_HOST", "127.0.0.1"),
        port=int(os.getenv("NAAPIT_DB_PORT", "5432")),
        database=os.getenv("NAAPIT_DB_NAME", "naapit"),
        query={
            "sslmode": os.getenv("NAAPIT_DB_SSLMODE", "prefer"),
            "connect_timeout": os.getenv("NAAPIT_DB_CONNECT_TIMEOUT", "10"),
        },
    )


def connection_dependency():
    connection = connect()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def one(cursor) -> dict:
    row = cursor.fetchone()
    if row is None:
        raise LookupError("Expected a database row.")
    return row
