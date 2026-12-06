# FastAPI backend

- **Date:** 2026-11-10 · **Status:** approved design; the auth, database and error parts are built (Phase A), the rest is not built.
- **Where:** `backend/` (Python 3.11). The API is `backend/app/`. **Revised 2026-11-10:** the catalogue jobs no longer live in this repo. They are in the separate public repo `voyagehub-catalogue` ([catalogue-pipeline.md](catalogue-pipeline.md)), which shares no code at run time. The AI module is built in the pipeline repo first (session B9) and copied into `backend/app/ai/` when the API needs it (Phase C/D), so each repo stays self-contained.
- **Endpoints:** [api-contract.md](api-contract.md). **Tables:** [database.md](database.md).

## 1. What the backend is for (and what it isn't)

The app reads the catalogue and edits its own trips **directly in Supabase**, protected by RLS. The backend exists only for work that needs a secret, a transaction across many tables, or an outside API:

- assembling and saving a plan (S18), and regenerating it;
- Stay/Food and other suggestions (S11, S21), and packing suggestions (S25);
- weather (S11), currency conversion (S22–S24), flight quotes and tours (later in v1, after sign-ups);
- account deletion (S05).

## 2. Layout

```text
backend/
  app/
    main.py          FastAPI app, routers, error handlers, CORS off (mobile only)
    settings.py      pydantic-settings: every setting from environment variables
    auth.py          verify the Supabase JWT (JWKS), give the route a user id
    db.py            psycopg pool; `as_user(claims)` and `as_server()` transactions (sync, `def` endpoints)
    errors.py        one error envelope; raw exception text never leaves the server
    limits.py        per-user rate limit + daily plan limit
    routers/         plans.py, trips.py, destinations.py, fx.py, account.py, health.py
    adapters/        catalogue.py (city JSON loader), weather.py, fx.py, viator.py, flights.py, cache.py, breaker.py, http.py
    ai/              client.py (provider chain, built), prompts.py (plan draft prompt, built), budget.py (token guard, later)
    planner/         schemas.py, validate.py (check_plan), rules.py (no-AI fallback), assemble.py (build_draft),
                     service.py (draft flow + cache), all built 2026-11-23 for /plans/draft; money.py, links.py later
  (the import jobs are in the separate repo voyagehub-catalogue, see catalogue-pipeline.md)
  tests/             pytest; respx fakes every outside HTTP call
  .env.example       variable names only
  Dockerfile         one small image for Cloud Run
```

## 3. Requests, auth and the database

- **Auth.** Every user endpoint requires `Authorization: Bearer <Supabase access token>`. `auth.py` verifies the signature against Supabase's published keys (JWKS, cached; the URL is derived from `SUPABASE_URL`), plus expiry, audience `authenticated` and issuer. Checked on Supabase's docs 2026-11-09: the project signs with **ES256** (P-256), keys at `/auth/v1/.well-known/jwks.json`. Accepted algorithms are ES256 and RS256 only (never HS256 or `none`). A token must carry `exp`, `sub`, `aud = authenticated`, `iss = <SUPABASE_URL>/auth/v1`, `role = authenticated`, and must not be anonymous. The key list is cached 5 minutes (an unknown `kid` re-fetches at most every 30 s); Supabase's own caches add up to ~20 minutes, so a revoked key can stay trusted briefly (redeploy to clear ours). A bad or expired token → 401 `unauthorized`; a key list we cannot use → 503 `service_unavailable`. "Cannot use" means unreachable, not JSON, empty or malformed; that is an outage, never a bad token, so the app does not sign everyone out when Supabase has a bad moment. After such a failure `GuardedKeys` (in `auth.py`) answers 503 at once for 10 s without calling the network, so a Supabase outage cannot tie up the worker threads (the health check shares them). An unknown `kid` in a healthy key list stays a 401. A token carries only the claims `verify_access_token` checked: `db.as_user()` accepts only the `AuthenticatedUser` it returns.
- **Acting as the user.** `db.as_user()` opens a transaction as `api_server`, then runs `set local role authenticated` and `set_config('request.jwt.claims', <verified claims>, true)`. Inside it, **every RLS policy applies exactly as it does for the app**: the backend can only see and change that user's trips.
- **Sync on purpose (decision, 2026-11-09).** `app/db.py` uses psycopg's *sync* pool, and every endpoint that touches the database is a plain `def`, which FastAPI runs in a thread pool. Reason: psycopg's async API cannot run on Windows' default event loop, and development happens on Windows. Do not switch these to `async def` or to an async driver without the owner's approval. This is a recorded exception to the general async rule in `.claude/rules/python/fastapi.md`. How an endpoint that needs both the database and an outside call is shaped is still open (Phase C/D).
- **Acting as the server.** `db.as_server()` stays `api_server` and (revised 2026-11-10) writes only the ops tables (caches, AI usage, plan requests, FX). It no longer reads the catalogue: blocks, travel times, prices and places come from the published city JSON (`adapters/catalogue.py`, `httpx` with a timeout, cached in memory per file ETag). The `destinations` registry in Supabase is still checked when a trip is saved.
- **Trip ids are created by the backend** (`uuid4`) and inserted without `RETURNING`, because the trip's read policy depends on the owner row that a trigger adds in the same statement.
- **Validation.** Every request and response body is a Pydantic model with limits (lengths, ranges, ISO codes, 1–14 days, `budget_minor > 0`). The database checks the same rules again.

