# VoyageHub v2: architecture (Part 2 + 3)

- **Date:** 2026-11-10 · **Status:** design approved by the owner on 2026-11-09 and revised on 2026-11-10 (global catalogue pipeline in its own public repo, static catalogue files on Cloudflare Pages, rule-based approval; see catalogue-pipeline.md). Migrations 1–10 are applied to the dev project (10, user data by slug, on 2026-11-26); migration 11 (plan save keys) is written but not applied, migration 12 (saved places) is written but not applied, and migration 13 (catalogue revoke) is planned (database.md section 9).
- **Builds on:** [`PRODUCT.md`](../../PRODUCT.md), [`docs/DESIGN.md`](../DESIGN.md), the [screen plan](../design/screen-plan.md), the [feature inventory](../design/feature-inventory.md) and the [data-source research](../research/data-sources.md) (Parts 1–1c, all decisions approved).

| Doc | What it answers |
|---|---|
| [catalogue-pipeline.md](catalogue-pipeline.md) | How cities, places, photos and day blocks are found worldwide, checked by rules, and published as static files |
| [backend.md](backend.md) | What the FastAPI service does, how it talks to AI and data APIs, and how it fails safely |
| [database.md](database.md) | Every table in plain words, who may read or write it (RLS), and the v1.1 tables already designed |
| [api-contract.md](api-contract.md) | What the mobile app reads from Supabase directly and every backend endpoint |
| [build-order.md](build-order.md) | The full v1 build in focused sessions, with hour estimates |
| [`supabase/migrations/`](../../supabase/migrations/) | 7 SQL migration files (reviewed, never applied) |
| [`supabase/tests/`](../../supabase/tests/) | Local-only stubs and an RLS test script for a throwaway Postgres |

## The picture

```text
                 ┌──────────────────────────── GitHub Actions (cron, free minutes) ───────────────┐
                 │  catalogue jobs: Wikivoyage · Wikidata · Commons · Wikipedia · fees CSV        │
                 │  OSRM routing (monthly) · day-block text (nightly, AI) · FX rates (daily)      │
                 └───────────────┬─────────────────────────────────────────────────────────────────┘
                                 │ role catalogue_importer (catalogue + ops tables only)
                                 ▼
┌────────────┐  anon / user JWT  ┌──────────────────────────────┐  role api_server (+ the user's JWT → RLS)  ┌───────────────────────┐
│ Android app│ ────────────────▶ │ Supabase                     │ ◀────────────────────────────────────────── │ FastAPI on Cloud Run  │
│ (RN CLI)   │  personal data,   │ Postgres (RLS on every table)│                                              │ plan assembler, AI,   │
│            │  edits own trips  │ Auth (email code, Google)    │                                              │ weather, FX, links,   │
│            │                   │ Storage (unused in v1)       │                                              │ account deletion      │
│            │ ──────────────────┼──────────────────────────────┼─────────── HTTPS, user JWT ───────────────▶  │                       │
└────────────┘                   └──────────────────────────────┘                                              └──────────┬────────────┘
                                                                                                                          │ timeouts, cache,
                                                                                                                          ▼ circuit breakers
                                                              Groq → Groq 20b → Cloudflare Workers AI · MET Norway · Frankfurter · (later) Viator, Travelpayouts
```

