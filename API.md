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
| `/models` | GET | Available models and setup state |
| `/graph` | GET, POST `{conversation_id}`, DELETE | Knowledge graph |
| `/report` | POST `{reason, content}` | Report generated content (rate-limited) |
| `/billing/checkout`, `/billing/webhook` | POST | Paystack |
| `/keys`, `/keys/{id}` | GET, POST; DELETE | Developer keys (Enterprise) |
| `/admin/analytics, models, providers, users, settings, announce` | various | Admins only |

## `/chat`

```json
{"query": "…", "mode": "quick", "conversation_id": null, "model_id": null,
 "document_ids": [], "urls": [], "filters": {"days": 7, "domains": ["example.com"]}}
```

Modes: `quick reasoning coding writing data learning translation summarize documents`.

Events: `status`, `notice`, `v_sources`, `model`, `delta`, then `done` (cleaned full text, citations,
related questions, ids) or `error`. Replace streamed text with `done.content`.

## Developer API

```bash
curl -X POST "$API/v1/answer" -H "Authorization: Bearer vsn_…" \
  -H "Content-Type: application/json" -d '{"query": "What is pgvector?"}'
```

Returns `content`, `sources`, `model_id`, `latency_ms`, `cost_usd`. One credit per call.
