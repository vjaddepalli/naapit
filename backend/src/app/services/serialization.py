from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import UUID


def clean(value: str | None) -> str:
    return (value or "").strip()


def json_value(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (date, datetime)):
        if isinstance(value, datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return value
