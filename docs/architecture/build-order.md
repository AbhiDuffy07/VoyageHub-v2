# Full v1 build order

- **Date:** 2026-11-09 · **Status:** approved plan. Estimates are **±30%** and count Claude-and-owner session time, not your review time outside sessions (photo approval, block approval, phone tests).
- **Session** = one focused 2–4 hour sitting, one branch, ending with lint, type-check and tests run and reported (CLAUDE.md "How we work").
- **🔑** = needs a sign-up · **📦** = needs a dependency approval · **⚠️** = needs your approval for a Supabase change, deploy or push.

## Order and why

The catalogue comes first (data-sources §11.4): the planner, budgets and the readiness report all read from it. The backend comes before the mobile screens that need it. Shared mobile components come before screens (CLAUDE.md design rules). Partner features (Viator, flights) come last because the app works without them.

## Phase A · Foundations (3 sessions, ~9 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| A1 | Backend skeleton: `settings`, `errors` envelope, `health`, pytest + ruff, Dockerfile; `.env.example` | 3 | 📦 fastapi, uvicorn, pydantic-settings, pytest, ruff |
| A2 | Supabase dev project; you apply the 7 migrations after review; run `rls_test.sql` against a **local** Postgres first if WSL/Docker is set up by then, otherwise on the dev project; fix what fails | 3 | 🔑 Supabase dev project · ⚠️ applying migrations |
| A3 | `auth` (JWKS verification), `db.as_user` / `as_server`, a spike proving `set local role` + claims through the pooler | 3 | 📦 psycopg, psycopg-pool, PyJWT |

