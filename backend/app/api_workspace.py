"""Documents, library, news, personalisation, dashboard, billing, developer API."""
import hashlib
import hmac
import json
import secrets
import uuid

from . import engine, files, llm, web
from .config import env, httpx
from .core import ApiError, body, charge, endpoint, owned, refund, text, valid_uuid
from .router import MODES
from .store import db

NEWS = ["technology", "business", "science", "education", "world affairs", "politics", "sports",
        "research", "innovation"]
DOC_COLUMNS = "id,name,kind,size,created_at"


@endpoint()
async def documents(request, user):
    uid = user["id"]
    if request.method == "GET":
        return await db.select("documents", {"user_id": uid}, order="-created_at", columns=DOC_COLUMNS)
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > files.MAX_BYTES + 100_000:
        raise ApiError(413, "Files must be 10 MB or smaller")
    upload = (await request.form(max_files=1, max_fields=2)).get("file")
    if not hasattr(upload, "read"):
        raise ApiError(400, "Choose a file")
    cap = {"free": 20, "pro": 200, "premium": 1000, "enterprise": 10000}[user["plan"]]
    if len(await db.select("documents", {"user_id": uid}, limit=cap, columns="id")) >= cap:
        raise ApiError(402, "Your document limit is reached")
    if getattr(upload, "size", None) is not None and upload.size > files.MAX_BYTES:
        raise ApiError(413, "Files must be 10 MB or smaller")
    data, name = await upload.read(files.MAX_BYTES + 1), files.safe_name(upload.filename or "file")
    kind = files.check(name, data)
    charged = kind in ("audio", "video")
    if charged:
        await charge(user, 5, "transcription")
    try:
        if kind == "audio":
            content = await engine.transcribe(name, data)
        elif kind == "video":
            frames = files.video_frames(data)
            try:
                transcript = await engine.transcribe(name, data)
            except llm.ModelError:
                transcript = ""
            if not frames and not transcript:
                raise llm.ModelError("Video analysis needs ffmpeg for frame sampling or a configured transcription provider", False)
            content = json.dumps({"transcript": transcript, "frames": frames})
        elif kind == "image":
            content = json.dumps({"image": files.data_url(name, data), "ocr_text": files.ocr_image(data)})
        else:
            content = files.extract(kind, data)
    except Exception:
        if charged:
            await refund(uid, 5, "transcription")
        raise
    doc_id = str(uuid.uuid4())
    path = f"{uid}/{doc_id}/{name}"
    try:
        await db.upload(path, data, upload.content_type or "application/octet-stream")
        doc = await db.insert("documents", {"id": doc_id, "user_id": uid, "name": name, "kind": kind,
                                            "size": len(data), "storage_path": path, "text_content": content})
    except Exception:
        await db.remove_files([path])
        if charged:
            await refund(uid, 5, "transcription")
        raise
    indexed = False
    if kind != "image":
        pieces = files.chunks(content)
        try:
            vectors = await engine.embed(pieces)
            if vectors:
                await db.insert("document_chunks", [
                    {"document_id": doc_id, "user_id": uid, "content": c, "embedding": json.dumps(v)}
                    for c, v in zip(pieces, vectors)])
                indexed = True
        except Exception:  # the file itself is saved; search falls back to keywords
            indexed = False
    return {**{k: doc[k] for k in DOC_COLUMNS.split(",")}, "vector_indexed": indexed}


@endpoint()
async def document(request, user):
    doc = await owned("documents", request.path_params["id"], user)
    if doc["storage_path"]:
        await db.remove_files([doc["storage_path"]])
    await db.delete("documents", {"id": doc["id"]})
    return {"ok": True}


