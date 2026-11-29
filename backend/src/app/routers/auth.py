import secrets
import time
from urllib.parse import parse_qs

from fastapi import APIRouter, Request
from fastapi.responses import Response

from ..dependencies import Db, actor
from ..middleware import COOKIE_SECURE, SESSION_SECONDS, sessions
from ..services.auth_service import authenticate
from ..services.shop_service import read_shop

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/csrf")
def csrf(request: Request):
    token = request.state.session.get("csrf")
    if not token:
        token = secrets.token_urlsafe(32)
        request.state.session["csrf"] = token
    return {"headerName": "X-CSRF-TOKEN", "token": token}


@router.post("/login", status_code=204)
async def login(request: Request, connection: Db):
    form = parse_qs((await request.body()).decode("utf-8", errors="replace"))
    email = form.get("email", [""])[0].strip().lower()
    password = form.get("password", [""])[0]
    account = authenticate(connection, email, password)

    sessions.pop(request.state.session_id, None)
    session_id = secrets.token_urlsafe(32)
    session = {
        "email": account["email"],
        "role": account["role"],
        "expires": int(time.time()) + SESSION_SECONDS,
    }
    sessions[session_id] = session
    request.state.session_id = session_id
    request.state.session = session
    response = Response(status_code=204)
    response.set_cookie(
        "JSESSIONID",
        session_id,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )
    return response


@router.post("/logout", status_code=204)
def logout(request: Request):
    sessions.pop(request.state.session_id, None)
    response = Response(status_code=204)
    response.delete_cookie(
        "JSESSIONID",
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )
    return response


@router.get("/me")
def me(request: Request, connection: Db):
    account = actor(request, connection)
    shop = (
        read_shop(connection, int(account["shop_id"]))
        if account["shop_id"] is not None
        else None
    )
    return {
        "accountId": int(account["id"]),
        "email": account["email"],
        "role": account["role"],
        "shop": shop,
    }
