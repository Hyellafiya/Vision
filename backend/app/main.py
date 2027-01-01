"""ASGI application. Handlers use Starlette's request/response types, which FastAPI is built on."""
import asyncio
from contextlib import asynccontextmanager

from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse
from starlette.routing import Route

from . import api_admin as admin
from . import api_chat as chat
from . import api_workspace as ws
from . import worker
from .config import env
from .store import db

try:
    from fastapi import FastAPI as Application
except ImportError:
    from starlette.applications import Starlette as Application


async def health(request):
    return JSONResponse({"status": "ok", "database_configured": db.configured})


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(worker.loop()) if env("RUN_WORKER", "1") == "1" else None
    yield
    if task:
        task.cancel()


def r(path, handler, *methods):
    return Route(path, handler, methods=list(methods or ["GET"]))


routes = [
    r("/health", health),
    r("/chat", chat.chat, "POST"),
    r("/conversations", chat.conversations),
    r("/conversations/{id}", chat.conversation, "GET", "POST", "DELETE"),
    r("/share/{token}", chat.shared),
    r("/compare", chat.compare, "GET", "POST"),
    r("/compare/{id}/prefer", chat.prefer, "POST"),
    r("/council", chat.council, "POST"),
    r("/jobs", chat.jobs, "GET", "POST"),
    r("/jobs/{id}", chat.job, "GET", "DELETE"),
    r("/export/{kind}/{id}/{format}", chat.export),
    r("/documents", ws.documents, "GET", "POST"),
    r("/documents/{id}", ws.document, "DELETE"),
    r("/library/search", ws.library_search),
    r("/collections", ws.collections, "GET", "POST"),
    r("/collections/{id}", ws.collection, "POST", "DELETE"),
    r("/bookmarks", ws.bookmarks, "GET", "POST"),
    r("/bookmarks/{id}", ws.bookmark, "DELETE"),
    r("/news", ws.news),
    r("/preferences", ws.preferences, "GET", "PUT"),
    r("/me", ws.me, "GET", "DELETE"),
    r("/models", ws.models),
    r("/graph", ws.graph, "GET", "POST", "DELETE"),
    r("/report", ws.report, "POST"),
    r("/billing/checkout", ws.checkout, "POST"),
    r("/billing/webhook", ws.paystack_webhook, "POST"),
    r("/keys", ws.api_keys, "GET", "POST"),
    r("/keys/{id}", ws.api_key, "DELETE"),
    r("/v1/answer", ws.public_answer, "POST"),
    r("/admin/analytics", admin.analytics),
    r("/admin/models", admin.admin_models, "GET", "POST"),
    r("/admin/providers", admin.admin_provider, "PUT"),
    r("/admin/users", admin.admin_users, "GET", "PATCH"),
    r("/admin/settings", admin.admin_settings, "GET", "PUT"),
    r("/admin/announce", admin.announce, "POST"),
]

app = Application(routes=routes, lifespan=lifespan, middleware=[Middleware(
    CORSMiddleware, allow_origins=[o.strip() for o in env("CORS_ORIGINS", "http://localhost:3000").split(",")],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["authorization", "content-type"])])