@endpoint()
async def library_search(request, user):
    query = request.query_params.get("q", "")[:300].strip()
    if not query:
        return {"method": "none", "results": []}
    names = {d["id"]: d["name"] for d in await db.select("documents", {"user_id": user["id"]}, columns="id,name")}
    vectors = await engine.embed([query])
    if vectors:
        rows = await db.rpc("match_chunks", {"p_user": user["id"], "p_embedding": json.dumps(vectors[0])})
        return {"method": "semantic", "results": [{"document_id": r["document_id"], "name": names.get(r["document_id"]),
                                                   "excerpt": r["content"][:400]} for r in rows]}
    results = []
    for doc in await db.select("documents", {"user_id": user["id"], "kind": ("neq", "image")}):
        at = doc["text_content"].lower().find(query.lower())
        if at >= 0:
            results.append({"document_id": doc["id"], "name": doc["name"],
                            "excerpt": doc["text_content"][max(0, at - 150):at + 250]})
    return {"method": "keyword", "results": results[:10]}


@endpoint()
async def collections(request, user):
    if request.method == "POST":
        name = text(await body(request), "name", 120)
        return await db.insert("collections", {"user_id": user["id"], "name": name})
    return await db.select("collections", {"user_id": user["id"]}, order="-created_at")


@endpoint()
async def collection(request, user):
    row = await owned("collections", request.path_params["id"], user)
    if request.method == "DELETE":
        await db.delete("collections", {"id": row["id"]})
        return {"ok": True}
    token = None if row["share_token"] else secrets.token_urlsafe(24)
    await db.update("collections", {"id": row["id"]}, {"share_token": token})
    return {"share_token": token}


@endpoint()
async def bookmarks(request, user):
    if request.method == "GET":
        return await db.select("bookmarks", {"user_id": user["id"]}, order="-created_at")
    data = await body(request)
    kind = data.get("kind", "note")
    if kind not in ("answer", "source", "note"):
        raise ApiError(400, "Unknown bookmark type")
    url = text(data, "url", 2000, required=False) or None
    if url and not url.startswith(("http://", "https://")):
        raise ApiError(400, "Links must start with http or https")
    collection_id = None
    if data.get("collection_id"):
        collection_id = (await owned("collections", valid_uuid(data["collection_id"]), user))["id"]
    return await db.insert("bookmarks", {"user_id": user["id"], "collection_id": collection_id, "kind": kind,
                                         "title": text(data, "title", 200), "url": url,
                                         "content": text(data, "content", 50000, required=False)})


@endpoint()
async def bookmark(request, user):
    await owned("bookmarks", request.path_params["id"], user)
    await db.delete("bookmarks", {"id": request.path_params["id"]})
    return {"ok": True}


_news_cache: dict = {}


@endpoint(auth="optional", feature="news")
async def news(request, user):
    topic = (request.query_params.get("q") or request.query_params.get("category") or "technology")[:200]
    if not user and topic not in NEWS:
        raise ApiError(401, "Sign in to search news topics")
    source = request.query_params.get("source", "")[:100]
    key = (topic.lower(), source)
    cached = _news_cache.get(key)
    if cached and (engine.now() - cached[0]).total_seconds() < 600:
        return cached[1]
    found, _ = await web.search(f"latest {topic} news", days=7, news=True, limit=10,
                                domains=[source] if source else None)
    result = {"categories": NEWS, "fetched_at": engine.now().isoformat(), "articles": found}
    if len(_news_cache) > 500:
        _news_cache.clear()
    _news_cache[key] = (engine.now(), result)
    return result


@endpoint()
async def preferences(request, user):
    fields = {"response_style": 500, "language": 60, "default_mode": 30, "default_model": 200,
              "research_preferences": 1000, "memory": 4000}
    if request.method == "PUT":
        data = await body(request)
        patch = {k: text(data, k, n, required=False) for k, n in fields.items() if k in data}
        if "memory_enabled" in data:
            patch["memory_enabled"] = bool(data["memory_enabled"])
        if "display_name" in data:
            await db.update("profiles", {"id": user["id"]}, {"display_name": text(data, "display_name", 80, False)})
        if patch:
            await db.update("user_preferences", {"user_id": user["id"]}, patch)
    return await db.one("user_preferences", {"user_id": user["id"]})


