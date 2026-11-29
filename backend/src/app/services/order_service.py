import re
from datetime import date
from decimal import Decimal
from uuid import UUID

from psycopg import Connection

from ..db import one
from ..errors import ApiError
from ..schemas import ConfirmedDraft, EditOrder, PaymentDraft, StatusChange
from .serialization import clean, json_value

STATUS_TRANSITIONS = {
    "RECEIVED": {"IN_PROGRESS", "CANCELLED"},
    "IN_PROGRESS": {"READY", "CANCELLED"},
    "READY": {"DELIVERED", "CANCELLED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
}


def order_data(row: dict) -> dict:
    return {
        "id": str(row["draft_id"]),
        "orderNumber": f"N-{row['shop_order_number']}",
        "customer": row["customer"],
        "garment": row["garment"],
        "bust": json_value(row["bust"]),
        "waist": json_value(row["waist"]),
        "shoulder": json_value(row["shoulder"]),
        "length": json_value(row["length"]),
        "advance": json_value(row["advance"]),
        "deliveryDate": json_value(row["delivery_date"]),
        "phone": row["phone"],
        "notes": row["notes"],
        "transcript": row["transcript"],
        "quotedPrice": json_value(row["quoted_price"]),
        "status": row["status"],
        "version": int(row["version"]),
        "totalPaid": json_value(row["paid_total"]),
    }


def payment_data(row: dict) -> dict:
    return {
        "id": int(row["id"]),
        "requestId": row["request_id"],
        "amount": json_value(row["amount"]),
        "kind": row["kind"],
        "method": row["method"],
        "note": row["note"],
        "recordedAt": json_value(row["recorded_at"]) if row["recorded_at"] else None,
    }


def find_order(
    connection: Connection, shop_id: int, draft_id: UUID, lock: bool = False
) -> dict:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT * FROM tailoring_orders WHERE shop_id=%s AND draft_id=%s"
            + (" FOR UPDATE" if lock else ""),
            (shop_id, draft_id),
        )
        row = cursor.fetchone()
    if not row:
        raise ApiError(404, "Order not found.")
    return row


def payment_history(connection: Connection, shop_id: int, draft_id: UUID) -> list[dict]:
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT * FROM order_payments WHERE shop_id=%s AND order_id=%s
            ORDER BY id FOR SHARE""",
            (shop_id, draft_id),
        )
        return [payment_data(row) for row in cursor.fetchall()]


def validate_quote(
    quote: Decimal | None, paid: Decimal, previous: Decimal | None = None
) -> None:
    if previous is not None and quote is None:
        raise ApiError(400, "An existing quote cannot be cleared.")
    if quote is not None and quote < paid:
        raise ApiError(400, "Quote cannot be below the amount already paid.")


def create_order(
    connection: Connection, shop_id: int, draft: ConfirmedDraft
) -> dict:
    if not draft.confirmed:
        raise ApiError(400, "Confirm the order before saving.")
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT next_order_number FROM shops WHERE id=%s AND status='ACTIVE' FOR UPDATE",
            (shop_id,),
        )
        next_number = one(cursor)["next_order_number"]
        cursor.execute(
            "SELECT * FROM tailoring_orders WHERE shop_id=%s AND draft_id=%s FOR UPDATE",
            (shop_id, draft.id),
        )
        existing = cursor.fetchone()
        if existing:
            return order_data(existing)
        validate_quote(draft.quoted_price, draft.advance)
        cursor.execute(
            """INSERT INTO tailoring_orders
            (shop_id,shop_order_number,draft_id,customer,garment,bust,waist,shoulder,length,
             advance,paid_total,delivery_date,phone,notes,transcript,quoted_price)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (
                shop_id,
                next_number,
                draft.id,
                draft.customer.strip(),
                draft.garment,
                draft.bust,
                draft.waist,
                draft.shoulder,
                draft.length,
                draft.advance,
                draft.advance,
                draft.delivery_date,
                clean(draft.phone),
                clean(draft.notes),
                draft.transcript,
                draft.quoted_price,
            ),
        )
        cursor.execute(
            "UPDATE shops SET next_order_number=next_order_number+1 WHERE id=%s",
            (shop_id,),
        )
        if draft.advance > 0:
            cursor.execute(
                """INSERT INTO order_payments
                (shop_id,order_id,request_id,amount,kind,method,note,recorded_at)
                VALUES (%s,%s,%s,%s,'ADVANCE','UNKNOWN','Advance recorded with order.',CURRENT_TIMESTAMP(6))""",
                (shop_id, draft.id, f"advance:{draft.id}", draft.advance),
            )
    return order_data(find_order(connection, shop_id, draft.id, lock=True))


def list_orders(
    connection: Connection,
    shop_id: int,
    q: str,
    status: str | None,
    due_date: date | None,
    active: bool,
    offset: int,
    limit: int,
) -> list[dict]:
    if status is not None and status not in {
        "RECEIVED", "IN_PROGRESS", "READY", "DELIVERED", "CANCELLED"
    }:
        raise ApiError(400, "Invalid order request.")
    query = q.strip().lower()
    phone = (
        re.sub(r"[^0-9]", "", query)
        if re.fullmatch(r"[+0-9 ()-]+", query)
        else ""
    )
    sql = "SELECT * FROM tailoring_orders WHERE shop_id=%s"
    params: list = [shop_id]
    if query:
        sql += """ AND (STRPOS(LOWER(customer),%s)>0
        OR STRPOS(LOWER(CONCAT('N-',shop_order_number)),%s)>0
        OR (%s<>'' AND STRPOS(REGEXP_REPLACE(phone,'[^0-9]','','g'),%s)>0))"""
        params.extend([query, query, phone, phone])
    if status:
        sql += " AND status=%s"
        params.append(status)
    if due_date:
        sql += " AND delivery_date=%s"
        params.append(due_date)
    if active:
        sql += " AND status NOT IN ('DELIVERED','CANCELLED')"
    sql += " ORDER BY delivery_date,shop_order_number LIMIT %s OFFSET %s"
    params.extend([limit, offset])
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return [order_data(row) for row in cursor.fetchall()]


