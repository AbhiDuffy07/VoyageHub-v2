# Full v1 build order

- **Date:** 2026-11-10 · **Status:** approved plan; Phase B revised on 2026-11-10 (global pipeline, rule-based approval). Estimates are **±30%** and count Claude-and-owner session time, not your review time outside sessions (calibration, spot-checks, phone tests).
- **Session** = one focused 2–4 hour sitting, one branch, ending with lint, type-check and tests run and reported (CLAUDE.md "How we work").
- **🔑** = needs a sign-up · **📦** = needs a dependency approval · **⚠️** = needs your approval for a Supabase change, deploy or push.

## Order and why

The catalogue comes first (data-sources §11.4): the planner, budgets and the readiness report all read from it. The backend comes before the mobile screens that need it. Shared mobile components come before screens (CLAUDE.md design rules). Partner features (Viator, flights) come last because the app works without them.

## Phase A · Foundations (3 sessions, ~9 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| A1 | Backend skeleton: `settings`, `errors` envelope, `health`, pytest + ruff, Dockerfile; `.env.example` | 3 | 📦 fastapi, uvicorn, pydantic-settings, pytest, ruff |
| A2 | Supabase dev project; you apply the migrations after review (done: 1–9 are applied); run `rls_test.sql` against a **local** Postgres first if WSL/Docker is set up by then, otherwise on the dev project; fix what fails | 3 | 🔑 Supabase dev project · ⚠️ applying migrations |
| A3 | `auth` (JWKS verification), `db.as_user` / `as_server`, a spike proving `set local role` + claims through the pooler | 3 | 📦 psycopg, psycopg-pool, PyJWT |

## Phase B · Catalogue pipeline (18 sessions, ~70 h; revised 2026-11-10)

Design: [catalogue-pipeline.md](catalogue-pipeline.md). Global from day one; India first. The pipeline lives in its own **public** repo `voyagehub-catalogue` (sessions marked *pipeline*). ⚙️ = the job runs unattended on GitHub's machines once that session is done. Hours are estimates (49–91).

