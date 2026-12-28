"""Administrator endpoints. Every change is audit-logged."""
from datetime import timedelta

from . import engine
from .config import PROVIDERS, provider_key
from .core import PLAN_ORDER, ApiError, body, endpoint, text, valid_uuid
from .router import health
from .store import db


async def audit(admin, action, detail):
    await db.insert("v_admin_audit_logs", {"admin_id": admin["id"], "action": action, "detail": detail})


@endpoint(auth="admin")
async def analytics(request, user):
    """Computed from stored rows only. Revenue is not shown: read it from the payment provider."""
    since = ("gte", (engine.now() - timedelta(days=30)).isoformat().replace("+00:00", "Z"))
    usage = await db.select("v_model_usage", {"created_at": since}, limit=10000)
    logs = await db.select("v_routing_logs", {"created_at": since}, order="-created_at", limit=10000)
    jobs = await db.select("v_research_jobs", {"created_at": since}, limit=10000)
    profiles = await db.select("v_profiles", limit=10000)
    cost_by_user, models, purposes = {}, {}, {}
    for row in usage:
        cost = float(row["cost_usd"] or 0)
        cost_by_user[row["user_id"] or "guest"] = cost_by_user.get(row["user_id"] or "guest", 0) + cost
        models[row["model_id"]] = models.get(row["model_id"], 0) + 1
        purposes[row["purpose"]] = purposes.get(row["purpose"], 0) + cost
    ok = [r for r in logs if r["success"]]
    return {
        "window_days": 30,
        "truncated": max(len(usage), len(logs)) >= 1000,
        "active_users": len({r["user_id"] for r in usage if r["user_id"]}),
        "model_calls": len(logs),
        "success_rate": round(len(ok) / len(logs), 3) if logs else None,
        "avg_response_ms": int(sum(r["latency_ms"] or 0 for r in ok) / len(ok)) if ok else None,
        "tokens": sum(r["input_tokens"] + r["output_tokens"] for r in usage),
        "api_cost_usd": round(sum(float(r["cost_usd"] or 0) for r in usage), 4),
        "unpriced_calls": sum(r["cost_usd"] is None for r in usage),
        "model_distribution": models, "cost_by_workflow": purposes,
        "top_cost_users": sorted(cost_by_user.items(), key=lambda x: -x[1])[:10],
        "research_completed": sum(j["status"] == "done" for j in jobs), "research_total": len(jobs),
        "plans": {p: sum(u["plan"] == p for u in profiles) for p in PLAN_ORDER},
        "failures": [r for r in logs if not r["success"]][:20],
    }


@endpoint(auth="admin")
async def admin_models(request, user):
    if request.method == "POST":
        data = await body(request)
        provider, model = text(data, "provider", 40), text(data, "model", 150)
        if provider not in PROVIDERS:
            raise ApiError(400, "Unknown provider")
        caps = data.get("capabilities") or ["chat"]
        if not isinstance(caps, list) or not all(isinstance(c, str) for c in caps):
            raise ApiError(400, "Capabilities must be a list")
        try:
            row = {"id": f"{provider}:{model}", "provider": provider, "model": model, "capabilities": caps,
                   "tier": "fast" if data.get("tier") == "fast" else "smart",
                   "context_window": int(data.get("context_window") or 32000),
                   "priority": int(data.get("priority") or 0), "enabled": bool(data.get("enabled", True)),
                   **{k: None if data.get(k) in (None, "") else float(data[k])
                      for k in ("input_cost", "output_cost")}}
        except (TypeError, ValueError) as exc:
            raise ApiError(400, "Numbers were expected for context, priority and cost") from exc
        await db.insert("v_models", row, upsert=True)
        await audit(user, "model.save", row)
    usable, _ = await engine.registry()
    saved = {m["id"]: m for m in await db.select("v_models")}
    return {"v_models": list(({m["id"]: m for m in usable} | saved).values()),
            "v_providers": [{"id": p, "key_set": bool(provider_key(p))} for p in PROVIDERS],
            "health": health.snapshot()}


@endpoint(auth="admin")
async def admin_provider(request, user):
    data = await body(request)
    name = text(data, "id", 40)
    if name not in PROVIDERS:
        raise ApiError(400, "Unknown provider")
    row = {"id": name, "enabled": bool(data.get("enabled", True)), "priority": int(data.get("priority") or 0)}
    await db.insert("v_providers", row, upsert=True)
    await audit(user, "provider.save", row)
    return row


@endpoint(auth="admin")
async def admin_users(request, user):
    if request.method == "PATCH":
        data = await body(request)
        target = valid_uuid(text(data, "id", 40))
        allowed = {"plan": PLAN_ORDER, "status": ["active", "suspended"], "role": ["user", "admin"]}
        patch = {k: data[k] for k, v in allowed.items() if data.get(k) in v}
        for key, cast in (("credits", int), ("daily_spend_limit_usd", float)):
            if data.get(key) not in (None, ""):
                patch[key] = max(cast(data[key]), 0)
        if target == user["id"] and (patch.get("role") == "user" or patch.get("status") == "suspended"):
            raise ApiError(400, "You cannot remove your own access")
        if not patch:
            raise ApiError(400, "Nothing to change")
        await db.update("v_profiles", {"id": target}, patch)
        await audit(user, "user.update", {"id": target, **patch})
    return await db.select("v_profiles", order="-created_at", limit=200)


@endpoint(auth="admin")
async def admin_settings(request, user):
    if request.method == "PUT":
        data = await body(request)
        key, value = text(data, "key", 40), data.get("value")
        if key not in ("plan_credits", "features", "limits") or not isinstance(value, dict):
            raise ApiError(400, "Unknown setting")
        await db.insert("v_system_settings", {"key": key, "value": value}, upsert=True)
        await audit(user, "setting.save", {"key": key, "value": value})
    return await db.select("v_system_settings")


@endpoint(auth="admin")
async def announce(request, user):
    message = text(await body(request), "message", 500)
    await db.insert("v_notifications", {"message": message})
    await audit(user, "announce", {"message": message})
    return {"ok": True}
