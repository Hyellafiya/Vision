"""Search/chat streaming, history, comparison, council, research and agents."""
import json
import secrets

from starlette.responses import Response, StreamingResponse

from . import engine, files, llm, web
from .core import (ApiError, body, charge, client_ip, endpoint, id_list, owned, refund, text,
                   throttle, valid_uuid)
from .router import MODES
from .store import StoreError, db


async def attachments(user, ids, query):
    context, images = [], []
    for doc_id in ids:
        doc = await owned("documents", doc_id, user)
        content = doc["text_content"]
        if doc["kind"] in ("image", "video"):
            try:
                media = json.loads(content)
            except (TypeError, ValueError):
                media = {}
            if doc["kind"] == "image":
                # Accept legacy records whose text_content is directly a data URL.
                image_url = media.get("image") or (content if content.startswith("data:image/") else None)
                if image_url:
                    images.append(image_url)
                if media.get("ocr_text"):
                    context.append((doc["name"] + " (OCR)", media["ocr_text"]))
            else:
                transcript = media.get("transcript") or content
                if transcript:
                    context.append((doc["name"] + " (transcript)", transcript))
                images.extend(x for x in media.get("frames", []) if isinstance(x, str) and x.startswith("data:image/"))
            continue
        if doc["kind"] in ("csv", "xlsx"):
            content = f"Computed statistics:\n{files.table_profile(content)}\n\n{content}"
        context.append((doc["name"], content))
    return context, images[:8]


@endpoint(auth="optional")
async def chat(request, user):
    data = await body(request)
    query, mode = text(data, "query"), data.get("mode", "quick")
    if mode not in MODES:
        raise ApiError(400, "Unknown mode")
    filters = data.get("filters") if isinstance(data.get("filters"), dict) else {}
    if not isinstance(filters.get("days", 0), int) or not isinstance(filters.get("domains", []), list):
        raise ApiError(400, "Invalid filters")
    urls = data.get("urls") or []
    if not isinstance(urls, list) or len(urls) > 3 or not all(isinstance(u, str) for u in urls):
        raise ApiError(400, "Provide at most 3 URLs")
    doc_ids = id_list(data, "document_ids")

    conversation, history, prefs, context, images = None, [], {}, [], []
    if not user:
        if mode != "quick" or doc_ids or urls or data.get("conversation_id") or data.get("model_id"):
            raise ApiError(401, "Create a free account to use this")
        if not await engine.spend_allowed(None):
            raise ApiError(429, "Guest search is paused for today")
        limits = await engine.setting("limits", {})
        throttle("guest:" + client_ip(request), int(limits.get("guest_per_hour", 5)), 3600)
    else:
        prefs = await db.one("user_preferences", {"user_id": user["id"]}) or {}
        context, images = await attachments(user, doc_ids, query)
        if data.get("conversation_id"):
            conversation = await owned("conversations", valid_uuid(data["conversation_id"]), user)
            history = await db.select("messages", {"conversation_id": conversation["id"]}, order="created_at")
        if data.get("research_id"):
            job = await owned("research_jobs", valid_uuid(data["research_id"]), user)
            context.append(("research report", job["report"]))
    mode_settings = await engine.setting("mode_overrides", {})
    override = mode_settings.get(mode, {}) if isinstance(mode_settings, dict) else {}
    if not isinstance(override, dict):
        override = {}
    if override.get("enabled") is False:
        raise ApiError(403, "This AI mode is currently disabled")
    cost = int(override.get("credits", MODES[mode][2]))
    if user:
        await charge(user, cost, mode)

    async def events():
        def sse(event, payload):
            return f"event: {event}\ndata: {json.dumps(payload)}\n\n"
        finished = False
        try:
            async for event, payload in engine.answer(user, query, mode, history, data.get("model_id"),
                                                      filters, context, images, prefs, urls):
                if event != "final":
                    yield sse(event, payload)
                    continue
                finished = True
                payload["related"] = await engine.related(user["id"] if user else None, query, payload["content"])
                if user:
                    payload.update(await save_turn(user, conversation, query, mode, payload))
                yield sse("done", payload)
        except (llm.ModelError, web.WebError, StoreError) as exc:
            yield sse("error", {"message": str(exc)})
        finally:
            if user and not finished:
                await refund(user["id"], cost, mode)

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"cache-control": "no-store", "x-accel-buffering": "no"})


