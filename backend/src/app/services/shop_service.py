from psycopg import Connection

from ..errors import ApiError
from ..schemas import ShopEdit


def read_shop(connection: Connection, shop_id: int) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id,name,language,setup_complete,version FROM shops WHERE id=%s",
            (shop_id,),
        )
        row = cursor.fetchone()
    if not row:
        raise ApiError(404, "Shop not found.")
    return {
        "id": int(row["id"]),
        "name": row["name"],
        "language": row["language"],
        "setupComplete": bool(row["setup_complete"]),
        "version": int(row["version"]),
    }


def update_shop(connection: Connection, shop_id: int, edit: ShopEdit) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            """UPDATE shops SET name=%s,language=%s,setup_complete=TRUE,version=version+1
            WHERE id=%s AND version=%s AND status='ACTIVE'""",
            (edit.name.strip(), edit.language, shop_id, edit.version),
        )
        changed = cursor.rowcount
    if changed != 1:
        raise ApiError(409, "Shop changed. Reload settings.")
    return read_shop(connection, shop_id)
