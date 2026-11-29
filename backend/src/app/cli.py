import os
import re
import sys

from .db import connect
from .migrations import migrate
from .services.account_service import hash_password

EMAIL_PATTERN = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\Z")


def provision() -> None:
    email = os.getenv("NAAPIT_PROVISION_EMAIL", "").strip().lower()
    role = os.getenv("NAAPIT_PROVISION_ROLE", "OWNER")
    password = os.getenv("NAAPIT_PROVISION_PASSWORD", "")
    if (
        not EMAIL_PATTERN.fullmatch(email)
        or len(email) > 254
        or role not in {"OWNER", "ADMIN"}
    ):
        raise ValueError("Provide a valid email and OWNER/ADMIN role.")
    password_hash = hash_password(password)
    connection = connect()
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT COUNT(*) AS found FROM accounts WHERE LOWER(email)=%s",
                (email,),
            )
            if cursor.fetchone()["found"]:
                raise ValueError("Account already exists; no changes made.")
            shop_id = None
            if role == "OWNER":
                cursor.execute("INSERT INTO shops DEFAULT VALUES RETURNING id")
                shop_id = cursor.fetchone()["id"]
            cursor.execute(
                "INSERT INTO accounts(email,password_hash,role,shop_id) VALUES(%s,%s,%s,%s)",
                (email, password_hash, role, shop_id),
            )
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    print("Account provisioned. No password was printed.")


def main() -> None:
    if len(sys.argv) != 2 or sys.argv[1] not in {"migrate", "provision"}:
        raise SystemExit("Usage: python -m app.cli migrate|provision")
    migrate()
    if sys.argv[1] == "provision":
        provision()


if __name__ == "__main__":
    main()
