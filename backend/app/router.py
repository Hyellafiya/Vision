"""Vision Router: classify the task, then rank only the models able to do it."""
import re
import time

MODES = {  # mode -> (task, needs web search, credit cost)
    "quick": ("research", True, 1), "reasoning": ("reasoning", False, 3),
    "coding": ("code", False, 3), "writing": ("writing", False, 2),
    "data": ("data", False, 3), "learning": ("explain", True, 2),
    "translation": ("translation", False, 1), "summarize": ("summarize", False, 1),
    "v_documents": ("v_documents", False, 2),
}
NEEDS = {  # task -> (required capability, preferred tier)
    "research": ("chat", "fast"), "reasoning": ("reasoning", "smart"), "code": ("code", "smart"),
    "writing": ("writing", "smart"), "data": ("code", "smart"), "explain": ("chat", "fast"),
    "translation": ("translation", "fast"), "summarize": ("summarize", "fast"),
    "v_documents": ("chat", "smart"), "vision": ("vision", "smart"),
}
PATTERNS = [
    ("code", r"```|\b(debug|refactor|traceback|stack trace|typescript|javascript|python|sql|regex|compile error|function that)\b"),
    ("translation", r"\b(translate|translation)\b"),
    ("summarize", r"\b(summari[sz]e|summary of|tl;?dr)\b"),
    ("writing", r"\b(write|draft|compose|rewrite|proofread)\b.*\b(essay|article|email|letter|blog|report|story|proposal)\b"),
    ("data", r"\b(csv|spreadsheet|dataset|average of|median|correlation|chart)\b"),
    ("reasoning", r"\b(prove|step by step|trade-?offs?|analy[sz]e|derive|why does|compare and contrast)\b"),
]


def classify(query: str, mode: str = "quick", has_image: bool = False) -> tuple[str, str]:
    task = MODES.get(mode, MODES["quick"])[0]
    if has_image:
        task = "vision"
    elif mode == "quick":  # auto mode: let the wording refine the task
        for name, pattern in PATTERNS:
            if re.search(pattern, query, re.I | re.S):
                task = name
                break
    complexity = "high" if len(query) > 600 or task in ("reasoning", "code", "data") else "normal"
    return task, complexity


class Health:
    """Circuit breaker: after 3 consecutive failures a model rests for 60 seconds."""

    def __init__(self, clock=time.monotonic):
        self.clock, self.state = clock, {}

    def ok(self, model_id):
        self.state.pop(model_id, None)

    def fail(self, model_id):
        count, _ = self.state.get(model_id, (0, 0))
        self.state[model_id] = (count + 1, self.clock())

    def available(self, model_id):
        count, at = self.state.get(model_id, (0, 0))
        return count < 3 or self.clock() - at > 60

    def snapshot(self):
        return {m: {"failures": c, "available": self.available(m)} for m, (c, _) in self.state.items()}


health = Health()


def rank(models, task, complexity, chars=0, preferred=None, provider_priority=None, tracker=health):
    """Best candidate first. The rest of the list is the fallback chain."""
    capability, tier = NEEDS[task]
    if complexity == "high":
        tier = "smart"
    tokens = chars // 4 + 2000
    priority = provider_priority or {}

    def usable(m):
        return (m["enabled"] and capability in m["capabilities"]
                and m["context_window"] >= tokens and tracker.available(m["id"]))

    def key(m):
        cost = float(m.get("input_cost") or 0) + float(m.get("output_cost") or 0)
        return (m["id"] != preferred, m["tier"] != tier, -m["priority"],
                -priority.get(m["provider"], 0), cost, m["id"])

    return sorted(filter(usable, models), key=key)