- The **app never calls an external API** and never holds a secret key. It talks to Supabase (with the public anon key and the user's login) and to our backend.
- The **backend never trusts the app**. It checks the login token on every user request and then acts *as that user*, so the same database rules (RLS) protect it too.
- The **catalogue is built offline** by the pipeline (its own public repo, `voyagehub-catalogue`) and **published as static JSON files on Cloudflare Pages**. The app and the backend planner read those files, not Supabase, so catalogue reads never use Supabase's egress. They only see what the pipeline's rules passed (rules the owner calibrated once on a sample). *The diagram above predates this change: read "catalogue jobs" as running in the pipeline repo, and add an arrow from them to Cloudflare Pages and from the app and backend to Pages.*

## Decisions

| Need | Choice | Why, and the honest limit |
|---|---|---|
| Backend hosting | **Google Cloud Run**, request-based billing, min 0 / max 2 instances, **$1 spend cap** (owner choice, 2026-11-09) | Fast cold starts (seconds). Cloud Run's native spend cap became generally available on 12 Oct 2026: at the cap it pauses the service (requests get errors until next month or until you lift it). **Small overages before the pause are still billed**, so the limit is "about $1", not exactly $0. Container images live in Artifact Registry, which the cap does *not* cover: keep one image and a cleanup policy (0.5 GB is free). Needs a billing account with a card at deploy time. |
| Scheduled jobs (revised 2026-11-10) | **GitHub Actions cron in a separate public repo, `voyagehub-catalogue`** | Public repos get unlimited minutes on 4-core / 16 GB runners; a private repo would get ~2,000 minutes a month on 2-core / 8 GB, which is too slow for a world-wide catalogue (GitHub docs, checked 2026-11-10). Still a "Run workflow" button, logs and encrypted secrets. A runaway import also stays off Cloud Run and its $1 cap. |
| Catalogue delivery (revised 2026-11-10) | **Static JSON files on Cloudflare Pages** (`*.pages.dev`), built by the pipeline | Free, unlimited static requests, no card, no bill. App reads of the catalogue no longer use Supabase's 5 GB egress. Limits: 20,000 files per site (split per continent later). R2 was rejected again: recent sources say it needs a card and has no hard cap, and its free `r2.dev` address is for development only. |
| Photos (revised 2026-11-10) | **Hotlinked from Wikimedia Commons** at standard widths, author and licence shown with every photo | No card, no storage limit. Commons allows hotlinking but does not generally recommend it, so a monthly check, the on-device image cache and the placeholder cover renamed or deleted files. Our own copies can come later by changing a URL in the city files. |
| Routing (walk and road times) | **OSRM** on small per-city clips, run **only inside pipeline jobs**, with a labelled straight-line estimate as a fallback | No hosted service whose terms we'd depend on (the FOSSGIS terms couldn't be read). We treat the stored travel-time table as an ODbL derivative database to be safe: credit "© OpenStreetMap contributors" and supply the table under the ODbL to anyone who asks. OSRM's licence and the extract size are checked on their own pages in that build session. |
| Backend database access | Direct Postgres connection (Supavisor pooler) as role `api_server`. For user actions it switches to `authenticated` with that user's token claims | Lets the backend save a whole plan in one transaction, and **RLS still applies**, so a coding mistake can't read someone else's trip. |
| Import job database access | Its own role `catalogue_importer`, allowed to touch only catalogue and bookkeeping tables | Least privilege. The all-powerful service-role key never goes into GitHub. |
| Service-role key | Backend environment only, used for one thing: the Auth Admin "delete user" call | Account deletion (Google Play requirement). |
| AI when a plan is generated | **Revised 2026-11-23 (owner request): an AI draft, catalogue-only.** `POST /v1/plans/draft` lets the AI (Groq, then Gemini, then OpenRouter free) pick and order existing block ids and write short day titles and notes. Every fact (durations, prices, stops, photos, credits) is copied from the catalogue by code. When no AI key is set, every provider fails, or the AI's plan is still invalid after one repair, a **rules path** builds the draft from the same blocks in catalogue order, so a plan never fails just because AI is down. The saving `POST /v1/plans` (C4) is still a code-only assembly. | The owner asked for an AI planner. Invented places are impossible by construction (only checked ids reach the response). Prompts carry only catalogue rows plus days, pace and interests, no user data, which is why Gemini's and OpenRouter's free tiers are acceptable here. Before 2026-11-23 the decision was "None in v1". |
| AI provider chain | **Revised 2026-11-23 (owner request):** Groq `openai/gpt-oss-120b` → Gemini `gemini-flash-latest` → OpenRouter `openrouter/free` → for plan drafts, the rules path; elsewhere an honest error. Cloudflare Workers AI can be added as one more provider later | Model names live in configuration (`AI_MODELS`). Gemini's and OpenRouter's free tiers may use prompts for training, so they get only prompts with no user data (plan drafts: catalogue rows plus days, pace and interests). Before 2026-11-23: Groq 120b → Groq 20b → Cloudflare, and "Gemini's free tier is never used for real users". |

## What you'll need to sign up for, and when

Nothing is needed for this design. In the build:

| When (build-order phase) | Sign-up | Why |
|---|---|---|
| A (backend skeleton) | A **Supabase dev project** (free) + you apply the migrations after review | Somewhere real to run them |
| B (catalogue) | A **project contact email**; a new **public GitHub repo** `voyagehub-catalogue`; a free **Cloudflare** account for Pages (checked at sign-up whether it asks for a card) | The User-Agent that Wikimedia and MET Norway require; unlimited Actions minutes; the static catalogue files |
| B/C (block text, AI benchmark) | **Groq** (free) and **Cloudflare** (free, Workers AI token) | Block text, Stay/Food text, packing lists |
| G (activities, flights) | **Viator** affiliate (self-serve), **Travelpayouts** | Live tour prices, cached flight prices. The cards stay hidden until then |
| H (deploy) | **Google Cloud** billing account + the $1 spend cap; **Cloudflare Pages** site | Backend hosting; privacy policy and account-deletion pages for Google Play |
| Before public launch | One paid, no-training AI tier with a hard cap (decided after the benchmark) | The free AI tiers serve a closed beta, not a public launch |

## Dependencies to approve later (nothing is installed now)

- **Backend (Python 3.11):** `fastapi`, `uvicorn`, `pydantic-settings`, `httpx` (every outbound call, with timeouts), `psycopg` + `psycopg-pool` (Postgres), `PyJWT[crypto]` (verify Supabase tokens); dev: `pytest`, `respx` (fake HTTP in tests), `ruff`. (`pillow` is no longer needed: photos are hotlinked.)
- **Pipeline repo `voyagehub-catalogue`:** `httpx`, `mwparserfromhell` (reading Wikivoyage listing templates), `psycopg`, `pydantic`; dev: `pytest`, `respx`, `ruff`. Rules are read with the standard library's `tomllib` and the dump with `bz2`, so no YAML or XML package.
- **Catalogue job tools in CI only:** `osmium-tool`, the official OSRM Docker image pinned by digest, and `wrangler` (pinned) to upload to Cloudflare Pages.
- **Mobile:** `@supabase/supabase-js`, a native Google sign-in package, an offline storage package, MapLibre React Native (map stage), a Custom Tabs package, a view-to-image package (share image), bottom sheet + gesture packages.

Each is asked for, with its maintenance and licence checked, in the session that needs it.

## Not verified in this design

- **The migrations have not been executed.** The planned local dry-run in a `postgres:17` container could not run: Docker Desktop needs WSL, and WSL isn't installed on this PC. They were checked by reading and by a database-review pass. Phase A applies them to a dev project first, after your review.
- Supabase specifics: the real `auth` schema, the pooler's transaction mode with `set local role`, and the current token signing method (JWKS).
- AI JSON reliability, latency and tokens per call (Phase C benchmark).
- Where ASI publishes its current fee list (the latest notification found is from 2018; a revised list was *proposed* in Sep 2026).
- OSRM's licence and memory needs, the Geofabrik India extract size, the Cloud Run cap's minimum amount, and GitHub's scheduled-workflow rules for private repos.
