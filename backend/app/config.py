"""All configuration comes from server-side environment variables."""
import os

try:
    import httpx
except ImportError:  # API-compatible fork
    import httpx2 as httpx  # noqa: F401


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


# name -> (key variable, default OpenAI-compatible base URL, supports images)
PROVIDERS = {
    "openai": ("OPENAI_API_KEY", "https://api.openai.com/v1", True),
    "anthropic": ("ANTHROPIC_API_KEY", "https://api.anthropic.com/v1", True),
    "gemini": ("GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai", True),
    "deepseek": ("DEEPSEEK_API_KEY", "https://api.deepseek.com/v1", False),
    "qwen": ("QWEN_API_KEY", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", False),
    "llama": ("LLAMA_API_KEY", "https://api.together.xyz/v1", False),
    "mistral": ("MISTRAL_API_KEY", "https://api.mistral.ai/v1", False),
    "zai": ("ZAI_API_KEY", "https://api.z.ai/api/paas/v4", False),
    "openrouter": ("OPENROUTER_API_KEY", "https://openrouter.ai/api/v1", False),
}


def provider_key(provider: str) -> str:
    return env(PROVIDERS[provider][0])


def provider_base(provider: str) -> str:
    return env(f"{provider.upper()}_BASE_URL", PROVIDERS[provider][1]).rstrip("/")


def env_models() -> list[dict]:
    """Each provider takes <NAME>_MODEL_FAST and <NAME>_MODEL_SMART. Model names are never
    hard-coded because providers retire them often."""
    out = []
    for name, (_, _, vision) in PROVIDERS.items():
        for tier in ("fast", "smart"):
            model = env(f"{name.upper()}_MODEL_{tier.upper()}")
            if not model:
                continue
            caps = ["chat", "writing", "translation", "summarize"]
            if tier == "smart":
                caps += ["reasoning", "code", "tools"] + (["vision"] if vision else [])
            out.append({
                "id": f"{name}:{model}", "provider": name, "model": model, "capabilities": caps,
                "tier": tier, "context_window": int(env(f"{name.upper()}_CONTEXT", "32000")),
                "input_cost": None, "output_cost": None, "priority": 0, "enabled": True,
            })
    return out
