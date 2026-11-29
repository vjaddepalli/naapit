from psycopg import Connection

from ..errors import ApiError
from ..schemas import ShopOwnerCreate, ShopStatusChange
from .account_service import hash_password
from .serialization import json_value


def create_shop_owner(connection: Connection, request: ShopOwnerCreate) -> dict:
    email = request.owner_email.strip().lower()
    try:
        password_hash = hash_password(request.password.get_secret_value())
    except ValueError as error:
        raise ApiError(400, str(error)) from error

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM accounts WHERE LOWER(email)=%s",
            (email,),
        )
        if cursor.fetchone():
            raise ApiError(409, "An account with this email already exists.")
        cursor.execute(
            """INSERT INTO shops(name,language,setup_complete)
            VALUES (%s,%s,TRUE)
            RETURNING id,name,language,status,version,created_at""",
            (request.shop_name.strip(), request.language),
        )
        shop = cursor.fetchone()
        cursor.execute(
            """INSERT INTO accounts(email,password_hash,role,shop_id)
            VALUES (%s,%s,'OWNER',%s)""",
            (email, password_hash, shop["id"]),
        )
    return {
        "id": int(shop["id"]),
        "name": shop["name"],
        "email": email,
        "status": shop["status"],
        "version": int(shop["version"]),
        "createdAt": json_value(shop["created_at"]),
    }


def overview(connection: Connection) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE status='ACTIVE') AS active,
            COUNT(*) FILTER (WHERE status='SUSPENDED') AS suspended FROM shops"""
        )
        row = cursor.fetchone()
    return {key: int(row[key] or 0) for key in ("total", "active", "suspended")}


def list_shops(connection: Connection, query: str, offset: int) -> list[dict]:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT s.id,s.name,s.status,s.version,s.created_at,a.email
            FROM shops s LEFT JOIN accounts a ON a.shop_id=s.id
            WHERE STRPOS(LOWER(s.name),LOWER(%s))>0
            OR STRPOS(LOWER(a.email),LOWER(%s))>0
            ORDER BY s.id DESC LIMIT 100 OFFSET %s""",
            (query.strip(), query.strip(), offset),
        )
        rows = cursor.fetchall()
    return [
        {
            "id": int(row["id"]),
            "name": row["name"],
            "email": row["email"],
            "status": row["status"],
            "version": int(row["version"]),
            "createdAt": json_value(row["created_at"]),
        }
        for row in rows
    ]


def change_shop_status(
    connection: Connection, actor_id: int, shop_id: int, change: ShopStatusChange
) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT status,version FROM shops WHERE id=%s FOR UPDATE",
            (shop_id,),
        )
        old = cursor.fetchone()
        if not old:
            raise ApiError(404, "Shop not found.")
        if int(old["version"]) != change.version or old["status"] == change.status:
            raise ApiError(409, "Shop changed. Reload before making another change.")
        cursor.execute(
            "UPDATE shops SET status=%s,version=version+1 WHERE id=%s",
            (change.status, shop_id),
        )
        cursor.execute(
            """INSERT INTO admin_audit(actor_id,shop_id,action,reason)
            VALUES (%s,%s,%s,%s)""",
            (
                actor_id,
                shop_id,
                "SUSPEND" if change.status == "SUSPENDED" else "REACTIVATE",
                change.reason.strip(),
            ),
        )
    return {"status": change.status}


def audit_history(connection: Connection, before: int) -> list[dict]:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT h.id,a.email,s.id AS shop_id,s.name AS shop,h.action,h.reason,h.created_at
            FROM admin_audit h JOIN accounts a ON a.id=h.actor_id JOIN shops s ON s.id=h.shop_id
            WHERE (%s=0 OR h.id<%s) ORDER BY h.id DESC LIMIT 100""",
            (before, before),
        )
        rows = cursor.fetchall()
    return [
        {
            "id": int(row["id"]),
            "actor": row["email"],
            "shopId": int(row["shop_id"]),
            "shop": row["shop"],
            "action": row["action"],
            "reason": row["reason"],
            "createdAt": json_value(row["created_at"]),
        }
        for row in rows
    ]
