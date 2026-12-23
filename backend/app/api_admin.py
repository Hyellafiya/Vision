"""Administrator endpoints. Every change is audit-logged."""
from datetime import timedelta
import math

from . import engine
from .config import PROVIDERS, provider_key
from .core import PLAN_ORDER, ApiError, body, endpoint, text, valid_uuid
from .router import health
from .store import db


async def audit(admin, action, detail):
    await db.insert("admin_audit_logs", {"admin_id": admin["id"], "action": action, "detail": detail})


@endpoint(auth="admin")
async def analytics(request, user):
    """Computed from stored rows only. Revenue is not shown: read it from the payment provider."""
    since = ("gte", (engine.now() - timedelta(days=30)).isoformat().replace("+00:00", "Z"))
    usage = await db.select("model_usage", {"created_at": since}, limit=10000)
    logs = await db.select("routing_logs", {"created_at": since}, order="-created_at", limit=10000)
    jobs = await db.select("research_jobs", {"created_at": since}, limit=10000)
    profiles = await db.select("profiles", limit=10000)
    payments = await db.select("payment_events", {"created_at": since}, limit=10000)
    revenue = {}
    for payment in payments:
        currency = payment["currency"]
        revenue[currency] = revenue.get(currency, 0) + int(payment["amount_minor"])
    cost_by_user, models, purposes = {}, {}, {}
    for row in usage:
        cost = float(row["cost_usd"] or 0)
        cost_by_user[row["user_id"] or "guest"] = cost_by_user.get(row["user_id"] or "guest", 0) + cost
        models[row["model_id"]] = models.get(row["model_id"], 0) + 1
        purposes[row["purpose"]] = purposes.get(row["purpose"], 0) + cost
    ok = [r for r in logs if r["success"]]
    return {
        "window_days": 30,
        "truncated": max(len(usage), len(logs), len(payments)) >= 1000,
        "active_users": len({r["user_id"] for r in usage if r["user_id"]}),
        "model_calls": len(logs),
        "success_rate": round(len(ok) / len(logs), 3) if logs else None,
        "avg_response_ms": int(sum(r["latency_ms"] or 0 for r in ok) / len(ok)) if ok else None,
        "tokens": sum(r["input_tokens"] + r["output_tokens"] for r in usage),
        "api_cost_usd": round(sum(float(r["cost_usd"] or 0) for r in usage), 4),
        "payment_count": len(payments),
        "gross_revenue_minor": revenue,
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
        allowed_caps = {"chat", "writing", "translation", "summarize", "reasoning", "code", "tools", "vision"}
        if not isinstance(caps, list) or not caps or not all(isinstance(c, str) and c in allowed_caps for c in caps):
            raise ApiError(400, "Capabilities must be a non-empty list of supported capabilities")
        try:
            context_window = int(data.get("context_window") or 32000)
            priority = int(data.get("priority") or 0)
            costs = {k: None if data.get(k) in (None, "") else float(data[k])
                     for k in ("input_cost", "output_cost")}
        except (TypeError, ValueError, OverflowError) as exc:
            raise ApiError(400, "Numbers were expected for context, priority and cost") from exc
        if not 1000 <= context_window <= 2_000_000 or not -10000 <= priority <= 10000:
            raise ApiError(400, "Context window or priority is outside the allowed range")
        if any(v is not None and (not math.isfinite(v) or v < 0) for v in costs.values()):
            raise ApiError(400, "Model costs must be finite non-negative USD values")
        if "enabled" in data and not isinstance(data["enabled"], bool):
            raise ApiError(400, "Model enabled must be true or false")
        row = {"id": f"{provider}:{model}", "provider": provider, "model": model, "capabilities": caps,
               "tier": "fast" if data.get("tier") == "fast" else "smart", "context_window": context_window,
               "priority": priority, "enabled": data.get("enabled", True), **costs}
        await db.insert("models", row, upsert=True)
        await audit(user, "model.save", row)
    usable, _ = await engine.registry()
    saved = {m["id"]: m for m in await db.select("models")}
    return {"models": list(({m["id"]: m for m in usable} | saved).values()),
            "providers": [{"id": p, "key_set": bool(provider_key(p))} for p in PROVIDERS],
            "health": health.snapshot()}


@endpoint(auth="admin")
async def admin_provider(request, user):
    data = await body(request)
    name = text(data, "id", 40)
    if name not in PROVIDERS:
        raise ApiError(400, "Unknown provider")
    try:
        priority = int(data.get("priority") or 0)
    except (TypeError, ValueError) as exc:
        raise ApiError(400, "Provider priority must be an integer") from exc
    if not -10000 <= priority <= 10000:
        raise ApiError(400, "Provider priority must be between -10000 and 10000")
    row = {"id": name, "enabled": bool(data.get("enabled", True)), "priority": priority}
    await db.insert("providers", row, upsert=True)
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
                try:
                    value = cast(data[key])
                    if not math.isfinite(value) or not (value >= 0):
                        raise ValueError
                    patch[key] = value
                except (TypeError, ValueError, OverflowError) as exc:
                    raise ApiError(400, f"'{key}' must be a non-negative number") from exc
        if target == user["id"] and (patch.get("role") == "user" or patch.get("status") == "suspended"):
            raise ApiError(400, "You cannot remove your own access")
        if not patch:
            raise ApiError(400, "Nothing to change")
        await db.update("profiles", {"id": target}, patch)
        await audit(user, "user.update", {"id": target, **patch})
    return await db.select("profiles", order="-created_at", limit=200)


@endpoint(auth="admin")
async def admin_settings(request, user):
    if request.method == "PUT":
        data = await body(request)
        key, value = text(data, "key", 40), data.get("value")
        if key not in ("plan_credits", "features", "limits", "mode_overrides") or not isinstance(value, dict):
            raise ApiError(400, "Unknown setting")
        if key == "mode_overrides":
            from .router import MODES
            clean = {}
            for mode, override in value.items():
                if mode not in MODES or not isinstance(override, dict):
                    raise ApiError(400, f"Invalid AI mode: {mode}")
                row = {}
                if "enabled" in override:
                    if not isinstance(override["enabled"], bool):
                        raise ApiError(400, "Mode enabled must be true or false")
                    row["enabled"] = override["enabled"]
                if "credits" in override:
                    try:
                        credits = int(override["credits"])
                    except (TypeError, ValueError) as exc:
                        raise ApiError(400, "Mode credits must be an integer") from exc
                    if not 1 <= credits <= 50:
                        raise ApiError(400, "Mode credits must be between 1 and 50")
                    row["credits"] = credits
                if "label" in override:
                    if not isinstance(override["label"], str) or not 1 <= len(override["label"].strip()) <= 40:
                        raise ApiError(400, "Mode labels must be 1-40 characters")
                    row["label"] = override["label"].strip()
                clean[mode] = row
            value = clean
        elif key == "plan_credits":
            allowed_plans = {"free", "pro", "premium", "enterprise"}
            if set(value) - allowed_plans or any(not isinstance(v, int) or isinstance(v, bool) or v < 0 for v in value.values()):
                raise ApiError(400, "Plan credits must be non-negative integers for supported plans")
        elif key == "features":
            allowed_features = {"council", "compare", "research", "agents", "news", "api"}
            if set(value) - allowed_features or any(not isinstance(v, bool) for v in value.values()):
                raise ApiError(400, "Feature settings must contain supported feature names and boolean values")
        elif key == "limits":
            for field in ("requests_per_minute", "guest_per_hour"):
                if field in value and (not isinstance(value[field], int) or not 1 <= value[field] <= 10000):
                    raise ApiError(400, f"{field} must be an integer between 1 and 10000")
            if "daily_spend_usd" in value and value["daily_spend_usd"] is not None:
                try:
                    amount = float(value["daily_spend_usd"])
                    if not math.isfinite(amount) or amount < 0:
                        raise ValueError
                except (TypeError, ValueError) as exc:
                    raise ApiError(400, "daily_spend_usd must be non-negative or null") from exc
        await db.insert("system_settings", {"key": key, "value": value}, upsert=True)
        await audit(user, "setting.save", {"key": key, "value": value})
    return await db.select("system_settings")


@endpoint(auth="admin")
async def announce(request, user):
    message = text(await body(request), "message", 500)
    await db.insert("notifications", {"message": message})
    await audit(user, "announce", {"message": message})
    return {"ok": True}
