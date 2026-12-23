# Vision API

Send `Authorization: Bearer <Supabase access token>`. Errors are `{"error": "message"}`.

| Endpoint | Methods | Purpose |
|---|---|---|
| `/health` | GET | Status |
| `/chat` | POST | Streamed answer (guests: quick search only) |
| `/conversations`, `/conversations/{id}` | GET; GET, POST (share), DELETE | History |
| `/share/{token}` | GET | Public shared chat or collection |
| `/compare`, `/compare/{id}/prefer` | GET, POST | Model comparison (Premium) |
| `/council` | POST `{question}` | Model Council (Premium) |
| `/jobs`, `/jobs/{id}` | GET, POST `{question, kind: research or agent}`; GET, DELETE | Background work |
| `/export/{research or conversation}/{id}/{pdf or docx}` | GET | Downloads |
| `/documents`, `/documents/{id}` | GET, POST (multipart `file`); DELETE | Files, 10 MB maximum |
| `/library/search?q=` | GET | Semantic or keyword search |
| `/collections`, `/collections/{id}` | GET, POST; POST (share), DELETE | Collections |
| `/bookmarks`, `/bookmarks/{id}` | GET, POST; DELETE | Saved answers, sources, notes |
| `/news?q=&source=` | GET | News from the past week |
| `/preferences` | GET, PUT | Personalisation |
| `/me` | GET, DELETE `{confirm: email}` | Dashboard, account deletion |
| `/models` | GET | Available models, setup state and admin-configured AI mode labels/availability/credit costs |
| `/graph` | GET, POST `{conversation_id}`, DELETE | Knowledge graph |
| `/billing/checkout`, `/billing/webhook` | POST | Paystack |
| `/keys`, `/keys/{id}` | GET, POST; DELETE | Developer keys (Enterprise) |
| `/admin/analytics, models, providers, users, settings, announce` | various | Admins only |

## `/chat`

```json
{"query": "…", "mode": "quick", "conversation_id": null, "model_id": null,
 "document_ids": [], "urls": [], "filters": {"days": 7, "domains": ["example.com"]}}
```

Modes: `quick reasoning coding writing data learning translation summarize documents`.

Events: `status`, `notice`, `sources`, `model`, `delta`, then `done` (cleaned full text, citations,
related questions, ids) or `error`. Replace streamed text with `done.content`.

## Developer API

```bash
curl -X POST "$API/v1/answer" -H "Authorization: Bearer vsn_…" \
  -H "Content-Type: application/json" -d '{"query": "What is pgvector?"}'
```

Returns `content`, `sources`, `model_id`, `latency_ms`, `cost_usd`. One credit per call.

## Admin-managed AI modes

The `mode_overrides` system setting can be edited from Administration → Settings. Each key must be one of the built-in modes (`quick`, `reasoning`, `coding`, `writing`, `data`, `learning`, `translation`, `summarize`, `documents`). Each value may contain `enabled` (boolean), `credits` (integer 1–50), and `label` (1–40 characters). The API enforces disabled modes and configured credit costs server-side.

## OCR and video frames

The Render Docker image installs Tesseract, Poppler and FFmpeg. Image uploads receive OCR text where possible; scanned PDFs are OCR-processed for up to 12 pages when text extraction finds no text. Video uploads sample up to four resized frames and include them with optional speech transcription for vision-capable models. Non-Docker deployments must install the equivalent system packages.

## Payment analytics

After applying `0004_operations.sql`, verified Paystack `charge.success` webhooks are recorded idempotently in `payment_events`. Admin analytics reports gross payment totals in minor units by currency; it does not estimate net revenue or fees.