@endpoint()
async def me(request, user):
    uid = {"user_id": user["id"]}
    if request.method == "DELETE":
        if (await body(request)).get("confirm") != user["email"]:
            raise ApiError(400, "Type your email address to confirm deletion")
        paths = [d["storage_path"] for d in await db.select("documents", uid, limit=10000) if d["storage_path"]]
        await db.remove_files(paths)
        await db.delete_auth_user(user["id"])  # cascades to every table
        return {"ok": True}
    usage = await db.select("model_usage", uid, order="-created_at", limit=500)
    by_model = {}
    for row in usage:
        by_model[row["model_id"]] = by_model.get(row["model_id"], 0) + 1
    personal = await db.select("notifications", {"user_id": user["id"]}, order="-created_at", limit=10)
    global_notes = await db.select("notifications", {"user_id": None}, order="-created_at", limit=10)
    notifications = sorted(personal + global_notes, key=lambda n: n.get("created_at", ""), reverse=True)[:10]
    return {"profile": user, "model_usage": by_model,
            "recent": await db.select("conversations", uid, order="-updated_at", limit=6),
            "research": await db.select("research_jobs", uid, order="-created_at", limit=5,
                                        columns="id,question,status"),
            "transactions": await db.select("credit_transactions", uid, order="-created_at", limit=30),
            "subscription": await db.one("subscriptions", uid), "notifications": notifications}


@endpoint(auth="optional")
async def models(request, user):
    usable, _ = await engine.registry()
    overrides = await engine.setting("mode_overrides", {})
    mode_config = {}
    for key, (task, needs_search, credits) in MODES.items():
        override = overrides.get(key, {}) if isinstance(overrides, dict) else {}
        if not isinstance(override, dict):
            override = {}
        mode_config[key] = {"enabled": override.get("enabled", True),
                            "credits": override.get("credits", credits),
                            "label": override.get("label", key.replace("_", " ").title())}
    return {"models": [{k: m[k] for k in ("id", "provider", "tier", "capabilities")}
                       for m in usable if m["enabled"]] if user else [],
            "modes": mode_config,
            "configured": {"models": bool(usable), "search": bool(env("TAVILY_API_KEY")),
                           "payments": bool(env("PAYSTACK_SECRET_KEY"))}}


@endpoint()
async def graph(request, user):
    uid = user["id"]
    if request.method == "POST":
        conversation = await owned("conversations", valid_uuid(text(await body(request), "conversation_id", 40)), user)
        messages = await db.select("messages", {"conversation_id": conversation["id"], "role": "assistant"})
        await charge(user, 2, "knowledge graph")
        try:
            triples = await engine.extract_graph(uid, "\n".join(m["content"] for m in messages))
        except llm.ModelError:
            await refund(uid, 2, "knowledge graph")
            raise
        if triples:
            await db.insert("kg_relations", [{"user_id": uid, **t} for t in
                            {tuple(t.values()): t for t in triples}.values()], upsert=True,
                            on_conflict="user_id,subject,relation,object")
    if request.method == "DELETE":
        await db.delete("kg_relations", {"user_id": uid})
    return await db.select("kg_relations", {"user_id": uid}, order="subject", limit=500)


# ---- billing (Paystack). Prices live in your Paystack plans, never in this code. ----
def plan_codes():
    return {p: env(f"PAYSTACK_PLAN_{p.upper()}") for p in ("pro", "premium", "enterprise")
            if env(f"PAYSTACK_PLAN_{p.upper()}")}


async def paystack(method, path, **kwargs):
    async with httpx.AsyncClient(timeout=20, transport=llm.transport) as http:
        r = await http.request(method, "https://api.paystack.co" + path,
                               headers={"authorization": f"Bearer {env('PAYSTACK_SECRET_KEY')}"}, **kwargs)
    if r.status_code >= 400:
        raise ApiError(502, "The payment provider rejected the request")
    return r.json()["data"]


