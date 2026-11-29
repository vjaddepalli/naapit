from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request

from ..dependencies import Db, owner
from ..schemas import ConfirmedDraft, EditOrder, PaymentDraft, StatusChange
from ..services import order_service

router = APIRouter(prefix="/api", tags=["orders"])


@router.post("/orders")
def create_order(draft: ConfirmedDraft, request: Request, connection: Db):
    return order_service.create_order(
        connection, owner(request, connection), draft
    )


@router.get("/orders")
def list_orders(
    request: Request,
    connection: Db,
    q: Annotated[str, Query(max_length=100)] = "",
    status: str | None = None,
    due_date: Annotated[date | None, Query(alias="dueDate")] = None,
    active: bool = False,
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
):
    return order_service.list_orders(
        connection,
        owner(request, connection),
        q,
        status,
        due_date,
        active,
        offset,
        limit,
    )


@router.get("/orders/{draft_id}")
def get_order(draft_id: UUID, request: Request, connection: Db):
    return order_service.get_order(
        connection, owner(request, connection), draft_id
    )


@router.put("/orders/{draft_id}")
def edit_order(
    draft_id: UUID, edit: EditOrder, request: Request, connection: Db
):
    return order_service.edit_order(
        connection, owner(request, connection), draft_id, edit
    )


@router.post("/orders/{draft_id}/status")
def change_status(
    draft_id: UUID, change: StatusChange, request: Request, connection: Db
):
    return order_service.change_status(
        connection, owner(request, connection), draft_id, change
    )


@router.get("/orders/{draft_id}/payments")
def get_payments(draft_id: UUID, request: Request, connection: Db):
    return order_service.get_payments(
        connection, owner(request, connection), draft_id
    )


@router.post("/orders/{draft_id}/payments")
def record_payment(
    draft_id: UUID, payment: PaymentDraft, request: Request, connection: Db
):
    return order_service.record_payment(
        connection, owner(request, connection), draft_id, payment
    )