| # | Session (repo) | Hours | Gates |
|---|---|---|---|
| B0 | Docs: fix database.md, rewrite catalogue-pipeline.md, update api-contract, backend, README, data-sources, build-order and CLAUDE.md (main) | 3 | your approval of the CLAUDE.md change |
| B1 | New public repo: layout, ruff and pytest, CLI, run log, polite Wikimedia client, Postgres connection with TLS, CI hardening (*pipeline*) | 4 | 📦 httpx, mwparserfromhell, respx, psycopg, pydantic · new public repo · project contact email |
| B2 | `discover` from the Wikivoyage dump: tree → country (territories with their own ISO code count as countries), Wikidata check, every article kept, counts per country ⚙️ **Built** (voyagehub-catalogue PR #2; real numbers in catalogue-pipeline.md section 12) | 4 | |
| B3 | `fetch-listings`: **collect everything** from every article: all listing types (see, do, buy, eat, drink, sleep, go, other) with all their fields, and all standard section texts, each with source, revision, licence and attribution; prices in minor units, hours, Sleep/Eat samples, district pages ⚙️ **Built:** B3-0 (slug registry in `data/slugs.json`, voyagehub-catalogue PR #3) and B3a (PR #4) are merged; B3b (tiered prices, hours, quality flags, Unicode keys) is done locally and awaits review. Real numbers in catalogue-pipeline.md section 12.1 | 4 → ~13.5 (re-estimated 2026-11-11: B3-0 1 h, B3a 6 h, B3b 6.5 h; Phase B ~70 → ~79 h) | |
| B4 | `enrich-wikidata` ⚙️ **Built** (voyagehub-catalogue PR #6) + `wikipedia-summary` ⚙️ **Built** (PR #8). Plan addition (owner, 2026-11-12): count how many attractions have a dated entry fee on Wikidata (P2555); result: 479 of 58,826, 20 dated, **not used** (official sources only). Real numbers in catalogue-pipeline.md section 12.2 | 3 → ~16 (re-estimated 2026-11-12) | |
| B4c | `derive-timezone` ⚙️ **Built** (PR #9): the IANA time zone of each destination from its coordinates (`tzfpy` 2.1.1, exact pin, owner-approved), `timezone_basis: coordinates`, only where Wikidata gives no single zone for the place; credit "Time zones: timezone-boundary-builder, © OpenStreetMap contributors, ODbL". Found in the B4 world run: 14,687 of 24,917 destination rows had no time zone while `destinations.timezone` is NOT NULL; after the step 78 remain. **Blocks B15** until PR #9 is merged | ~3 (new) | 📦 tzfpy (approved) |
| B5 | `photo-candidates` + scoring rules ⚙️. Choice order (owner, 2026-11-12): Wikidata P18 first, then Commons Quality, Featured and Valued images, then the best by size, shape and distance | 4 | |
| B6 | Auto-approve, overrides and the spot-check report ⚙️. **No calibration by the owner** (decision 2026-11-12): the pipeline's author reviews about 30 sample photos and records the result | 3 | |
| B7 | **Deferred (owner, 2026-11-12).** `routing`: Geofabrik, osmium, OSRM city clips, labelled fallback ⚙️. Also here, not in B3: Wikivoyage listings without coordinates may be matched to OpenStreetMap places, only under strict rules (same normalised name, same city, compatible type), never guessing | 5 | CI images · licence check |
| B8 | `areas` + `draft-blocks` + duration table ⚙️. Until B7, travel times are straight-line distance × a detour factor, always labelled "estimate" | 5 | |
| B9 | Block text from facts + AI module (`generate_json`, provider chain, budget guard) + nightly polish ⚙️ | 5 | 🔑 Groq, Cloudflare Workers AI |
| B10 | `auto-check` and automatic block checks ⚙️. **No calibration by the owner** (decision 2026-11-12): the pipeline's author reviews a sample of blocks and records the result | 4 | |
| B11 | `price-bands` + `cost-estimate` (ICP data file) ⚙️. Builds the Sleep/Eat bands and the per-city attraction price range for the price display rule, fresh samples first and "approximate" when older or undated ones are needed, middle of the spread only (catalogue-pipeline.md, owner ruling 2026-11-12); B13 shows it with the "Check on official site" link | 4 | |
| B12 | `readiness` + automatic publish and unpublish ⚙️ | 3 | |
| B13 | `publish-static`: JSON Schema, files with per-section licences, Pages upload, manifest ⚙️ | 5 | 🔑 Cloudflare account (sign-up did not ask for a card, verified by the owner on 2026-11-11; the account exists and nothing else is set up yet) |
| B14 | Workflows, schedules, concurrency, secrets, failure emails, Supabase keep-alive, the 60-day rule fix ⚙️ | 3 | secrets added by you |
| B15 | Migration 13 (catalogue revoke; was "migration 10" until 2026-11-24, "migration 11" until 2026-11-26 and "migration 12" until 2026-11-29) + RLS test updates + importer login script (main) | 4 | ⚠️ you apply migration 13 and run the login script · **blocked until B4c is done:** `destinations.timezone` is NOT NULL and B4 leaves 14,687 destination rows without a time zone |
| B16 | Proving batch end to end: Jaipur, Agra, Varanasi, Udaipur, Kochi (swap one if thin), calibration rounds | 4 | your spot-check time |
| B17 | India wave and fixes from real data ⚙️ | 3 | |

**Milestones** (the order is built so the first one is useful on its own):

1. **Browsable catalogue (~40 h):** B0–B6 and B12–B15. Proving batch, then India, published unattended with places, photos and summaries (`plannable: false`).
2. **Blocks (~14 h):** B8–B10 (B7 is deferred). Cities become plannable, with travel times labelled "estimate".
3. **Estimates and rollout (~11 h):** B11, B16, B17.

**Later waves (owner decision 2026-11-10).** B2 already keeps every Wikivoyage article, typed and counted, so these cost nothing to keep; their content is built later: **itineraries first**, then travel topics, airports, stations, dive guides, phrasebooks and events; and OpenStreetMap `diet:vegetarian` / `diet:vegan` tags on restaurants (from the Geofabrik extracts that B7 already downloads) for a vegetarian-friendly filter.

**Your time outside sessions:** about 2–3 h of calibration once, 15–30 minutes a week of spot-checks, about 30 minutes per new wave.

**Machine time** (estimates): India ~1–2 days once the code exists; the world ~2–4 weeks of unattended waves, mostly routing (~250 runner-hours).

## Phase C · Planner (6 sessions, ~20 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| C1 | AI benchmark with real keys: JSON validity, latency, tokens per call; pick the Cloudflare model | 3 | 🔑 keys from B9 |
| C2 | Assembler: filters and slot filling, with the Jaipur golden test. **Input is the published `cities/<slug>.json`** (pipeline revision, 2026-11-10), not database rows | 5 | |
| C3 | Assembler: travel legs, meals, rest, checks, free time | 4 | |
| C4 | Budget lines + FX use; `POST /v1/plans` saving in one transaction. **Saving part done 2026-11-24** (branch `feat/trips-favourites-account`): `POST /v1/plans` saves a draft's choices, rebuilt from the catalogue; `GET/DELETE /v1/trips`, `/v1/favourites`; migration 10 (user data by slug, applied 2026-11-26). Follow-up (branch `feat/plans-idempotency-followup`): `Idempotency-Key` on `POST /v1/plans`, migration 11 (`plan_save_keys`, applied 2026-11-27). Budget lines and FX still to do. | 4 | ✅ migration 11 applied 2026-11-27 |
| C0 | **Done 2026-11-23 (owner request, ahead of order):** `POST /v1/plans/draft`: AI picks catalogue block ids (Groq → Gemini → OpenRouter), a rules fallback when no AI answers, `check_plan` + `build_draft`, in-memory per-minute and per-hour limits. Not saved. See backend.md section 4a. | — | |
| C5 | Limits (`plan_requests`, per-minute); `regenerate`. **Rate limiting is built here, together with `POST /v1/plans` (C4):** per-user 60 requests/minute (in-memory window), 5 plans/day, one generation in flight. Until then no endpoint is rate limited (the PR #10 security review flagged this). | 4 | |

## Phase D · Other backend features (5 sessions, ~17 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| D1 | `ext_cache`, circuit breaker; weather (MET → Open-Meteo flag) | 3 | |
| D2 | `fx` daily job + `POST /v1/fx/convert` (half-even, ISO exponents) | 3 | |
| D3 | Link pattern table (hand-tested list) + suggestions endpoints | 4 | phone test of links |
| D4 | Packing suggestions | 3 | |
| D5 | Account deletion; security review of every endpoint (`ecc-security-review`). **Account deletion done 2026-11-24:** `DELETE /v1/me` (session re-check with Supabase, then the Auth Admin delete). The all-endpoint review is still to do. | 4 | ⚠️ you add `SUPABASE_SERVICE_ROLE_KEY` |

## Phase E · Mobile foundations (7 sessions, ~22 h)

| # | Session | Hours | Gates |
|---|---|---|---|
| E1 | Supabase client + session storage; backend base URL **and the catalogue base URL (Cloudflare Pages)** from build config (replaces the `10.0.2.2` shortcut in `mobile/src/config.ts`); a small catalogue file loader with ETag caching (RTK Query) | 3 | 📦 supabase-js + storage |
| E2 | Email-code sign-in (S02, S03), S04 pending action | 4 | |
| E3 | Native Google sign-in (`signInWithIdToken`) | 3 | 📦 Google sign-in · Google Cloud OAuth client (🔑) |
| E4–E7 | Shared components: Button, IconButton, Card, Header, Section, Chip, TextField, SearchField, BottomSheet, Skeleton, EmptyState, ErrorState, OfflineBanner, Toast, Tag, **MoneyText**, DestinationCard, TripCard, Ticket, TimelineItem, DaySelector, ProgressBar, BreakdownBar, BarChart, CurrencyPicker | 12 | 📦 bottom sheet + gestures |

**E1 also handles the open Dependabot alerts in `mobile/`** (8 read on 2026-11-10; alert 9 appeared by 2026-11-14, so 9 in all). Owner decision 2026-11-14: **no `Gemfile` changes**, because this PC has no Ruby and a version change could not be tested. Only the `minimatch` alert is fixed in code; the owner dismisses the rest on GitHub as tooling that is not shipped in the app.

| Alerts | Package | Where | Outcome and reason |
|---|---|---|---|
| 8 (medium) | `minimatch` | `mobile/package-lock.json`, dev only | **Fixed** (branch `chore/mobile-dependabot`): an npm `overrides` entry puts `minimatch` 11.0.1 under `@typescript-eslint/typescript-estree`, the only parent that pulled in the vulnerable 10.x (its latest release still asks for `^10`). The other copies are 3.1.5, outside the affected range (7.0.0 to below 11.0.1). Lint, type-check and tests pass. 11.0.1 adds one small package, `@isaacs/nonrecursive-glob-match`. |
| 4 (high), 5, 6 (low) | `concurrent-ruby` | `mobile/Gemfile`, iOS CocoaPods only | **Dismissed, not changed.** Build tooling on a developer machine only; the gem is never shipped in the app. The template pins it `< 1.3.4` and the reason is not recorded, so raising it needs `pod install` on a Mac. Patched in 1.3.7. Revisit when iOS work starts. |
| 1, 2, 3 (medium) | `activesupport` | `mobile/Gemfile`, iOS CocoaPods only | **Dismissed, not changed.** Same reason. Patched in 7.2.3.1 (a lower bound of `>= 7.2.3.1` is the future change). |
| 9 (high) | `activesupport` | `mobile/Gemfile`, iOS CocoaPods only | **Dismissed, not changed.** Same reason. The only fix for the 8.x line is 8.0.5.2, but `cocoapods-core` 1.17.0 requires `activesupport < 8` (rubygems.org, checked 2026-11-14), so it cannot be applied while we use CocoaPods. |
| 7 (low) | `deepmerge` | `mobile/package-lock.json`, dev only | **Dismissed.** No patched version exists (affects 4.2.0 to 4.3.1). It is pulled in by the React Native CLI and Jest config, not by the app. |

- **Verification not possible here:** the Ruby gems can only be proven on a Mac (`bundle install`, `pod install`); nothing in them was changed.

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
| B Catalogue pipeline (revised) | 18 | 70 |
| C Planner | 5 | 20 |
| D Other backend | 5 | 17 |
| E Mobile foundations | 7 | 22 |
| F Mobile screens | 26 | 89 |
| G Map and partners | 4 | 14 |
| H Ship | 5 | 18 |
| **Total** | **73** | **~259** |

At three sessions a week that is roughly five to six months. Phases B and E can run in parallel weeks if you want visible app progress while the catalogue fills (E needs only Phase A).

## Before public launch (not in the hours above)

- Choose the paid, no-training AI fallback with a hard cap (after the C1 benchmark).
- PRODUCT.md wording from data-sources §11.4 (waiting for your approval).
- Apply to affiliate programmes once the Play listing or website exists.