async def save_turn(user, conversation, query, mode, final):
    uid = user["id"]
    if not conversation:
        conversation = await db.insert("conversations", {"user_id": uid, "title": query[:120], "mode": mode})
    else:
        await db.update("conversations", {"id": conversation["id"]}, {"updated_at": engine.now().isoformat()})
    base = {"conversation_id": conversation["id"], "user_id": uid}
    await db.insert("messages", {**base, "role": "user", "content": query})
    message = await db.insert("messages", {**base, "role": "assistant", "content": final["content"],
                                           "model_id": final["model_id"], "related": final["related"]})
    if final["sources"]:
        await db.insert("sources", [{"message_id": message["id"], "user_id": uid,
                                     **{k: s[k] for k in ("n", "title", "url", "snippet", "published")}}
                                    for s in final["sources"]])
    return {"conversation_id": conversation["id"], "message_id": message["id"]}


async def thread(conversation):
    messages = await db.select("messages", {"conversation_id": conversation["id"]}, order="created_at")
    ids = [m["id"] for m in messages]
    sources = await db.select("sources", {"message_id": ("in", ids)}, order="n", limit=1000) if ids else []
    for m in messages:
        m["sources"] = [s for s in sources if s["message_id"] == m["id"]]
        m.pop("user_id", None)
        for s in m["sources"]:
            s.pop("user_id", None)
    return {"id": conversation["id"], "title": conversation["title"], "mode": conversation["mode"],
            "messages": messages}


@endpoint()
async def conversations(request, user):
    rows = await db.select("conversations", {"user_id": user["id"]}, order="-updated_at")
    needle = request.query_params.get("q", "").lower()
    return [r for r in rows if needle in r["title"].lower()]


@endpoint()
async def conversation(request, user):
    row = await owned("conversations", request.path_params["id"], user)
    if request.method == "DELETE":
        await db.delete("conversations", {"id": row["id"]})
        return {"ok": True}
    if request.method == "POST":  # toggle sharing
        token = None if row["share_token"] else secrets.token_urlsafe(24)
        await db.update("conversations", {"id": row["id"]}, {"share_token": token})
        return {"share_token": token}
    return {**await thread(row), "share_token": row["share_token"]}


@endpoint(auth="none")
async def shared(request, user):
    throttle("share:" + client_ip(request), 60, 60)
    token = request.path_params["token"]
    row = await db.one("conversations", {"share_token": token})
    if row:
        return {"type": "conversation", **await thread(row)}
    collection = await db.one("collections", {"share_token": token})
    if not collection:
        raise ApiError(404, "This link is no longer shared")
    items = await db.select("bookmarks", {"collection_id": collection["id"]}, order="created_at")
    return {"type": "collection", "title": collection["name"],
            "items": [{k: i[k] for k in ("kind", "title", "content", "url")} for i in items]}


async def chosen_models(data):
    ids = data.get("model_ids")
    available = {m["id"] for m in (await engine.registry())[0] if m["enabled"]}
    if not isinstance(ids, list) or not 2 <= len(set(map(str, ids))) <= 4 or not set(map(str, ids)) <= available:
        raise ApiError(400, "Choose 2 to 4 available models")
    return list(dict.fromkeys(ids))


