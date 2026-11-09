# VoyageHub v2: architecture (Part 2 + 3)

- **Date:** 2026-11-09 · **Status:** design approved by the owner on 2026-11-09. The migrations are written as files and **not applied** anywhere.
- **Builds on:** [`PRODUCT.md`](../../PRODUCT.md), [`docs/DESIGN.md`](../DESIGN.md), the [screen plan](../design/screen-plan.md), the [feature inventory](../design/feature-inventory.md) and the [data-source research](../research/data-sources.md) (Parts 1–1c, all decisions approved).

| Doc | What it answers |
|---|---|
| [catalogue-pipeline.md](catalogue-pipeline.md) | How cities, places, photos, fees and day blocks get into the database, get checked and get approved |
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
│ (RN CLI)   │  reads catalogue, │ Postgres (RLS on every table)│                                              │ plan assembler, AI,   │
│            │  edits own trips  │ Auth (email code, Google)    │                                              │ weather, FX, links,   │
│            │                   │ Storage (photos)             │                                              │ account deletion      │
│            │ ──────────────────┼──────────────────────────────┼─────────── HTTPS, user JWT ───────────────▶  │                       │
└────────────┘                   └──────────────────────────────┘                                              └──────────┬────────────┘
                                                                                                                          │ timeouts, cache,
                                                                                                                          ▼ circuit breakers
                                                              Groq → Groq 20b → Cloudflare Workers AI · MET Norway · Frankfurter · (later) Viator, Travelpayouts
```

- The **app never calls an external API** and never holds a secret key. It talks to Supabase (with the public anon key and the user's login) and to our backend.
- The **backend never trusts the app**. It checks the login token on every user request and then acts *as that user*, so the same database rules (RLS) protect it too.
- The **catalogue is built offline**. The app and backend only read what you approved.

## Decisions

| Need | Choice | Why, and the honest limit |
|---|---|---|
| Backend hosting | **Google Cloud Run**, request-based billing, min 0 / max 2 instances, **$1 spend cap** (owner choice, 2026-11-09) | Fast cold starts (seconds). Cloud Run's native spend cap became generally available on 12 Oct 2026: at the cap it pauses the service (requests get errors until next month or until you lift it). **Small overages before the pause are still billed**, so the limit is "about $1", not exactly $0. Container images live in Artifact Registry, which the cap does *not* cover: keep one image and a cleanup policy (0.5 GB is free). Needs a billing account with a card at deploy time. |
| Scheduled jobs | **GitHub Actions cron** | Private repo: 2,000 free minutes a month; planned use is about 500. You get a "Run workflow" button, logs and an encrypted secrets store. The deciding reason: a runaway import running on Cloud Run would eat the same $1 cap and could pause the app's backend. |
| Photo storage | **Supabase Storage**, two sizes (500 px for cards, 1280 px for hero and gallery), long cache headers | Free plan: about 1 GB stored and 5 GB of downloads a month, and it stops rather than bills (no card on the free plan). If downloads run out, the app falls back to the Commons file at a standard width, then to the placeholder: both are already in the design. Cloudflare R2 was rejected: it needs a card and isn't capped. |
| Routing (walk and road times) | **OSRM**, open source, run **only inside the monthly import job**, on a small clip of the India OpenStreetMap extract per city | No hosted service whose terms we'd depend on (the FOSSGIS terms couldn't be read). We treat the stored travel-time table as an ODbL derivative database to be safe: credit "© OpenStreetMap contributors" and supply the table under the ODbL to anyone who asks. OSRM's licence and the extract size are checked on their own pages in that build session. |
| Backend database access | Direct Postgres connection (Supavisor pooler) as role `api_server`. For user actions it switches to `authenticated` with that user's token claims | Lets the backend save a whole plan in one transaction, and **RLS still applies**, so a coding mistake can't read someone else's trip. |
| Import job database access | Its own role `catalogue_importer`, allowed to touch only catalogue and bookkeeping tables | Least privilege. The all-powerful service-role key never goes into GitHub. |
| Service-role key | Backend environment only, used for one thing: the Auth Admin "delete user" call | Account deletion (Google Play requirement). |
| AI when a plan is generated | **None in v1.** Plans are assembled by code from your approved day blocks; block titles become day titles | The Planner (S15) has no free-text "wish" field, so a "personal touch" AI call has nothing personal to add. Plans can't fail on AI quota, and S18 takes seconds. Live AI is used only for Stay/Food text and packing lists, both cached. **Skipped for now:** the personal-touch call; add it if a wish field is added. |
| AI provider chain | Groq `openai/gpt-oss-120b` → Groq `openai/gpt-oss-20b` → Cloudflare Workers AI (free) → honest error | From the approved research. No provider trains on our prompts. Gemini's free tier is never used for real users. Model names live in configuration. |

## What you'll need to sign up for, and when

Nothing is needed for this design. In the build:

| When (build-order phase) | Sign-up | Why |
|---|---|---|
| A (backend skeleton) | A **Supabase dev project** (free) + you apply the migrations after review | Somewhere real to run them |
| B (catalogue) | A **project contact email** | The User-Agent that Wikimedia and MET Norway require |
| B/C (block text, AI benchmark) | **Groq** (free) and **Cloudflare** (free, Workers AI token) | Block text, Stay/Food text, packing lists |
| G (activities, flights) | **Viator** affiliate (self-serve), **Travelpayouts** | Live tour prices, cached flight prices. The cards stay hidden until then |
| H (deploy) | **Google Cloud** billing account + the $1 spend cap; **Cloudflare Pages** site | Backend hosting; privacy policy and account-deletion pages for Google Play |
| Before public launch | One paid, no-training AI tier with a hard cap (decided after the benchmark) | The free AI tiers serve a closed beta, not a public launch |

## Dependencies to approve later (nothing is installed now)

- **Backend (Python 3.11):** `fastapi`, `uvicorn`, `pydantic-settings`, `httpx` (every outbound call, with timeouts), `psycopg` + `psycopg-pool` (Postgres), `PyJWT[crypto]` (verify Supabase tokens), `pillow` (photo resizing), `mwparserfromhell` (reading Wikivoyage listing templates); dev: `pytest`, `respx` (fake HTTP in tests), `ruff`.
- **Catalogue job tools in CI only:** the official OSRM and osmium Docker images inside the GitHub Action.
- **Mobile:** `@supabase/supabase-js`, a native Google sign-in package, an offline storage package, MapLibre React Native (map stage), a Custom Tabs package, a view-to-image package (share image), bottom sheet + gesture packages.

Each is asked for, with its maintenance and licence checked, in the session that needs it.

## Not verified in this design

- **The migrations have not been executed.** The planned local dry-run in a `postgres:17` container could not run: Docker Desktop needs WSL, and WSL isn't installed on this PC. They were checked by reading and by a database-review pass. Phase A applies them to a dev project first, after your review.
- Supabase specifics: the real `auth` schema, the pooler's transaction mode with `set local role`, and the current token signing method (JWKS).
- AI JSON reliability, latency and tokens per call (Phase C benchmark).
- Where ASI publishes its current fee list (the latest notification found is from 2018; a revised list was *proposed* in Sep 2026).
- OSRM's licence and memory needs, the Geofabrik India extract size, the Cloud Run cap's minimum amount, and GitHub's scheduled-workflow rules for private repos.
