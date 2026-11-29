from fastapi import APIRouter, Request

from ..dependencies import Db, owner
from ..schemas import ShopEdit
from ..services.shop_service import read_shop, update_shop

router = APIRouter(prefix="/api", tags=["shops"])


@router.get("/shop")
def get_shop(request: Request, connection: Db):
    return read_shop(connection, owner(request, connection))


@router.put("/shop")
def put_shop(edit: ShopEdit, request: Request, connection: Db):
    return update_shop(connection, owner(request, connection), edit)