def get_order(connection: Connection, shop_id: int, draft_id: UUID) -> dict:
    return order_data(find_order(connection, shop_id, draft_id))


def _same_edit(row: dict, edit: EditOrder) -> bool:
    return (
        row["customer"] == edit.customer.strip()
        and row["phone"] == clean(edit.phone)
        and row["notes"] == clean(edit.notes)
        and row["delivery_date"] == edit.delivery_date
        and row["bust"] == edit.bust
        and row["waist"] == edit.waist
        and row["shoulder"] == edit.shoulder
        and row["length"] == edit.length
        and row["quoted_price"] == edit.quoted_price
    )


def edit_order(
    connection: Connection, shop_id: int, draft_id: UUID, edit: EditOrder
) -> dict:
    row = find_order(connection, shop_id, draft_id, lock=True)
    if int(row["version"]) == edit.version + 1 and _same_edit(row, edit):
        return order_data(row)
    if int(row["version"]) != edit.version:
        raise ApiError(409, "Order changed. Reload before saving.")
    validate_quote(edit.quoted_price, row["paid_total"], row["quoted_price"])
    with connection.cursor() as cursor:
        cursor.execute(
            """UPDATE tailoring_orders SET customer=%s,phone=%s,bust=%s,waist=%s,
            shoulder=%s,length=%s,notes=%s,quoted_price=%s,delivery_date=%s,
            version=version+1,updated_at=CURRENT_TIMESTAMP(6)
            WHERE shop_id=%s AND draft_id=%s AND version=%s""",
            (
                edit.customer.strip(), clean(edit.phone), edit.bust, edit.waist,
                edit.shoulder, edit.length, clean(edit.notes), edit.quoted_price,
                edit.delivery_date, shop_id, draft_id, edit.version,
            ),
        )
    return order_data(find_order(connection, shop_id, draft_id, lock=True))


def change_status(
    connection: Connection, shop_id: int, draft_id: UUID, change: StatusChange
) -> dict:
    row = find_order(connection, shop_id, draft_id, lock=True)
    if int(row["version"]) == change.version + 1 and row["status"] == change.status:
        return order_data(row)
    if int(row["version"]) != change.version:
        raise ApiError(409, "Order changed. Reload before saving.")
    if change.status not in STATUS_TRANSITIONS[row["status"]]:
        raise ApiError(400, "Invalid order status transition.")
    with connection.cursor() as cursor:
        cursor.execute(
            """UPDATE tailoring_orders SET status=%s,version=version+1,
            updated_at=CURRENT_TIMESTAMP(6) WHERE shop_id=%s AND draft_id=%s AND version=%s""",
            (change.status, shop_id, draft_id, change.version),
        )
    return order_data(find_order(connection, shop_id, draft_id, lock=True))


def get_payments(
    connection: Connection, shop_id: int, draft_id: UUID
) -> list[dict]:
    find_order(connection, shop_id, draft_id)
    return payment_history(connection, shop_id, draft_id)


def record_payment(
    connection: Connection, shop_id: int, draft_id: UUID, payment: PaymentDraft
) -> dict:
    row = find_order(connection, shop_id, draft_id, lock=True)
    with connection.cursor() as cursor:
        cursor.execute(
            """SELECT * FROM order_payments WHERE shop_id=%s AND order_id=%s AND request_id=%s
            FOR UPDATE""",
            (shop_id, draft_id, str(payment.request_id)),
        )
        previous = cursor.fetchone()
    if previous:
        if (
            previous["amount"] != payment.amount
            or previous["method"] != payment.method
            or previous["note"] != clean(payment.note)
        ):
            raise ApiError(409, "Payment request ID already used with different details.")
        return {"order": order_data(row), "payments": payment_history(connection, shop_id, draft_id)}
    if row["status"] == "CANCELLED":
        raise ApiError(400, "Cannot collect payment on a cancelled order.")
    if row["quoted_price"] is None:
        raise ApiError(400, "Enter the quoted price before recording more payments.")
    if payment.amount > row["quoted_price"] - row["paid_total"]:
        raise ApiError(400, "Amount exceeds the current balance.")
    with connection.cursor() as cursor:
        cursor.execute(
            """INSERT INTO order_payments
            (shop_id,order_id,request_id,amount,kind,method,note,recorded_at)
            VALUES (%s,%s,%s,%s,'PAYMENT',%s,%s,CURRENT_TIMESTAMP(6))""",
            (
                shop_id, draft_id, str(payment.request_id), payment.amount,
                payment.method, clean(payment.note),
            ),
        )
        cursor.execute(
            """UPDATE tailoring_orders SET paid_total=paid_total+%s,version=version+1,
            updated_at=CURRENT_TIMESTAMP(6) WHERE shop_id=%s AND draft_id=%s""",
            (payment.amount, shop_id, draft_id),
        )
    new_order = find_order(connection, shop_id, draft_id, lock=True)
    return {
        "order": order_data(new_order),
        "payments": payment_history(connection, shop_id, draft_id),
    }
