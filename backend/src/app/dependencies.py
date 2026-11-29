from typing import Annotated

from fastapi import Depends, Request
from psycopg import Connection

from .db import connection_dependency
from .errors import ApiError


def get_db():
    yield from connection_dependency()


Db = Annotated[Connection, Depends(get_db)]


def actor(request: Request, connection: Connection) -> dict:
    email = request.state.session.get("email")
    if not email:
        raise ApiError(401, code="SIGN_IN_REQUIRED")
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT a.id,a.email,a.role,a.shop_id,a.enabled,s.status AS shop_status
            FROM accounts a LEFT JOIN shops s ON s.id=a.shop_id
            WHERE LOWER(a.email)=%s""",
            (email,),
        )
        account = cursor.fetchone()
    if not account or not account["enabled"]:
        request.state.session.pop("email", None)
        raise ApiError(401, code="SIGN_IN_REQUIRED")
    if (
        account["role"] not in {"OWNER", "ADMIN"}
        or request.state.session.get("role") != account["role"]
    ):
        request.state.session.pop("email", None)
        raise ApiError(401, code="SIGN_IN_REQUIRED")
    if account["shop_status"] == "SUSPENDED":
        raise ApiError(403, code="SHOP_SUSPENDED")
    return account


def owner(request: Request, connection: Connection) -> int:
    account = actor(request, connection)
    if account["role"] != "OWNER" or account["shop_id"] is None:
        raise ApiError(403, code="ACCESS_DENIED")
    if account["shop_status"] != "ACTIVE":
        raise ApiError(403, code="SHOP_SUSPENDED")
    return int(account["shop_id"])


def admin(request: Request, connection: Connection) -> int:
    account = actor(request, connection)
    if account["role"] != "ADMIN":
        raise ApiError(403, code="ACCESS_DENIED")
    return int(account["id"])
