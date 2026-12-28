"""Orchestration: registry, routing, answering, comparison, council, research, agents."""
import asyncio
import json
import re
from datetime import datetime, timedelta, timezone

from . import llm, web
from .config import env, env_models, httpx, provider_key
from .router import classify, rank
from .store import db

SYSTEM = ("You are Vision, AIOWtech's AI intelligence assistant. Be accurate and clear; use Markdown. "
          "If you do not know something, say so. " + web.GUARD)
TASK_PROMPTS = {
    "research": "Answer directly first, then give supporting detail.",
    "code": "Give working code, explain key choices, and point out what you have not verified.",
    "writing": "Produce polished writing that follows the requested tone and format.",
    "data": "Use the computed statistics as ground truth. Show tables where helpful. To chart, add a fenced "
            "block labelled chart containing JSON {\"title\":str,\"labels\":[str],\"values\":[number]}.",
    "explain": "Teach step by step with a simple example, then check understanding with one question.",
    "translation": "Detect the source language, translate faithfully and keep the tone.",
}


def now():
    return datetime.now(timezone.utc)


async def registry():
    """Environment models, overridden or extended by rows managed in the admin dashboard."""
    models = {m["id"]: m for m in env_models()}
    for row in await db.select("v_models"):
        models[row["id"]] = row
    providers = {p["id"]: p for p in await db.select("v_providers")}
    usable = [m for m in models.values()
              if provider_key(m["provider"]) and providers.get(m["provider"], {}).get("enabled", True)]
    return usable, {k: v["priority"] for k, v in providers.items()}


async def setting(key, default=None):
    row = await db.one("v_system_settings", {"key": key})
    return row["value"] if row else default


async def spend_allowed(user):
    """Daily USD ceilings. Only priced models count towards them."""
    limits = [user.get("daily_spend_limit_usd") if user else None,
              (await setting("limits", {})).get("daily_spend_usd")]
    since = ("gte", (now() - timedelta(days=1)).isoformat().replace("+00:00", "Z"))
    for limit, scope in zip(limits, ({"user_id": user["id"]} if user else {}, {})):
        if limit is None:
            continue
        rows = await db.select("v_model_usage", {**scope, "created_at": since}, limit=10000)
        if sum(float(r["cost_usd"] or 0) for r in rows) >= float(limit):
            return False
    return True


async def record(user_id, task, complexity, result, ok, purpose):
    model = result.get("model")
    await db.insert("v_routing_logs", {
        "user_id": user_id, "task": task, "complexity": complexity, "success": ok,
        "chosen_model": model["id"] if model else None, "attempted": result.get("attempted", []),
        "latency_ms": result.get("latency_ms")})
    if ok:
        await db.insert("v_model_usage", {
            "user_id": user_id, "model_id": model["id"], "purpose": purpose,
            **{k: result[k] for k in ("input_tokens", "output_tokens", "estimated", "cost_usd", "latency_ms")}})


async def stream_task(user_id, task, complexity, messages, result, preferred=None, purpose=None,
                      only=None, max_tokens=3000):
    models, priority = await registry()
    if only:
        candidates = [m for m in models if m["id"] == only and m["enabled"]]
    else:
        chars = sum(len(m["content"]) for m in messages)
        candidates = rank(models, task, complexity, chars, preferred, priority)
    ok = False
    try:
        async for piece in llm.stream(candidates, messages, result, max_tokens):
            yield piece
        ok = True
    finally:
        await record(user_id, task, complexity, result, ok, purpose or task)


async def complete(user_id, task, prompt, system=SYSTEM, only=None, purpose=None, max_tokens=3000):
    result = {}
    messages = [{"role": "system", "content": system}, {"role": "user", "content": prompt}]
    async for _ in stream_task(user_id, task, "normal", messages, result, only=only, purpose=purpose,
                               max_tokens=max_tokens):
        pass
    return result


def clean_citations(text: str, count: int) -> str:
    """Remove citation numbers that point at no retrieved source. Code blocks are left alone."""
    parts = re.split(r"(```.*?```|`[^`\n]*`)", text, flags=re.S)
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r"\[(\d{1,3})\](?!\()", lambda m: m[0] if 1 <= int(m[1]) <= count else "", parts[i])
    return "".join(parts)


