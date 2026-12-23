# Vision, by AIOWtech

One platform. Multiple AI models. Intelligent orchestration. One excellent answer.

## Status: read this first

| Part | State |
|---|---|
| Backend logic and endpoints | 15 automated tests pass, with the database, model and search APIs faked inside the tests |
| SQL migrations 0001 and 0002 | Tested on real PostgreSQL, including isolation between users and one-time payment grants |
| Web app | Source reviewed; dependency installation/build still blocked in this environment by npm registry DNS failure |
| API runtime | FastAPI/Starlette ASGI app; automated tests run locally |
| pgvector migration 0003 and operations migration 0004 | Not run against the production Supabase project |
| Live Supabase, model providers, Tavily, Paystack, embeddings, transcription | **Never called** |

It is not production-ready until the checklist at the end passes with your own accounts.

## Set up

1. **Supabase.** Create a project. In the SQL editor run `supabase/migrations/0001_schema.sql`, `0002_security.sql`, `0003_vector.sql`, then `0004_operations.sql` in order. Migration 0004 adds admin-managed AI mode controls and the verified payment-event ledger used by revenue analytics.
2. In Authentication: enable **Email** only, turn **Confirm email** on, keep every other provider off,
   set minimum password length to 10, and add your site's `/verify-email` and `/reset-password` to the redirect URLs.
3. **API**
   ```bash
   cd backend
   python -m venv .venv && source .venv/bin/activate
   pip install -r requirements-dev.txt
   cp .env.example .env      # fill it in
   set -a && source .env && set +a
   pytest && uvicorn app.main:app --reload
   ```
4. **Web**
   ```bash
   cd frontend
   npm install
   cp .env.example .env.local   # public values only
   npm run typecheck && npm run dev
   ```
5. Register, verify your email, then make yourself admin in the SQL editor:
   `update profiles set role='admin' where email='you@example.com';`
6. In **Admin**, set model prices. Unpriced models do not count towards spend limits.

You need at least Supabase, Tavily and one model provider. Model Council needs two models.

## Deploy

- **API on Render:** use `render.yaml` (Docker). Set `CORS_ORIGINS` and `APP_URL` to your web address.
  Check that guest rate limiting sees real visitor IPs behind Render's proxies (`TRUST_PROXY`).
- **Web on Vercel:** root directory `frontend`, add the three `NEXT_PUBLIC_` variables.
- **Paystack:** create plans, put their codes in the API variables, and point the webhook to `/billing/webhook`.
- **Worker:** runs inside the API by default. To separate it, set `RUN_WORKER=0` and run `python -m app.worker`.

## How it is built

```
frontend/  Next.js, TypeScript, Tailwind, Supabase Auth
backend/app/
  router.py  classifies the task and ranks models      llm.py    streaming, retry, fallback
  engine.py  search answers, council, research, agents  web.py    search, safe page fetch
  files.py   uploads and PDF/DOCX export               core.py   auth, plans, credits, limits
  api_*.py   endpoints                                 worker.py background jobs
supabase/   migrations and SQL tests
```

Security: browsers can only read their own rows; all writes go through the API, which scopes every query
by user. Provider keys stay on the server. Page fetching blocks private addresses. Web and file text is
marked as untrusted, which lowers prompt-injection risk but cannot remove it. Agents have no tools that
act outside Vision.

## Differences from the brief

- Own lightweight Tailwind components instead of shadcn/ui.
- Own provider layer instead of LiteLLM or the Vercel AI SDK.
- Job queue in Postgres instead of Redis. Rate limits are in memory, so run **one API instance**.
- **Not built:** Enterprise team workspaces and organisation controls. These remain a separate product phase and must not be represented as available.
- **Now supported when the Render Docker image is used:** OCR for images and scanned PDFs (Tesseract + Poppler), plus sampled video-frame analysis (FFmpeg) alongside optional speech transcription. Non-Docker deployments need equivalent system packages installed.
- Admins can edit mode availability, labels and credit costs in the `mode_overrides` JSON setting.
- Revenue analytics count only verified Paystack `charge.success` webhook events. Totals are stored in minor currency units (for NGN, kobo); they are gross collections, not net revenue after fees/refunds.
- PDF export supports Latin script; use DOCX for other scripts.
- Model Council and comparison compare answers. They do not measure which model is more accurate.
- Add your privacy policy and terms before opening registration.

## Launch checklist

- [ ] Apply all four Supabase migrations, including `0004_operations.sql`.
- [ ] `npm run build` succeeds (the uploaded archive has no `node_modules` or lockfile; install dependencies first).
- [ ] Register, verify, sign in, reset password
- [ ] Each configured model answers; disable one key and confirm fallback
- [ ] Citations open the right pages
- [ ] A second account cannot open the first account's chats or files
- [ ] Deep Research, agents, compare and council finish; exports open
- [ ] Upload each file type; verify OCR on scanned PDFs/images and sampled-frame video analysis on the deployed Docker API
- [ ] A Paystack test payment upgrades the plan once; cancelling downgrades it
- [ ] Delete an account and confirm its files are gone
- [ ] Check phone and desktop, light and dark, keyboard only, and install as an app
