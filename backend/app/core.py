"""Authentication, authorisation, rate limits, credits and request helpers."""
import hashlib
import json
import time
import uuid
from functools import wraps

from starlette.requests import Request
from starlette.responses import JSONResponse

from . import engine, llm, web
from .config import env
from .files import FileError
from .store import StoreError, db

PLAN_ORDER = ["free", "pro", "premium", "enterprise"]


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status, self.message = status, message


_hits: dict[str, list[float]] = {}


def throttle(key: str, limit: int, window: float):
    """In-memory sliding window. Suits one instance; use Redis before running several."""
    cut = time.monotonic() - window
    hits = [t for t in _hits.get(key, []) if t > cut]
    if len(hits) >= limit:
        raise ApiError(429, "Too many requests. Please wait a little and try again.")
    hits.append(time.monotonic())
    _hits[key] = hits
    if len(_hits) > 10000:
        _hits.clear()


def client_ip(request):
    # Take the entry appended by the trusted proxy (the last), never the client-supplied first one.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and env("TRUST_PROXY") == "1":
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


async def authenticate(request: Request):
    header = request.headers.get("authorization", "")
    if not header.startswith("Bearer "):
        return None
    token = header[7:]
    if token.startswith("vsn_"):
        if not request.url.path.startswith("/v1/"):
            raise ApiError(403, "API keys only work on /v1 endpoints")
        key = await db.one("v_api_keys", {"key_hash": hashlib.sha256(token.encode()).hexdigest()})
        user_id = key["user_id"] if key else None
    else:
        auth_user = await db.user_from_token(token)
        if auth_user and not (auth_user.get("email_confirmed_at") or auth_user.get("confirmed_at")):
            raise ApiError(403, "Please verify your email address first")
        user_id = auth_user["id"] if auth_user else None
    profile = await db.one("v_profiles", {"id": user_id}) if user_id else None
    if not profile:
        raise ApiError(401, "Your session has expired. Please sign in again.")
    if profile["status"] != "active":
        raise ApiError(403, "This account is suspended")
    return profile


def endpoint(auth="user", feature=None, plan="free"):
    """auth: 'none' | 'optional' | 'user' | 'admin'. Plan and role come from the database only."""
    def decorate(handler):
        @wraps(handler)
        async def wrapper(request: Request):
            try:
                user = None if auth == "none" else await authenticate(request)
                if auth in ("user", "admin") and not user:
                    raise ApiError(401, "Please sign in")
                if auth == "admin" and user["role"] != "admin":
                    raise ApiError(403, "Administrator access is required")
                if user:
                    limits = await engine.setting("limits", {})
                    throttle(user["id"], int(limits.get("requests_per_minute", 80)), 60)
                if feature and not (await engine.setting("features", {})).get(feature, True):
                    raise ApiError(403, "This feature is currently turned off")
                if user and PLAN_ORDER.index(user["plan"]) < PLAN_ORDER.index(plan) and user["role"] != "admin":
                    raise ApiError(403, f"This needs the {plan.title()} plan")
                if "id" in request.path_params:
                    valid_uuid(request.path_params["id"])
                result = await handler(request, user)
                return result if hasattr(result, "status_code") else JSONResponse(result)
            except ApiError as exc:
                return JSONResponse({"error": exc.message}, exc.status)
            except (llm.ModelError, web.WebError, FileError) as exc:
                return JSONResponse({"error": str(exc)}, 422 if isinstance(exc, FileError) else 502)
            except StoreError as exc:
                return JSONResponse({"error": str(exc)}, 503)
        return wrapper
    return decorate


def valid_uuid(value):
    try:
        return str(uuid.UUID(str(value)))
    except ValueError as exc:
        raise ApiError(404, "Not found") from exc


async def body(request, limit=200_000) -> dict:
    raw = bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > limit:
            raise ApiError(413, "Request is too large")
    try:
        data = json.loads(raw or b"{}")
    except ValueError as exc:
        raise ApiError(400, "Invalid JSON") from exc
    if not isinstance(data, dict):
        raise ApiError(400, "Expected a JSON object")
    return data


def text(data, key, maximum=8000, required=True):
    value = data.get(key, "")
    if not isinstance(value, str) or len(value) > maximum or (required and not value.strip()):
        raise ApiError(400, f"'{key}' is required and must be under {maximum} characters")
    return value.strip()


def id_list(data, key, maximum=5):
    value = data.get(key) or []
    if not isinstance(value, list) or len(value) > maximum:
        raise ApiError(400, f"'{key}' must be a list of at most {maximum}")
    return [valid_uuid(v) for v in value]


async def charge(user, amount, reason):
    if not await engine.spend_allowed(user):
        raise ApiError(429, "The daily spending limit has been reached")
    if await db.rpc("v_consume_credits", {"p_user": user["id"], "p_amount": amount, "p_reason": reason}) < 0:
        raise ApiError(402, "You are out of credits for this month")


async def refund(user_id, amount, reason):
    await db.rpc("v_refund_credits", {"p_user": user_id, "p_amount": amount, "p_reason": f"refund: {reason}"})


async def owned(table, row_id, user):
    row = await db.one(table, {"id": row_id, "user_id": user["id"]})
    if not row:
        raise ApiError(404, "Not found")
    return row
