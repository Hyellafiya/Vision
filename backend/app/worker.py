"""Background jobs, queued in Postgres. Runs inside the API (RUN_WORKER=1) or as `python -m app.worker`."""
import asyncio
import logging

from . import engine
from .core import refund
from .store import db

log = logging.getLogger("vision.worker")


async def run_one() -> bool:
    claimed = await db.rpc("v_claim_research_job", {})
    if not claimed:
        return False
    job = claimed[0]
    scope = {"job_id": job["id"]}

    async def update(progress, stage):
        await db.update("v_research_jobs", {"id": job["id"]},
                        {"progress": progress, "stage": stage, "updated_at": engine.now().isoformat()})

    async def task_row(n, agent, instruction):
        row = await db.insert("v_agent_tasks", {**scope, "user_id": job["user_id"], "n": n, "agent": agent,
                                              "instruction": instruction, "status": "running"})

        async def finish(status, output):
            await db.update("v_agent_tasks", {"id": row["id"]}, {"status": status, "output": output})
        return finish

    try:
        await db.delete("v_research_sources", scope)  # clean up after an interrupted attempt
        await db.delete("v_agent_tasks", scope)
        if job["kind"] == "agent":
            report, sources = await engine.run_agents(job, update, task_row)
        else:
            report, sources = await engine.run_research(job, update)
        if sources:
            await db.insert("v_research_sources", [
                {**scope, "user_id": job["user_id"], **{k: s[k] for k in ("n", "title", "url", "snippet", "published")}}
                for s in sources])
        await db.update("v_research_jobs", {"id": job["id"]},
                        {"status": "done", "progress": 100, "stage": "Complete", "report": report})
    except Exception as exc:  # any failure must end the job and return the credits
        log.exception("job %s failed", job["id"])
        message = str(exc) if type(exc).__name__ in ("ModelError", "WebError") else "An internal error occurred"
        await db.update("v_research_jobs", {"id": job["id"]}, {"status": "failed", "stage": "Failed", "error": message})
        await refund(job["user_id"], job["cost_credits"], job["kind"])
    return True


async def loop():
    while True:
        try:
            if db.configured and await run_one():
                continue
        except Exception:
            log.exception("worker error")
        await asyncio.sleep(4)


if __name__ == "__main__":
    asyncio.run(loop())
