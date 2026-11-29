from typing import Annotated

from fastapi import APIRouter, Query, Request

from ..dependencies import Db, admin
from ..schemas import ShopOwnerCreate, ShopStatusChange
from ..services import admin_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.post("/shops", status_code=201)
def create_shop(
    shop: ShopOwnerCreate,
    request: Request,
    connection: Db,
):
    admin(request, connection)
    return admin_service.create_shop_owner(connection, shop)


@router.get("/overview")
def admin_overview(request: Request, connection: Db):
    admin(request, connection)
    return admin_service.overview(connection)


@router.get("/shops")
def admin_shops(
    request: Request,
    connection: Db,
    q: Annotated[str, Query(max_length=100)] = "",
    offset: Annotated[int, Query(ge=0)] = 0,
):
    admin(request, connection)
    return admin_service.list_shops(connection, q, offset)


@router.post("/shops/{shop_id}/status")
def change_shop_status(
    shop_id: int,
    change: ShopStatusChange,
    request: Request,
    connection: Db,
):
    actor_id = admin(request, connection)
    return admin_service.change_shop_status(
        connection, actor_id, shop_id, change
    )


@router.get("/audit")
def admin_audit(
    request: Request,
    connection: Db,
    before: int = 0,
):
    admin(request, connection)
    return admin_service.audit_history(connection, before)