def source_block(sources):
    return "\n".join(web.untrusted(f"[{s['n']}] {s['url']}",
                                   f"{s['title']} ({s.get('published') or 'date unknown'})\n{s['snippet']}")
                     for s in sources)


async def answer(user, query, mode="quick", history=(), model_id=None, filters=None,
                 context=(), images=(), prefs=None, urls=()):
    """Yields (event, payload). Nothing here persists conversations; the API does that."""
    user_id = user["id"] if user else None
    task, complexity = classify(query, mode, bool(images))
    prefs, filters = prefs or {}, filters or {}
    system = [SYSTEM, TASK_PROMPTS.get(task, ""), f"Today is {now():%d %B %Y}."]
    for label, key in (("Response style", "response_style"), ("Reply language", "language")):
        if prefs.get(key):
            system.append(f"{label}: {prefs[key]}")
    if prefs.get("memory_enabled") and prefs.get("memory"):
        system.append("Facts the user asked you to remember: " + prefs["memory"])

    blocks, sources, pictures = [], [], []
    for url in list(urls)[:3]:
        try:
            page = await web.fetch_page(url)
        except web.WebError as exc:
            yield "notice", {"message": f"{url}: {exc}"}
            continue
        sources.append({"n": len(sources) + 1, "title": page["title"], "url": page["url"],
                        "snippet": page["text"][:9000], "published": None})
    wants_search = task in ("research", "explain") and not urls and not context
    if wants_search:
        yield "status", {"message": "Searching the web"}
        try:
            sources, pictures = await web.search(query, filters.get("days"), filters.get("domains"))
        except web.WebError as exc:
            yield "notice", {"message": f"{exc}. This answer is not backed by web sources."}
    if sources:
        system.append("Cite sources inline as [n] using only the numbers provided. Label your own inference "
                      "as analysis. If the sources do not answer the question, say so.")
        blocks.append(source_block(sources))
        yield "v_sources", {"v_sources": sources, "images": pictures}
    else:
        system.append("You have no web sources. Do not cite or claim to have consulted any.")
    blocks += [web.untrusted(name, text[:40_000]) for name, text in context]

    messages = [{"role": "system", "content": "\n".join(filter(None, system))}]
    messages += [{"role": m["role"], "content": m["content"][:8000]} for m in list(history)[-8:]]
    messages.append({"role": "user", "content": "\n\n".join(blocks + [query]), "images": list(images)})
    result = {}
    yield "status", {"message": "Writing"}
    announced = False
    async for piece in stream_task(user_id, task, complexity, messages, result,
                                   preferred=model_id or prefs.get("default_model")):
        if not announced:
            announced = True
            yield "model", {"task": task, "id": result["attempted"][-1]}
        yield "delta", {"text": piece}
    text = clean_citations(result["text"], len(sources))
    yield "final", {"content": text, "v_sources": sources, "model_id": result["model"]["id"],
                    "latency_ms": result["latency_ms"], "cost_usd": result["cost_usd"]}


def parse_json(text: str, default):
    match = re.search(r"[\[{].*[\]}]", text, re.S)
    try:
        value = json.loads(match[0]) if match else default
    except json.JSONDecodeError:
        return default
    return value if isinstance(value, type(default)) else default


async def related(user_id, query, text):
    try:
        result = await complete(user_id, "summarize",
                                f"Question: {query}\nAnswer: {text[:2000]}\nReturn a JSON array of 3 short follow-up questions.",
                                purpose="related", max_tokens=600)
    except llm.ModelError:
        return []
    return [str(q)[:200] for q in parse_json(result["text"], [])][:3]