## 4. Plan assembly (`planner/`, no AI)

Follows data-sources §11.1. Input: destination, optional dates or N days, travellers, budget (minor + currency), interests, pace.

1. **Load** the destination's file `cities/<slug>.json` (revised 2026-11-10): its approved blocks (auto-checked by the pipeline's rules), their stops (with hours, closed days and visible prices), travel times, `price_bands`, `cost_estimates`. A city whose file says `"plannable": false` is refused with `destination_not_available`.
2. **Filter** blocks: interests overlap; the month is in `good_months` (when dates are set); every stop is open on that weekday (where known); entry prices fit the day's activity share of the budget.
3. **Fill each day's slots:** morning → lunch → (rest when `avoid_midday_heat` in a hot month) → afternoon → evening. Pace sets the count: relaxed 2 blocks, standard 2–3, packed 3. No block repeats in a trip.
4. **Travel between blocks** from `travel_times`: walk when ≤ ~1.2 km (time + 5 min buffer), otherwise auto/taxi = free-flow road time × 3 + 10 min. Each leg says "Fare: Not available".
5. **Meal slots** name an area, a dish type and a price band from `price_bands`, never a business.
6. **Check:** every stop inside known hours; no day over the pace limit; no hop over ~30 min. On failure, try the next candidate block (a small search, a few blocks a day).
7. **Free time.** When the library runs out (long trips), the day gets honest "Free afternoon: no more checked plans for this city" slots, never invented stops.
8. **Budget lines** (`trip_budget_lines`): stay, food, activities and transport per day from `cost_estimates` × days × travellers in the band that fits the budget, converted to the trip currency with the dated rate. Activities add up the visible entry fees. All are labelled `basis = 'estimate'` with a `source_note`. Flights only when a real cached quote exists.
9. **Save** in one `as_user` transaction: trip → days → activities (block tips as `ai_text`, `source = 'plan'`) → budget lines. Cover photo = the destination's hero photo.

Deterministic for the same inputs (seeded by the inputs), so tests can pin exact plans. A Jaipur fixture built from the data-sources §11.1 sample day is the first golden test.

### 4a. Plan draft with AI (`POST /v1/plans/draft`, built 2026-11-23)

The owner asked for an AI planner ahead of the code-only assembler above. It is a separate,
non-saving endpoint; sections 4.1–4.9 still describe the saving `POST /v1/plans` (C2–C4).

