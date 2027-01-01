# Vision, by AIOWtech

One platform. Multiple AI models. Intelligent orchestration. One excellent answer.

## Status: read this first

| Part | State |
|---|---|
| Backend logic and endpoints | 11 automated tests pass, with the database, model and search APIs faked inside the tests |
| SQL migrations 0001 and 0002 | Tested on real PostgreSQL, including isolation between users and one-time payment grants |
| Web app | Syntax-checked. Chat, Discover, Studio, Plans and sign-in previewed in a browser with sample data and stand-ins for Next.js, sign-in and Markdown. **Never installed or built with Next.js**; other screens not viewed |
| FastAPI | Not available where this was built. The server was run on Starlette, which FastAPI extends |
| pgvector migration 0003 | Not run |
| Live Supabase, model providers, Tavily, Paystack, embeddings, transcription | **Never called** |

It is not production-ready until the checklist at the end passes with your own accounts.

## Set up

1. **Supabase.** Create a project. In the SQL editor run `supabase/migrations/0001_schema.sql` through `0004_reports.sql` in order.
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
   For Android and iOS, follow [`mobile/README.md`](mobile/README.md). The mobile app uses the same API and Supabase accounts.
5. Register, verify your email, then make yourself admin in the SQL editor:
   `update v_profiles set role='admin' where email='you@example.com';`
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
mobile/    Expo, React Native, TypeScript, shared Supabase Auth and API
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
- **Not built:** Enterprise team workspaces and organisation controls, editing AI modes from the admin
  screen, revenue analytics, OCR for scanned PDFs, visual analysis of video (speech is transcribed).
- PDF export supports Latin script; use DOCX for other scripts.
- Model Council and comparison compare answers. They do not measure which model is more accurate.
- Add your privacy policy and terms before opening registration.

## Launch checklist

- [ ] `npm run build` succeeds
- [ ] Register, verify, sign in, reset password
- [ ] Each configured model answers; disable one key and confirm fallback
- [ ] Citations open the right pages
- [ ] A second account cannot open the first account's chats or files
- [ ] Deep Research, agents, compare and council finish; exports open
- [ ] Upload each file type
- [ ] A Paystack test payment upgrades the plan once; cancelling downgrades it
- [ ] Delete an account and confirm its files are gone
- [ ] Check phone and desktop, light and dark, keyboard only, and install as an app
