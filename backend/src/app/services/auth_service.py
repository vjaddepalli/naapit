import bcrypt
from psycopg import Connection

from ..errors import ApiError


def authenticate(connection: Connection, email: str, password: str) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT a.email,a.password_hash,a.enabled,a.role,s.status AS shop_status
            FROM accounts a LEFT JOIN shops s ON s.id=a.shop_id
            WHERE LOWER(a.email)=%s""",
            (email,),
        )
        account = cursor.fetchone()
    valid = False
    if account and account["enabled"] and account["shop_status"] != "SUSPENDED":
        try:
            valid = bcrypt.checkpw(
                password.encode("utf-8"), account["password_hash"].encode("ascii")
            )
        except (ValueError, UnicodeEncodeError):
            valid = False
    if not valid:
        raise ApiError(401, code="INVALID_CREDENTIALS")
    return account