@endpoint()
async def checkout(request, user):
    code = plan_codes().get(text(await body(request), "plan", 20))
    if not env("PAYSTACK_SECRET_KEY") or not code:
        raise ApiError(503, "Payments are not configured yet")
    plan = await paystack("GET", f"/plan/{code}")
    session = await paystack("POST", "/transaction/initialize", json={
        "email": user["email"], "plan": code, "amount": plan["amount"],
        "callback_url": env("APP_URL", "http://localhost:3000") + "/profile",
        "metadata": {"user_id": user["id"]}})
    return {"url": session["authorization_url"]}


@endpoint(auth="none")
async def paystack_webhook(request, user):
    secret, raw = env("PAYSTACK_SECRET_KEY"), bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > 200_000:
            raise ApiError(413, "Too large")
    expected = hmac.new(secret.encode(), bytes(raw), hashlib.sha512).hexdigest()
    signature = request.headers.get("x-paystack-signature", "").encode()
    if not secret or not hmac.compare_digest(expected.encode(), signature):
        raise ApiError(401, "Bad signature")
    event = json.loads(raw)
    data = event.get("data") or {}
    code = (data.get("plan") or {}).get("plan_code") or data.get("plan_code")
    plan = next((p for p, c in plan_codes().items() if c == code), None)
    email = (data.get("customer") or {}).get("email", "")
    metadata = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
    target = {"id": metadata["user_id"]} if metadata.get("user_id") else {"email": email.lower()}
    profile = await db.one("profiles", target) if target.get("id") or email else None
    if not (plan and profile):
        return {"ok": True, "ignored": True}
    sub = {"user_id": profile["id"], "plan": plan, "provider": "paystack"}
    if event.get("event") == "charge.success" and data.get("status") == "success":
        reference = str(data.get("reference", ""))
        if not reference:
            return {"ok": True, "ignored": True}
        # One database transaction, so a payment can never be recorded without the plan being granted.
        applied = await db.rpc("apply_payment", {"p_user": profile["id"], "p_plan": plan, "p_reference": reference})
        await db.insert("payment_events", {
            "user_id": profile["id"], "reference": reference, "plan": plan,
            "amount_minor": max(int(data.get("amount") or 0), 0),
            "currency": str(data.get("currency") or "NGN")[:8],
            "paid_at": data.get("paid_at") or data.get("transaction_date") or engine.now().isoformat(),
            "status": "success",
        }, upsert=True, on_conflict="reference")
        if not applied:
            return {"ok": True, "duplicate": True}
    elif event.get("event") == "subscription.disable" and profile["plan"] == plan:
        await db.update("profiles", {"id": profile["id"]}, {"plan": "free"})
        await db.insert("subscriptions", {**sub, "status": "cancelled"}, upsert=True)
    return {"ok": True}


# ---- developer API ----
@endpoint(plan="enterprise", feature="api")
async def api_keys(request, user):
    if request.method == "POST":
        name = text(await body(request), "name", 80)
        if len(await db.select("api_keys", {"user_id": user["id"]})) >= 5:
            raise ApiError(400, "Delete a key before creating another")
        key = "vsn_" + secrets.token_urlsafe(32)
        await db.insert("api_keys", {"user_id": user["id"], "name": name, "prefix": key[:10],
                                     "key_hash": hashlib.sha256(key.encode()).hexdigest()})
        return {"key": key, "note": "Copy it now. It is not shown again."}
    return await db.select("api_keys", {"user_id": user["id"]}, columns="id,name,prefix,created_at")


@endpoint(plan="enterprise", feature="api")
async def api_key(request, user):
    await owned("api_keys", request.path_params["id"], user)
    await db.delete("api_keys", {"id": request.path_params["id"]})
    return {"ok": True}


@endpoint(plan="enterprise", feature="api")
async def public_answer(request, user):
    query = text(await body(request), "query")
    await charge(user, 1, "api")
    try:
        async for event, payload in engine.answer(user, query):
            if event == "final":
                return payload
        raise llm.ModelError("No answer was produced")
    except Exception:
        await refund(user["id"], 1, "api")
        raise