## Phase B · Catalogue pipeline (15 sessions, ~56 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| B1 | CLI skeleton, `import_runs`, polite HTTP client; `fetch-wikivoyage` for Jaipur | 4 | 📦 httpx, mwparserfromhell, respx · project contact email |
| B2 | Price parsing into minor units; Sleep/Eat samples; district pages | 4 | |
| B3 | `enrich-wikidata` (`wbgetentities`), `wikipedia-summary` | 3 | |
| B4 | `photo-candidates` with the licence, size and shape rules | 4 | |
| B5 | Review export (HTML thumbnails) + `approve-photos`; `photo-copy` to Storage | 4 | 📦 pillow · storage upload key decision |
| B6 | `fees`: find the official ASI list (and Rajasthan's for Jaipur); CSV loader | 3 | your time typing fees |
| B7 | `routing`: osmium + OSRM in a GitHub Action for one city; `travel_times` | 5 | CI Docker images · licence check |
| B8 | `areas` + `draft-blocks` + duration table | 5 | |
| B9 | AI module core (`generate_json`, providers, budget guard) + `block-text` | 5 | 🔑 Groq, Cloudflare |
| B10 | `auto-check` text and route rules | 4 | |
| B11 | `mark-reviewed`, `approve`, `publish`; Claude review of Jaipur | 3 | your approval pass |
| B12 | `price-bands` + `cost-estimate` (ICP data file) | 4 | |
| B13 | `readiness` report | 2 | |
| B14 | GitHub Actions schedules + secrets | 2 | secrets added by you |
| B15 | First Indian batch end to end (≈ 10–15 candidate cities) | 4 | your review time |

## Phase C · Planner (6 sessions, ~20 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| C1 | AI benchmark with real keys: JSON validity, latency, tokens per call; pick the Cloudflare model | 3 | 🔑 keys from B9 |
| C2 | Assembler: filters and slot filling, with the Jaipur golden test | 5 | |
| C3 | Assembler: travel legs, meals, rest, checks, free time | 4 | |
| C4 | Budget lines + FX use; `POST /v1/plans` saving in one transaction | 4 | |
| C5 | Limits (`plan_requests`, per-minute); `regenerate`. **Rate limiting is built here, together with `POST /v1/plans` (C4):** per-user 60 requests/minute (in-memory window), 5 plans/day, one generation in flight. Until then no endpoint is rate limited (the PR #10 security review flagged this). | 4 | |

## Phase D · Other backend features (5 sessions, ~17 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| D1 | `ext_cache`, circuit breaker; weather (MET → Open-Meteo flag) | 3 | |
| D2 | `fx` daily job + `POST /v1/fx/convert` (half-even, ISO exponents) | 3 | |
| D3 | Link pattern table (hand-tested list) + suggestions endpoints | 4 | phone test of links |
| D4 | Packing suggestions | 3 | |
| D5 | Account deletion; security review of every endpoint (`ecc-security-review`) | 4 | |

## Phase E · Mobile foundations (7 sessions, ~22 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| E1 | Supabase client + session storage; backend base URL from build config (replaces the `10.0.2.2` shortcut in `mobile/src/config.ts`) | 3 | 📦 supabase-js + storage |
| E2 | Email-code sign-in (S02, S03), S04 pending action | 4 | |
| E3 | Native Google sign-in (`signInWithIdToken`) | 3 | 📦 Google sign-in · Google Cloud OAuth client (🔑) |
| E4–E7 | Shared components: Button, IconButton, Card, Header, Section, Chip, TextField, SearchField, BottomSheet, Skeleton, EmptyState, ErrorState, OfflineBanner, Toast, Tag, **MoneyText**, DestinationCard, TripCard, Ticket, TimelineItem, DaySelector, ProgressBar, BreakdownBar, BarChart, CurrencyPicker | 12 | 📦 bottom sheet + gestures |

## Phase F · Mobile screens (26 sessions, ~89 h)

| Group | Screens | Sessions | Hours |
|---|---|---|---|
| Discover | S01 onboarding · S06 Home · S07/S08 Explore + filters · S09 collection · S10 story | 6 | 20 |
| Destination | S11 detail (tabs, weather, Stay/Food) · S12 gallery · S13 attraction sheet | 4 | 14 |
| Plan | S15 planner · S16/S17/S35 pickers · S18 generating | 3 | 10 |
| Trip | S19 trip detail + plan tab · edit mode (reorder, remove, undo) · S20 activity editor · S21 suggestions + Custom Tabs | 6 | 21 |
| Money | S22 budget tab · S23 expense editor · S24 insights | 3 | 10 |
| Packing and share | S25/S26 packing · S27 share (image + text) | 2 | 7 |
| Trips and profile | S32 My Trips · S33/S36 profile · S34 favourites · S05 delete · S37 legal · S41 error fallback | 2 | 7 |

Gates: 📦 Custom Tabs, view-to-image (share), offline storage. The **offline cache** (opened + upcoming trips, read-only) is built inside the Trip and My Trips sessions.

## Phase G · Map and partners (4 sessions, ~14 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| G1–G2 | Map stage: final provider check, MapView wrapper (numbered pins, route, real coordinates only) in S11, S13, S19 | 7 | 📦 MapLibre RN |
| G3 | Viator tours (S21 activities, `GET /tours`) | 3 | 🔑 Viator |
| G4 | Travelpayouts flight quote card | 4 | 🔑 Travelpayouts |

## Phase H · Ship (5 sessions, ~18 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| H1 | Cloudflare Pages static site: privacy policy, terms, account-deletion page | 4 | 🔑 Cloudflare Pages · ⚠️ deploy |
| H2 | Cloud Run deploy with the $1 spend cap, Artifact Registry cleanup, production Supabase project | 4 | 🔑 Google Cloud billing · ⚠️ deploy and Supabase changes |
| H3 | Maestro flows: browse → plan → trip; expense; packing; delete account | 4 | |
| H4–H5 | Release build, signing, Play listing data, closed beta | 6 | ⚠️ |

## Totals

| Phase | Sessions | Hours |
|---|---|---|
| A Foundations | 3 | 9 |
| B Catalogue pipeline | 15 | 56 |
| C Planner | 5 | 20 |
| D Other backend | 5 | 17 |
| E Mobile foundations | 7 | 22 |
| F Mobile screens | 26 | 89 |
| G Map and partners | 4 | 14 |
| H Ship | 5 | 18 |
| **Total** | **70** | **~245** |

At three sessions a week that is roughly five to six months. Phases B and E can run in parallel weeks if you want visible app progress while the catalogue fills (E needs only Phase A).

## Before public launch (not in the hours above)

- Choose the paid, no-training AI fallback with a hard cap (after the C1 benchmark).
- PRODUCT.md wording from data-sources §11.4 (waiting for your approval).
- Apply to affiliate programmes once the Play listing or website exists.
