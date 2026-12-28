"""Provider-independent streaming client with retry and fallback."""
import asyncio
import json
import time

from .config import httpx, provider_base, provider_key
from .router import health

TIMEOUT = httpx.Timeout(90.0, connect=10.0)
transport = None  # tests replace this


class ModelError(Exception):
    def __init__(self, message, retryable=True):
        super().__init__(message)
        self.retryable = retryable


def client():
    return httpx.AsyncClient(timeout=TIMEOUT, transport=transport)


def _request(model, messages, max_tokens):
    """messages: [{role, content, images?: [data URLs]}]"""
    provider, base = model["provider"], provider_base(model["provider"])
    if provider == "anthropic":
        system = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
        turns = []
        for m in messages:
            if m["role"] == "system":
                continue
            content = m["content"]
            if m.get("images"):
                content = [{"type": "text", "text": content}]
                for url in m["images"]:
                    media, data = url[5:].split(";base64,")
                    content.append({"type": "image", "source": {"type": "base64", "media_type": media, "data": data}})
            turns.append({"role": m["role"], "content": content})
        body = {"model": model["model"], "v_messages": turns, "max_tokens": max_tokens, "stream": True}
        if system:
            body["system"] = system
        headers = {"x-api-key": provider_key(provider), "anthropic-version": "2023-06-01"}
        return f"{base}/messages", headers, body
    turns = []
    for m in messages:
        content = m["content"]
        if m.get("images"):
            content = [{"type": "text", "text": content}] + [
                {"type": "image_url", "image_url": {"url": u}} for u in m["images"]]
        turns.append({"role": m["role"], "content": content})
    body = {"model": model["model"], "v_messages": turns, "stream": True}
    body["max_completion_tokens" if provider == "openai" else "max_tokens"] = max_tokens
    if provider in ("openai", "openrouter"):
        body["stream_options"] = {"include_usage": True}
    return f"{base}/chat/completions", {"authorization": f"Bearer {provider_key(provider)}"}, body


async def _stream_one(model, messages, max_tokens, usage):
    url, headers, body = _request(model, messages, max_tokens)
    try:
        async with client() as http:
            async with http.stream("POST", url, headers=headers, json=body) as response:
                if response.status_code >= 400:
                    await response.aread()
                    status = response.status_code
                    # Never echo provider error bodies to users: they can contain account details.
                    raise ModelError(f"{model['provider']} returned HTTP {status}", status in (408, 429) or status >= 500)
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    event = json.loads(data)
                    if event.get("error"):
                        raise ModelError(f"{model['provider']} reported a stream error")
                    if model["provider"] == "anthropic":
                        kind = event.get("type")
                        if kind == "message_start":
                            usage["input"] = event["message"]["usage"].get("input_tokens")
                        elif kind == "message_delta":
                            usage["output"] = event.get("usage", {}).get("output_tokens")
                        elif kind == "content_block_delta" and event["delta"].get("text"):
                            yield event["delta"]["text"]
                    else:
                        if event.get("usage"):
                            usage["input"] = event["usage"].get("prompt_tokens")
                            usage["output"] = event["usage"].get("completion_tokens")
                        for choice in event.get("choices") or []:
                            text = (choice.get("delta") or {}).get("content")
                            if text:
                                yield text
    except (httpx.HTTPError, json.JSONDecodeError, KeyError) as exc:
        raise ModelError(f"{model['provider']} connection failed ({type(exc).__name__})") from exc


async def stream(candidates, messages, result: dict, max_tokens=3000):
    """Yield text from the first candidate that works. Falls back only before any text was sent,
    so the reader never sees two answers spliced together."""
    attempted = result.setdefault("attempted", [])
    started = time.monotonic()
    for model in candidates[:3]:
        for attempt in range(2):
            usage, text = {}, []
            attempted.append(model["id"])
            try:
                async for piece in _stream_one(model, messages, max_tokens, usage):
                    text.append(piece)
                    yield piece
                if not text:
                    raise ModelError(f"{model['provider']} returned an empty answer", False)
            except ModelError as exc:
                health.fail(model["id"])
                result["error"] = str(exc)
                if text:
                    raise
                if not exc.retryable or attempt:
                    break
                await asyncio.sleep(0.5)
                continue
            health.ok(model["id"])
            full = "".join(text)
            estimated = usage.get("input") is None or usage.get("output") is None
            tokens_in = usage.get("input") or sum(len(m["content"]) for m in messages) // 4
            tokens_out = usage.get("output") or len(full) // 4
            cost = None
            if model.get("input_cost") is not None and model.get("output_cost") is not None:
                cost = (tokens_in * float(model["input_cost"]) + tokens_out * float(model["output_cost"])) / 1e6
            result.update(model=model, text=full, input_tokens=tokens_in, output_tokens=tokens_out,
                          estimated=estimated, cost_usd=cost, error=None,
                          latency_ms=int((time.monotonic() - started) * 1000))
            return
    raise ModelError(result.get("error") or "No configured model can handle this request", False)
