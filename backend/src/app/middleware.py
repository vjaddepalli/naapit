import asyncio
import os
import secrets
import time

from fastapi import Request
from fastapi.responses import JSONResponse

SESSION_SECONDS = 60 * 60
COOKIE_SECURE = os.getenv("NAAPIT_COOKIE_SECURE", "false").lower() == "true"
sessions: dict[str, dict] = {}
_login_windows: dict[str, list[int]] = {}
_login_lock = asyncio.Lock()


async def _check_login_rate(request: Request, call_next):
    client_ip = request.client.host if request.client else "unknown"
    now = int(time.time())
    async with _login_lock:
        for key in list(_login_windows):
            if now - _login_windows[key][0] >= 300:
                del _login_windows[key]
        window = _login_windows.get(client_ip)
        if window is None:
            if len(_login_windows) >= 4096:
                _login_windows.pop(next(iter(_login_windows)))
            window = [now, 0]
            _login_windows[client_ip] = window
        window[1] += 1
        if window[1] > 30:
            response = JSONResponse({"code": "TRY_LATER"}, status_code=429)
            response.headers["Retry-After"] = str(max(1, 300 - (now - window[0])))
            return response
    return await call_next(request)


async def session_and_csrf(request: Request, call_next):
    if not request.url.path.startswith("/api/"):
        return await call_next(request)

    now = int(time.time())
    session_id = request.cookies.get("JSESSIONID", "")
    session = sessions.get(session_id)
    if not session or session.get("expires", 0) <= now:
        session_id = secrets.token_urlsafe(32)
        session = {"expires": now + SESSION_SECONDS}
        sessions[session_id] = session
        is_new = True
        if len(sessions) % 128 == 0:
            for expired_id in [
                key for key, value in sessions.items() if value.get("expires", 0) <= now
            ]:
                sessions.pop(expired_id, None)
    else:
        session["expires"] = now + SESSION_SECONDS
        is_new = False
    request.state.session_id = session_id
    request.state.session = session

    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        token = session.get("csrf")
        if not token or not secrets.compare_digest(
            token, request.headers.get("X-CSRF-TOKEN", "")
        ):
            response = JSONResponse({"code": "CSRF_EXPIRED"}, status_code=403)
        elif request.method == "POST" and request.url.path == "/api/auth/login":
            response = await _check_login_rate(request, call_next)
        else:
            response = await call_next(request)
    elif request.method == "POST" and request.url.path == "/api/auth/login":
        response = await _check_login_rate(request, call_next)
    else:
        response = await call_next(request)

    response.headers["Cache-Control"] = "no-store"
    if is_new and "JSESSIONID" not in response.headers.get("set-cookie", ""):
        response.set_cookie(
            "JSESSIONID",
            session_id,
            httponly=True,
            secure=COOKIE_SECURE,
            samesite="lax",
            path="/",
        )
    return response