1. **Load** the city through `adapters/catalogue.py`: sync `httpx`, 6 s timeout, each file cached with its ETag (re-checked at most once a minute, `304` reuses it; on a network error the last good copy is served for up to an hour, otherwise 503 `catalogue_unavailable`; after a failure that file is not fetched again for 30 s, so a catalogue outage answers at once instead of waiting 6 s per request). An index with neither `cities` nor `shards` is 503. A sharded index re-checks each shard file once a minute (fine at today's flat 88-city index; revisit if shards grow). The slug is checked against the catalogue pattern before any URL is built, and file paths named in the index must stay under `v1/`. The index tier and the file tier must both be `plannable`, with at least one usable block (slot `morning`/`afternoon`/`full_day`, known minutes); otherwise 422 `destination_not_available`. A slug not in the index is 404.
2. **Cache** (in memory, per instance, LRU 256, 24 h): key = sha256 of slug, city file version (ETag), days, pace, sorted interests, `PROMPT_VERSION`, `AI_MODELS`. Shared across users (drafts carry no user data). Only validated **AI** drafts are stored. **Rules drafts are not cached**, so AI answers return as soon as a provider recovers.
3. **AI** (`ai/client.py`) gets only `id | slot | title | minutes | day_trip | stop names` for the city's usable blocks, plus days, pace and interests. It answers `{"days": [{"title", "blocks": [{"id", "note"}]}]}`.
4. **`check_plan`** (`planner/validate.py`, pure): exactly N days; every id exists in this city's usable blocks (case-exact); no id twice; a day is `full_day` alone or at most one `morning` then one `afternoon`; day minutes ≤ pace cap (relaxed 300, standard 420, packed 540), except a `day_trip` block alone; an empty day only when no unused block could fill it; AI text has no prices or currency, links, durations or distances, or clock times, and has length caps (title 60, note 160). Errors are never fixed silently.
5. On errors: **one repair call** with the error list. Still wrong → the rules fallback with reason `ai_invalid` (owner decision 2026-11-24; logged by count only, since the errors quote AI text). The AI's answer is never patched.
6. **Rules fallback** (`planner/rules.py`): when no provider is configured (`no_providers`), every provider fails or time runs out (`all_failed`, also during the repair), or the AI's plan is still invalid after the repair (`ai_invalid`), each day takes the first unused `morning` block that fits the cap, then the first unused `afternoon` block that fits what's left; a still-empty day takes a `full_day` block (or a day-trip block too long to pair). Always catalogue order within a slot. No AI text. It passes the same `check_plan` and `build_draft`; `generated_by.provider = "rules"`. Rules drafts are not cached. Only if the rules plan fails `check_plan` (not seen in the sweep of all 70 plannable cities × 1/3/7 days × 3 paces): 502 `plan_invalid` after an `ai_invalid` answer, otherwise 503 `ai_unavailable`.
7. **`build_draft`** (`planner/assemble.py`, pure) copies every fact from the catalogue: block title, slot, minutes, walk_km, day_trip, intro, stops (coordinates, minutes, each stop's own place photo or `null`), cost (both sides, label, complete, note). Day cost per side = sum only when every block total is known and in one currency; else `null`. Credits list every photo shown. The AI adds only day titles and notes (`title_from_ai`, `note_from_ai`). An unknown id raises; it is never skipped.

### 4b. Saving a draft (`POST /v1/plans`, built 2026-11-24; part of C4)

The app saves the draft the user chose. It sends only the choices (block ids, the AI's day titles and notes, trip settings). Facts have no field in the body (`extra="forbid"` at every level), so anything factual the app tries to send is a 422, never stored.

1. Per-minute limit (`PlanLimits.check_request`).
2. **Idempotency-Key** (optional header, a UUID; migration 11, added 2026-11-26). If this user stored the key in the last 24 hours, answer `201` with that trip and `Idempotent-Replayed: true`, before the catalogue is read and before the trip cap, so a retry after a catalogue change or at 200 trips still gets its trip. The same key with a different body (sha256 of the validated body) is 422 `idempotency_key_reused`. Without the header nothing below changes.
3. `CatalogueClient.get_city(slug)` (plannable only), **before** any database transaction (db.py rule: no outside calls inside one).
4. `check_plan` again, with the same rules as the draft. Any error → 422 `plan_rejected`, logged by count only. With `provider: "rules"`, titles and notes sent are dropped first (rules plans have no AI text).
5. `build_draft` rebuilds names, minutes, stops, coordinates, prices, photos and credits from today's catalogue (`trips/service.py: build_trip`, pure). Each block snapshot is measured the way Postgres measures `details::text` (UTF-8, `", "` and `": "`); over 16 KB is 422 `plan_too_large` before any transaction. **Known gap (owner-accepted 2026-11-26):** Postgres can print a decimal number differently from Python (for example without an exponent), so a snapshot within a few bytes of 16 KB can still fail the database check as a 500. Snapshot numbers are coordinates and minutes, so this needs a block that is already almost exactly 16 KB.
6. One `as_user` transaction (`trips/store.py`, fixed SQL strings, values only as parameters). With a key, it first deletes this user's keys older than 24 hours (so they don't pile up), and last inserts the key with `on conflict (user_id, key) do nothing`. If another save with the same key committed first, nothing is inserted, the whole save rolls back, and the backend reads the key again and answers with the winner's trip (or 409 `conflict` "Please try again." if that trip was deleted in between). Then the `trips` row (uuid from the backend, no `RETURNING`; `plan_generator` `ai-draft` or `rules`, `plan_model` = the provider or null, `catalogue_version` = the city file's ETag), `trip_days` (the AI's title only; a catalogue title is rebuilt when read), one `activities` row per block (`kind = 'sight'`, `source = 'plan'`, `block_key`, `place_key` of the first stop, `ai_text` = the AI note, `details` = the block snapshot without AI text). Any failure rolls the whole save back.
7. Reading (`GET /v1/trips/{id}`, `trips/read.py`) turns the snapshots back into the draft's day and block shape. Only `source = 'plan'` activities are read; a user-added activity has no snapshot and gets its own endpoints later. Day titles, minutes, costs and credits use the same helpers as `build_draft` (`day_title`, `day_cost`, `credits_for` in `planner/assemble.py`), so a saved trip shows exactly what the draft showed. A snapshot that doesn't parse is a logged 500, never a silently skipped block.

Lists use keyset pagination on `(created_at, id)` with an opaque base64 cursor, joined through `trip_members` so the user's own membership rows drive the query. Budget lines and FX (the rest of C4) are not built yet.

## 5. AI module (`ai/`)

- One function: `generate_json(messages, schema_model, *, time_left=None) -> (schema_model, provider_name)` (built 2026-11-23). `time_left` is what remains of the request's own deadline.
- **Providers** come from `AI_MODELS` in order (revised 2026-11-23, owner request). Default: `groq:openai/gpt-oss-120b,gemini:gemini-flash-latest,openrouter:openrouter/free`. Gemini's alias and OpenRouter's free router were checked that day; free-tier model names change, so they live in config. A provider whose key is not set is skipped. All are called through plain `httpx` against OpenAI-compatible `/chat/completions` endpoints (key in the `Authorization` header, never in the URL), so no SDKs. Cloudflare can be added later as one line in `PROVIDER_URLS` plus `AI_PROVIDER_NAMES`.
- For each provider: `response_format: json_object` (supported by all three; correctness comes from **our** Pydantic validation, not the provider) → on timeout, connection error, 429, any non-200, non-JSON or the wrong shape, move to the next provider. One attempt per provider per request: no retry storms. `Retry-After` puts that provider on hold (1–600 s, default 60); a timeout (only when the call had the full 25 s), connection error or 5xx holds it for 30 s, so a dead provider does not cost 25 s on every request (a bad answer does not hold it). Per call `AI_TIMEOUT_SECONDS` (25). **One 55 s deadline per request**, started before the catalogue fetch and shared by the answer and its repair (`time_left`); a provider is not started with under 10 s left, and running out of time counts as "every provider failed", so the rules path answers.
- **Threads:** the endpoint is a plain `def`, so each draft holds one of the thread pool's workers (anyio default 40, the same as Cloud Run concurrency) for up to 55 s. Many drafts at the same moment on one instance could delay other `def` endpoints. Not limited yet; a cap on concurrent AI calls is the fix if it shows up.
- Logs: provider, outcome label, latency, token counts. Never the key, the prompt, the reply, a response body or exception text. `httpx`/`httpcore` loggers are held at WARNING.
- **Budget guard** (`budget.py`): before a call, check `ai_usage` for today against the model's daily and per-minute token limits (Groq free: 200,000 a day, 8,000 a minute per model). After a call, add the real token counts. The nightly block batch stops at ~50% of what's left.
- **Cache** (`ai_cache`): key = sha256 of every input the model receives + model + prompt version. Only validated output is stored.
- **Where AI is used in v1:** the plan draft (section 4a; revised 2026-11-23, it was "never at plan time"); block text (nightly batch); Stay/Food text per destination × category × band; packing lists per destination × month × length band (1–3, 4–7, 8–14 days) × sorted activity kinds. Gemini's and OpenRouter's free tiers are used only as plan-draft fallbacks, because those prompts hold catalogue rows and days/pace/interests only, never user data (the earlier rule "never Gemini's free tier for real users" is relaxed for this case only).
- **Prompt rules:** the model receives only catalogue rows and source text; it may only pick IDs from lists it is given; prices, hours and URLs are never in its output.

## 6. Adapters (`adapters/`)

| Adapter | Source → fallback | Cache | Timeout |
|---|---|---|---|
| Weather (S11 "weather now") | MET Norway `locationforecast/2.0/compact` (coordinates ≤ 4 decimals) → Open-Meteo **only while `OPEN_METEO_ALLOWED=true`** (no ads or subscriptions) → "Weather not available" | `ext_cache` until MET's `Expires` (≥ 3 h); Open-Meteo 1 h | 6 s |
| FX | `fx_rates` (filled daily by the job) → live Frankfurter v2 → ExchangeRate-API open (its credit link is returned and must be shown) → last stored rate with its older date → "Conversion not available" | table | 6 s |
| Viator (tours) | Basic Access API, behind `VIATOR_API_KEY`; feature off until sign-up | `ext_cache` ≤ 1 h (Viator's rule) | 8 s |
| Flights | Travelpayouts Data API, behind `TRAVELPAYOUTS_TOKEN`; feature off until sign-up | `ext_cache` 24 h and never past the quote's `expires_at` | 8 s |
| Booking links | fixed URL patterns in `planner/links.py` (site → template with city/date placeholders), hand-tested on a phone; never AI-made | — | — |

- **Weather, v1 (owner decision 2026-12-06):** the trip forecast and "typical weather" come from **Open-Meteo only** (`GET /v1/weather`, see `api-contract.md`), with an **in-memory** cache (lost on restart; fine for v1). The MET Norway row above is the plan for "weather now" if the app ever earns money, when Open-Meteo's free non-commercial terms stop applying: then use MET Norway or a commercial Open-Meteo plan.
- **Shared pieces:** `http.py` (one `httpx.AsyncClient`, the User-Agent `VoyageHub/<version> (<website>; <CONTACT_EMAIL>)`, timeouts always set), `cache.py` (`fetch_cached(key, ttl, fetcher)` over `ext_cache`; it survives Cloud Run scaling to zero), `breaker.py` (5 failures or timeouts in a row → skip that source for 3 minutes, then try once).
- Wikipedia is not called by the API: the summary is stored at import time.

## 7. Limits

| Limit | How |
|---|---|
| 5 plans per user per day (S18 "today's plan limit") | count today's `plan_requests` rows; 429 `plan_limit_reached` |
| One generation in flight per user | partial unique index on `plan_requests (user_id) where status = 'running'`; 409 `generation_in_progress`. A `running` row older than 2 minutes is marked `failed` first, so a crashed instance never blocks a user |
| 60 requests per minute per user, all endpoints | in-memory sliding window (`app/limits.py`, built 2026-11-23; used by every user endpoint since 2026-11-24, one shared count per user). `shortcut: counts per Cloud Run instance (max 2), reset on restart; move to a DB counter if instances grow` |
| 10 new AI plan drafts per hour per user (`PLAN_AI_PER_HOUR`) | same in-memory window, counted only on a cache miss; 429 `plan_limit_reached`. Interim until the DB-backed daily limit above (C5) |
| 200 saved trips per user (`MAX_TRIPS_PER_USER`) | counted inside the save transaction; 409 `trip_limit_reached` (security review 2026-11-25: one account must not fill the free database) |
| AI tokens | budget guard (section 5) |
| Wikimedia, MET | the jobs' polite-fetch rules; the API makes no Wikimedia calls |

## 8. Errors and failure

- **One envelope** for every response (project rule): `{"data": …, "error": null}` or `{"data": null, "error": {"code": "plan_limit_reached", "message": "You've reached today's plan limit."}}`. Messages are plain, safe and never raw exception text. The full exception is logged server-side with a request id (also returned in the `X-Request-Id` header).
- Codes and statuses are listed in [api-contract.md](api-contract.md).
- **Database errors are logged without their message.** psycopg messages can carry user input (`Key (email)=(x) already exists`, `invalid input syntax for type uuid: "x"`), and a traceback prints them too. So only the class name, the SQLSTATE and the request path are logged (`errors.py`). Validation errors log the field and the kind of problem, never the submitted value. Connection trouble → 503 `service_unavailable`; any other database error → 500 `internal_error`.
- A failed outside call degrades only its own part: weather down → "Weather not available" in that fact; FX down → typed amounts only + "Conversion not available".
- Timeouts: AI 25 s per provider (`AI_TIMEOUT_SECONDS`) with a 55 s overall cap (S18 gives up at 60 s); catalogue 6 s; weather, FX and partners 6–8 s.
- Specific codes (`catalogue_unavailable`, `ai_unavailable`, `plan_invalid`, `destination_not_available`, `plan_limit_reached`, …) are raised as `ApiError` subclasses (`errors.py`): each carries its status, code and a safe message. Its constructor text goes to the log only.

## 9. Account deletion (S05)

`DELETE /v1/me` with `{"confirm": "DELETE"}` (built 2026-11-24, `routers/account.py` + `adapters/supabase_auth.py`):

1. Verify the JWT and check the confirmation word (anything else is 422).
2. **Re-check the user with Supabase:** `GET <SUPABASE_URL>/auth/v1/user` with the user's own token. It must answer 200 with the same user id; 401/403 or another id → 401 and nothing else happens. Signing out does not revoke an access token (it stays valid for about an hour), so this catches a signed-out session. (Security review of PR #10.)
3. One call to the Supabase Auth Admin API, `DELETE /auth/v1/admin/users/<id>`, with `SUPABASE_SERVICE_ROLE_KEY`. Headers (Supabase docs, checked 2026-11-25): the key always goes on `apikey`; a legacy `service_role` JWT also goes on `Authorization: Bearer`; a new `sb_secret_…` key does not, because it is not a JWT.
4. The database does the rest in that same delete: `profiles`, `favourites`, `destination_requests`, `plan_requests` and `trip_members` rows cascade; the trigger on `trip_members` deletes every trip left with no active member, which cascades to its days, activities, budget lines, expenses and packing items (checked by `supabase/tests/rls_test.sql` section 7).
5. A timeout, connection error or non-2xx in step 2, or a connection error or non-2xx in step 3 → 502 `account_delete_failed`, and **nothing is deleted**. A timeout after step 3 was sent → 502 `account_delete_unconfirmed` (it may have worked; the app asks the user to sign in again to check) (S05: "error: nothing deleted, retry"). Key or URL not set → 503 `service_unavailable` (the admin client is not even created). 8 s timeout per call. Only status codes are logged: never the key, the token or a response body.

## 10. Configuration (environment variables; names only, in `backend/.env.example`)

| Variable | Used for |
|---|---|
| `SUPABASE_URL` | the project URL; the token issuer (`<url>/auth/v1`) and the signing-key list (`<url>/auth/v1/.well-known/jwks.json`, a path Supabase fixes in its docs) are derived from it |
| `SUPABASE_JWKS_URL` | optional override for the key-list URL; leave empty normally (an empty value counts as not set) |
| `API_DATABASE_URL` | Postgres as `api_server` through the session pooler (login `api_server.<project_ref>`, expected from Supavisor's `<role>.<tenant>` format; confirmed by the smoke test). The only database URL the backend and Cloud Run get. Written by `scripts/set_api_password.py`; the app refuses to start if it logs in as anyone else |
| `ADMIN_DATABASE_URL` | the `postgres` admin login for the migration scripts only. Never deployed |
| `SUPABASE_SERVICE_ROLE_KEY` | account deletion only (`DELETE /v1/me`). A legacy `service_role` key or a new `sb_secret_…` key; empty = account deletion answers 503. Server only, never in the app |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | AI chain; each optional (empty = that provider is skipped; none = rules-only drafts) |
| `AI_MODELS` | provider order and models, `name:model,…` (default in section 5) |
| `AI_TIMEOUT_SECONDS` (default 25) | per AI call |
| `CATALOGUE_BASE_URL` (default `https://voyagehub-catalogue.pages.dev`) | published catalogue; public, not a secret |
| `PLAN_AI_PER_HOUR` (default 10) | new AI plan drafts per user per hour |
| `CF_ACCOUNT_ID`, `CF_AI_TOKEN` | Cloudflare AI (not wired yet) |
| `CONTACT_EMAIL`, `APP_WEBSITE` | User-Agent |
| `OPEN_METEO_ALLOWED` | weather fallback switch (false once the app earns money) |
| `VIATOR_API_KEY`, `TRAVELPAYOUTS_TOKEN` | partner features; empty = feature off |
| `PLAN_DAILY_LIMIT` (default 5), `RATE_LIMIT_PER_MIN` (default 60) | limits |

The app's keys never appear here, and these never appear in the app. Settings fail fast at startup when a required value is missing.

## 11. Hosting (Cloud Run)

- One container, request-based billing, min 0 / max 2 instances, 512 MiB, concurrency 40, request timeout 60 s, in a Tier 1 region close to India that supports the free tier (picked at deploy time).
- **$1 Cloud Run spend cap** on the project (owner choice). At the cap the service pauses until next month or until you lift it. Small overages before the pause are still billed.
- One image kept in Artifact Registry, with a cleanup policy (not covered by the cap; 0.5 GB free).
- **Database connections: the real cap is 15 (deploy-phase item).** The pooler's Pool Size is 15 per user + database (Nano default; owner checked 2026-11-09). In session mode that, not the 25 in migration 9, is the real cap for `api_server`; migration 9's `CONNECTION LIMIT 25` is only a safety valve above it (the migration is frozen, so its comment about 25 is superseded by this note). The backend pool stays at 1–5 connections per instance (`POOL_MAX_SIZE` in `app/db.py`).
  - **Steady state fits:** 2 instances × up to 5 = 10 ≤ 15. Pools grow only under load: an idle instance holds 1 connection, and extra ones close after 120 s idle.
  - **Deploy overlap can exceed it:** while an old and a new Cloud Run revision run together there can be up to 4 instances × 5 = 20 > 15. Under load, some requests would wait up to 10 s for a free connection and then answer 503 `service_unavailable`.
  - **Dev and smoke tests share the same 15:** a local backend (up to 5) plus the smoke tests (up to 3) plus production load can also pass 15. Stop the local server before running the smoke tests.
  - **Options to decide in Phase H with the owner** (nothing is decided): a lower per-instance maximum (3 gives 4 × 3 = 12 ≤ 15); deploy when traffic is low; a bigger compute size, which raises the Pool Size; or the transaction-mode pooler (port 6543, prepared statements are already off, but it has not been tested).
- **TLS to the database (deploy-phase item):** every database connection now requires TLS (`sslmode=require`, forced in `app/db.py` and the admin scripts; libpq's default would quietly fall back to plain text). In Phase H switch the backend to `sslmode=verify-full` with Supabase's CA certificate (`sslrootcert=<file>`): the certificate has to ship in the container image, and its download source must be taken from Supabase's docs at that time. `verify-full` also proves the server is really Supabase's, which `require` does not.
- Deploying is Phase H and needs your approval at that time.

## 12. Not verified yet

- Whether `set local role` + claims works through the Supavisor *transaction* pooler (only the session pooler is used and tested; prepared statements are off so either works). Pool: 1–5 connections per instance, 120 s idle drop; the role's limits (15 s statements, 30 s idle-in-transaction) are migration 9 and are smoke-tested through the pooler; the real connection cap is 15, see section 11.
- A real Supabase-issued access token has never been run through `auth.py` (it is tested with locally generated ES256 keys and the live key list's shape); that needs a signed-in user.
- AI JSON validity, latency and tokens per call per provider (Phase C benchmark); whether Groq strict mode enforces `enum` values. The plan-draft AI path has only been run against fakes; no real Groq, Gemini or OpenRouter call has been made yet. Whether `gemini-flash-latest` and `openrouter/free` honour `response_format: json_object` is unverified (our validation catches it if they don't).
- **Parked (owner, 2026-11-24): `httpx2` warning.** Starlette 1.10 warns that using `httpx` with its TestClient is deprecated and suggests installing `httpx2`. Tests pass; it's only a warning. Decide (and get approval for any new dependency) before the next Starlette/FastAPI upgrade.
- **Saving and reading trips and favourites against the real database** (2026-11-24): all tests use a recording fake connection and fake stores. It needs a signed-in user (the dev project has 0 users; migration 10 is applied since 2026-11-26). The SQL itself (casts, `executemany`, keyset compare, the save-key `on conflict` wait) has not run on Postgres yet; the save-key policies and grants have (RLS test, 2026-11-26).
- **The real Supabase admin delete and `/auth/v1/user` check** have only run against a fake. The header rules come from Supabase's docs; a real run needs the key in `backend/.env` and a throwaway account.
- AI free text (day titles, notes) cannot be proven free of invented claims: prices, links, durations and times are blocked and length is capped, but a wrong sentence can still pass.
- The Cloud Run free-tier region list and the spend cap's minimum amount.
- Viator and Travelpayouts details (India coverage, INR, display rules), at their sign-ups.