@endpoint(feature="compare", plan="premium")
async def compare(request, user):
    if request.method == "GET":
        return await db.select("model_comparisons", {"user_id": user["id"]}, order="-created_at", limit=50)
    data = await body(request)
    question = text(data, "question")
    ids = await chosen_models(data)
    cost = 3 * len(ids)
    await charge(user, cost, "compare")
    results, synthesis = await engine.compare(user["id"], question, ids, bool(data.get("synthesise")))
    if not any("text" in r for r in results):
        await refund(user["id"], cost, "compare")
    return await db.insert("model_comparisons", {"user_id": user["id"], "question": question,
                                                 "results": results, "synthesis": synthesis})


@endpoint(feature="compare", plan="premium")
async def prefer(request, user):
    row = await owned("model_comparisons", request.path_params["id"], user)
    model_id = text(await body(request), "model_id", 200)
    if model_id not in [r["model_id"] for r in row["results"]]:
        raise ApiError(400, "That model was not part of this comparison")
    await db.update("model_comparisons", {"id": row["id"]}, {"preferred_model": model_id})
    return {"ok": True}


@endpoint(feature="council", plan="premium")
async def council(request, user):
    question = text(await body(request), "question")
    await charge(user, 12, "council")
    try:
        results, synthesis, sources = await engine.council(user["id"], question)
        if not synthesis:
            raise llm.ModelError("Fewer than two models answered", False)
    except Exception:
        await refund(user["id"], 12, "council")
        raise
    row = await db.insert("model_comparisons", {"user_id": user["id"], "kind": "council", "question": question,
                                                "results": results, "synthesis": synthesis})
    return {**row, "sources": sources}


@endpoint()
async def jobs(request, user):
    if request.method == "GET":
        kind = request.query_params.get("kind", "research")
        return await db.select("research_jobs", {"user_id": user["id"], "kind": kind}, order="-created_at",
                               columns="id,kind,question,status,progress,stage,created_at")
    data = await body(request)
    question, kind = text(data, "question", 2000), data.get("kind", "research")
    if kind not in ("research", "agent"):
        raise ApiError(400, "Unknown job type")
    flag = "research" if kind == "research" else "agents"
    if not (await engine.setting("features", {})).get(flag, True):
        raise ApiError(403, "This feature is currently turned off")
    active = await db.select("research_jobs", {"user_id": user["id"], "status": ("in", ["queued", "running"])})
    if len(active) >= 2:
        raise ApiError(429, "Wait for your current jobs to finish")
    cost = 10 if kind == "research" else 15
    await charge(user, cost, kind)
    return await db.insert("research_jobs", {"user_id": user["id"], "kind": kind, "question": question,
                                             "cost_credits": cost})


@endpoint()
async def job(request, user):
    row = await owned("research_jobs", request.path_params["id"], user)
    scope = {"job_id": row["id"]}
    if request.method == "DELETE":
        await db.delete("research_jobs", {"id": row["id"]})
        return {"ok": True}
    return {**row, "sources": await db.select("research_sources", scope, order="n"),
            "tasks": await db.select("agent_tasks", scope, order="n")}


@endpoint()
async def export(request, user):
    """Download a research report or a conversation as PDF or DOCX."""
    kind, row_id = request.path_params["kind"], request.path_params["id"]
    if kind == "research":
        row = await owned("research_jobs", row_id, user)
        title, markdown = row["question"], row["report"]
    elif kind == "conversation":
        data = await thread(await owned("conversations", row_id, user))
        title = data["title"]
        markdown = "\n\n".join(
            f"## {'Question' if m['role'] == 'user' else 'Answer'}\n{m['content']}\n" +
            "\n".join(f"- [{s['n']}] {s['url']}" for s in m["sources"]) for m in data["messages"])
    else:
        raise ApiError(404, "Not found")
    fmt = request.path_params["format"]
    if fmt == "pdf":
        content, mime = files.to_pdf(title, markdown), "application/pdf"
    elif fmt == "docx":
        content, mime = files.to_docx(title, markdown), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    else:
        raise ApiError(404, "Not found")
    return Response(content, media_type=mime, headers={"content-disposition": f'attachment; filename="vision.{fmt}"'})
