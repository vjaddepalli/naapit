import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from .errors import ApiError
from .middleware import session_and_csrf, sessions
from .migrations import migrate
from .routers.admin import router as admin_router
from .routers.auth import router as auth_router
from .routers.orders import router as orders_router
from .routers.shops import router as shops_router
from .schemas import to_camel


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("NAAPIT_AUTO_MIGRATE", "true").lower() == "true":
        migrate()
    yield
    sessions.clear()


app = FastAPI(title="NaapIt API", lifespan=lifespan)


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, error: ApiError):
    body = {}
    if error.message:
        body["message"] = error.message
    if error.code:
        body["code"] = error.code
    return JSONResponse(body, status_code=error.status)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, error: RequestValidationError):
    fields = {}
    for item in error.errors():
        location = item.get("loc", ())
        if len(location) > 1 and isinstance(location[-1], str):
            name = to_camel(str(location[-1]))
            fields[name] = "Check this value."
    return JSONResponse(
        {"message": "Check the highlighted fields.", "fields": fields},
        status_code=400,
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_: Request, error: StarletteHTTPException):
    return JSONResponse(
        {"message": "Invalid order request."}, status_code=error.status_code
    )


@app.exception_handler(IntegrityError)
async def duplicate_handler(_: Request, __: IntegrityError):
    return JSONResponse(
        {"message": "Request conflicts with an existing record. Reload before retrying."},
        status_code=409,
    )


@app.middleware("http")
async def session_csrf_middleware(request: Request, call_next):
    return await session_and_csrf(request, call_next)


app.include_router(auth_router)
app.include_router(shops_router)
app.include_router(orders_router)
app.include_router(admin_router)