async def compare(user_id, question, model_ids, synthesise=True):
    async def one(model_id):
        try:
            r = await complete(user_id, "reasoning", question, only=model_id, purpose="compare")
        except llm.ModelError as exc:
            return {"model_id": model_id, "error": str(exc)}
        return {"model_id": model_id, "text": r["text"], "latency_ms": r["latency_ms"],
                "cost_usd": r["cost_usd"], "output_tokens": r["output_tokens"]}

    results = list(await asyncio.gather(*map(one, model_ids)))
    answered = [r for r in results if "text" in r]
    synthesis = ""
    if synthesise and len(answered) > 1:
        drafts = "\n".join(web.untrusted(f"Draft {i}", r["text"][:12000]) for i, r in enumerate(answered, 1))
        r = await complete(user_id, "reasoning",
                           f"{question}\n\n{drafts}\n\nWrite one final answer. Then list under 'Disagreements and "
                           "unverified claims' where the drafts conflict or assert things without support.",
                           purpose="synthesis")
        synthesis = r["text"]
    return results, synthesis


async def council(user_id, question):
    models, priority = await registry()
    ranked = rank(models, *classify(question, "reasoning"), provider_priority=priority) or \
        rank(models, "research", "normal", provider_priority=priority)
    chosen, seen = [], set()
    for m in ranked:  # prefer different providers for independent views
        if m["provider"] not in seen:
            chosen.append(m["id"])
            seen.add(m["provider"])
    chosen = (chosen + [m["id"] for m in ranked if m["id"] not in chosen])[:3]
    if len(chosen) < 2:
        raise llm.ModelError("Model Council needs at least two configured models", False)
    try:
        sources, _ = await web.search(question)
    except web.WebError:
        sources = []
    prompt = question
    if sources:
        prompt = f"{source_block(sources)}\n\nCite as [n].\n{question}"
    results, synthesis = await compare(user_id, prompt, chosen)
    return results, clean_citations(synthesis, len(sources)), sources


async def plan_list(user_id, prompt, default):
    result = await complete(user_id, "reasoning", prompt, purpose="planning", max_tokens=1500)
    return parse_json(result["text"], default) or default


async def run_research(job, update):
    """Plan, search each subtopic, then write a cited report."""
    uid, question = job["user_id"], job["question"]
    prefs = await db.one("v_user_preferences", {"user_id": uid}) or {}
    wishes = "".join(f"\nUser {label}: {prefs[key]}" for label, key in
                     (("research preferences", "research_preferences"), ("reply language", "language")) if prefs.get(key))
    await update(5, "Planning subtopics")
    topics = await plan_list(uid, f"Break this research question into 3-5 web search queries. "
                                  f"Return a JSON array of strings only.\n{question}", [question])
    sources, seen, failures = [], set(), 0
    for i, topic in enumerate(topics[:5]):
        await update(10 + i * 12, f"Searching: {str(topic)[:100]}")
        try:
            found, _ = await web.search(str(topic), limit=5)
        except web.WebError:
            failures += 1
            continue
        for s in found:
            if s["url"] not in seen:
                seen.add(s["url"])
                sources.append({**s, "n": len(sources) + 1})
    if not sources:
        raise web.WebError("Research needs web sources, and no search succeeded")
    await update(70, f"Weighing evidence from {len(sources)} sources")
    prompt = (f"{source_block(sources)}\n\nResearch question: {question}\nWrite a report with exactly these "
              "## headings: Executive summary, Research methodology, Findings, Evidence and citations, "
              "Comparisons, Limitations, Conclusions. Cite as [n]. Under Findings, flag conflicting evidence "
              "and weak sources. State that sources were read as search excerpts, not full pages"
              f"{f', and that {failures} searches failed' if failures else ''}." + wishes)
    result = await complete(uid, "reasoning", prompt, purpose="research", max_tokens=8000)
    report = clean_citations(result["text"], len(sources))
    report += "\n\n## References\n" + "\n".join(f"- [{s['n']}] {s['title']}. {s['url']}" for s in sources)
    return report, sources


AGENTS = {"research": "Research Agent: gather facts from the web.", "coding": "Coding Agent.",
          "analysis": "Data Analysis Agent.", "writing": "Writing Agent.",
          "verification": "Verification Agent: find errors and unsupported claims.",
          "summarization": "Summarization Agent."}


async def run_agents(job, update, task_row):
    """Supervisor over read-only agents: they can search and write text, but cannot act externally."""
    uid = job["user_id"]
    await update(5, "Supervisor is planning")
    plan = await plan_list(uid, f"Plan 2-5 steps for this task using agents {list(AGENTS)}. Return only a JSON "
                                f"array of {{\"agent\":..., \"instruction\":...}}.\nTask: {job['question']}",
                           [{"agent": "research", "instruction": job["question"]}])
    steps = [s for s in plan if isinstance(s, dict) and s.get("agent") in AGENTS][:5]
    steps = steps or [{"agent": "research", "instruction": job["question"]}]
    outputs, sources, failed = [], [], 0
    for i, step in enumerate(steps, 1):
        instruction = str(step.get("instruction") or job["question"])[:1000]
        await update(10 + int(75 * (i - 1) / len(steps)), f"Step {i}: {step['agent']} agent")
        row = await task_row(i, step["agent"], instruction)
        try:
            material = "\n".join(web.untrusted(f"step {n}", o[:6000]) for n, o in outputs)
            if step["agent"] == "research":
                found, _ = await web.search(instruction, limit=5)
                found = [{**s, "n": len(sources) + k} for k, s in enumerate(found, 1)]
                sources += found
                material += "\n" + source_block(found) + "\nCite as [n]."
            r = await complete(uid, {"coding": "code", "writing": "writing"}.get(step["agent"], "reasoning"),
                               f"{material}\n\nYour task: {instruction}", system=f"{SYSTEM} You are the {AGENTS[step['agent']]}",
                               purpose="agent")
            outputs.append((i, r["text"]))
            await row("done", r["text"])
        except (llm.ModelError, web.WebError) as exc:
            failed += 1
            await row("failed", str(exc))
    if not outputs:
        raise llm.ModelError("Every agent step failed", False)
    await update(90, "Verifying and assembling")
    material = "\n".join(web.untrusted(f"step {n}", o[:10000]) for n, o in outputs)
    final = await complete(uid, "reasoning", f"{material}\n\nDeliver the final result for: {job['question']}. "
                           f"Remove unsupported claims and keep citations. {failed} step(s) failed; say what is missing.",
                           purpose="verification", max_tokens=6000)
    return clean_citations(final["text"], len(sources)), sources


async def extract_graph(user_id, text):
    result = await complete(user_id, "summarize", web.untrusted("text", text[:6000]) +
                            "\nReturn a JSON array of up to 10 factual [subject, relation, object] string triples.",
                            purpose="graph", max_tokens=1200)
    triples = [t for t in parse_json(result["text"], []) if isinstance(t, list) and len(t) == 3]
    return [dict(zip(("subject", "relation", "object"), (str(x)[:200] for x in t))) for t in triples][:10]


async def embed(texts):
    """Optional. Without EMBEDDINGS_* document search falls back to keywords."""
    key, model = env("EMBEDDINGS_API_KEY"), env("EMBEDDINGS_MODEL")
    if not (key and model):
        return None
    base = env("EMBEDDINGS_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    out = []
    async with httpx.AsyncClient(timeout=60, transport=llm.transport) as http:
        for i in range(0, len(texts), 50):
            response = await http.post(f"{base}/embeddings", json={"model": model, "input": texts[i:i + 50]},
                                       headers={"authorization": f"Bearer {key}"})
            response.raise_for_status()
            out += [d["embedding"] for d in response.json()["data"]]
    return out


async def transcribe(name, data):
    key, model = env("TRANSCRIBE_API_KEY"), env("TRANSCRIBE_MODEL")
    if not (key and model):
        raise llm.ModelError("Transcription is not configured (TRANSCRIBE_API_KEY, TRANSCRIBE_MODEL)", False)
    base = env("TRANSCRIBE_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    async with httpx.AsyncClient(timeout=180, transport=llm.transport) as http:
        response = await http.post(f"{base}/audio/transcriptions", data={"model": model},
                                   files={"file": (name, data)}, headers={"authorization": f"Bearer {key}"})
    if response.status_code >= 400:
        raise llm.ModelError("Transcription failed", False)
    return response.json().get("text", "")
