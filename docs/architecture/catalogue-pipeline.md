# Catalogue import pipeline

- **Date:** 2026-11-09 · **Status:** approved design, not built. Built **first** (data-sources §11.4): day blocks, budgets and the readiness report all read from it.
- **Scope:** India first. The code and the tables stay global (any country code, any currency).
- Tables named here are defined in [database.md](database.md).

## 1. Shape

- Code lives in `backend/catalogue/`. It shares settings, database helpers, Pydantic models and the AI module with the API in `backend/app/`, so nothing is written twice.
- One command line: `python -m catalogue <command> [--city <slug>] [--dry-run]`.
- It runs in **GitHub Actions** on a schedule (section 6) or by hand with the "Run workflow" button. It can also run on your PC for one city.
- It connects to Postgres as **`catalogue_importer`**. That role can touch only the catalogue, blocks, routing and bookkeeping tables, never trips or profiles (enforced by grants and RLS in migration 7).
- Every run writes a row to `import_runs` (job, city, status, counts, errors). A failed run never leaves half-written rows: each city is written in **one transaction**.

## 2. Rules every job follows

1. **Idempotent.** Re-running updates rows in place and never duplicates. Upsert keys: `destinations.slug`; `places (destination_id, wikivoyage_listing_key)` and `(destination_id, wikidata_id)`; `photos (place or destination, commons_file)`; `place_prices (place_id, audience, source)`; `day_blocks.key`.
2. **Provenance.** Every stored fact keeps its source URL, the revision ID where one exists, and the date it was read.
3. **Polite fetching.** User-Agent `VoyageHub/<version> (<website>; <project email>)`. Wikimedia: at most 3 requests at once, at most 200 a minute, wait out `Retry-After` on HTTP 429. Only the standard Commons thumbnail widths (500, 960, 1280…). Timeouts on every call. No blocking sleeps in the API; the batch job may wait between requests.
4. **Never guess.** A missing value stays empty, and the app says "Not available".

## 3. The jobs

| # | Command | Reads | Writes | Notes |
|---|---|---|---|---|
| 1 | `fetch-wikivoyage` | Wikivoyage parse API: the city page (plus district pages for big cities) | `destinations`, `places`, Wikivoyage `place_prices`, `place_hours`, Sleep/Eat price samples | Parses `{{see}}`, `{{do}}`, `{{sleep}}`, `{{eat}}` templates: name, coordinates, Wikidata ID, hours, price, `lastedit`, revision ID. Prices are parsed into minor units + currency; unparseable text stays out (logged) |
| 2 | `enrich-wikidata` | `wbgetentities` (batches of 50) | coordinates when Wikivoyage has none, P18 image name, P1435 heritage → `is_unesco` and `fee_body` (ASI / state), type → `kind`, CC0 description fallback | **No SPARQL**: the query service is moving to a new backend from ~16 Nov 2026 |
| 3 | `wikipedia-summary` | REST `page/summary`, Action API `extracts` as fallback | `destinations.wiki_summary`, its URL and timestamp | Refreshed monthly |
| 4 | `photo-candidates` | Wikidata P18, Commons Quality/Featured/Valued images, Commons geosearch ≤ 150 m | `photos` with status `candidate` | Applies the data-sources §4.1 rules: licence allow-list (CC0, PD, CC BY / BY-SA 2.0–4.0, FAL), long side ≥ 2,000 px for heroes and ≥ 1,280 px otherwise, aspect 4:3 to 2:1, no panoramas over 2.5:1. Author HTML stripped |
| 5 | `photo-copy` | approved photos | Supabase Storage `photos/<id>/500.jpg` and `1280.jpg`; `photos.storage_path` | Only after **you** approve a photo. Says "cropped" when a crop was applied |
| 6 | `fees` | `backend/catalogue/fees/*.csv` (in git, typed by you from the official notice) | official `place_prices` with `set_by` and the notice URL and date | **ASI first.** Finding the current official ASI list is a task in that session: the newest notification found is from Aug 2018, and a revised list was *proposed* in Sep 2026 (not verified). State-protected sites (Jantar Mantar and Albert Hall in Jaipur are state monuments per Wikidata) come from each state's archaeology department, the same way. Official fees beat Wikivoyage prices (the `place_prices_visible` view) |
| 7 | `routing` (monthly) | Geofabrik India `.osm.pbf` → `osmium extract` with the city's bounding box (+ day-trip places) → OSRM `foot` and `car` | `travel_times` (every place pair, both modes) | Runs in the Action using the official OSRM and osmium Docker images. Credit "© OpenStreetMap contributors"; the table is supplied under the ODbL on request |
| 8 | `areas` | places with coordinates + `travel_times` | `areas`, `places.area_id` | Greedy clustering: a place joins an area when it is ≤ ~1.2 km on foot from the area's centre. Plain Python, no ML library |
| 9 | `draft-blocks` | areas, places, a per-type duration table (palace 90–120 min, museum 60–90, temple 30–45…; you can edit it in `backend/catalogue/durations.yaml`) | `day_blocks` (`draft`), `day_block_stops` | 1–3 blocks per area by time of day and interest; full-day blocks for day trips. Slot rules from data-sources §11.1 |
| 10 | `block-text` (nightly) | a block's stops and their **source text only** | `day_blocks.title`, `intro`, stop `tip`s, `model_id`, `prompt_version` | Groq `gpt-oss-120b` → `gpt-oss-20b` → Cloudflare Workers AI, strict JSON schema, then Pydantic. **Budget guard:** reads `ai_usage` and uses at most ~50% of today's *remaining* tokens per model, so app users keep the rest. Stops cleanly when the budget is used and continues the next night |
| 11 | `auto-check` | blocks with text | `status = auto_checked`, or `draft` with reasons in `check_failures` | See section 4 |
| 12 | `price-bands` | Wikivoyage Sleep/Eat samples ≤ 2 years old | `price_bands` (stay per room-night, food per person-meal; budget/mid/premium) | Needs ≥ 2 samples per band, otherwise no row (the app says "Not available"). Band edges from the city's Wikivoyage price key where it has one |
| 13 | `cost-estimate` | price anchors + World Bank ICP 2021 category levels (stored in `backend/catalogue/icp_2021.csv` with its source URL) | `cost_estimates` per band and category, with method, sources and year | A city with too few anchors is scaled from a well-covered city in the same price zone (data-sources §9.5). Always labelled "Estimate" in the app |
| 14 | `readiness` | everything above | `import_runs.report`, plus a local HTML report | Section 5 |
| 15 | `fx` (daily) | Frankfurter v2 (one call, base EUR, all currencies); ExchangeRate-API open as fallback | `fx_rates` | Stores the date and provider exactly as returned; never overwrites history |
| 16 | `photo-check` (monthly) | Commons `imageinfo` for every approved photo | `photos.last_checked_at`; a photo whose file is gone or whose licence changed goes back to `candidate` (hidden) | Never replaced by another place's photo |

## 4. Automatic checks (job 11)

A block becomes `auto_checked` only when **all** of these pass. Otherwise it stays `draft` and `check_failures` lists why.

- Every stop is an `active` place of the same destination **with coordinates**.
- Each stop has an approved photo with an allowed licence, or the block accepts the placeholder (counted in the readiness report).
- The slot fits each stop's known hours and closed days. Stops with unknown hours are allowed but never first or last in a block.
- Walking inside the block ≤ the pace limit; no single hop over ~30 min.
- **Text rules** (code, not AI):
  - every number in the AI text appears in that stop's source text ("built in 1799" passes, "entry ₹50" fails);
  - capitalised names match a catalogue name or the city, otherwise the sentence is dropped;
  - word limits (title ≤ 8 words, intro ≤ 60, tip ≤ 30);
  - none of "best", "must", "cheapest", "guaranteed" and similar claims;
  - no prices, opening hours or URLs in AI text at all (they are shown from the catalogue).

## 5. Readiness report (job 14)

One row per candidate city. A city is **ready** when all of these hold (data-sources §8, plus the block rule):

| Check | Threshold |
|---|---|
| Wikivoyage article status | usable, guide or star |
| Mappable sights (active places with coordinates) | ≥ 10 |
| Approved hero-quality photos for the destination | ≥ 3 |
| Approved blocks | enough for **≥ 3 full days** (morning + afternoon, or full-day) |
| Currency | in Frankfurter |
| Shown, not required | prices ≤ 2 years (goal ≥ 3), hours ≤ 2 years, photo placeholders used, fares missing ("Fare: Not available" everywhere in v1) |

**Compute these from the base tables, not from `places_visible`:** the importer's policies allow every row, so through the (invoker) views it sees removed places and stale data too. Filter explicitly (`status = 'active'`, destination published, hours and prices not older than 2 years where the rule applies).

The report is stored in `import_runs.report` and rendered to a local HTML file (`backend/catalogue/out/`, gitignored: no heavy generated files in git). The launch list is the set of Indian cities you publish from it.

## 6. Review and approval

**Statuses**

| Thing | Flow | What the app sees |
|---|---|---|
| Destination | `draft → ready → published` | only `published` |
| Photo | `candidate → approved` or `rejected` | only `approved` |
| Day block | `draft → auto_checked → claude_reviewed → owner_approved`; any of them → `needs_recheck` | the planner uses only `owner_approved` (enforced by RLS for the backend role) |
| Collection, story | `draft → reviewed → published` | only `published`; a story needs `reviewed_at` before publishing |

**The flow for one city**

1. `python -m catalogue export-review --city jaipur` writes a local bundle in `backend/catalogue/out/review/jaipur/`: a Markdown file listing every block with its stops' source rows, and an HTML page with photo candidates as thumbnails.
2. **Claude review** in a Claude Code session (your Pro plan, no API cost): Claude reads the bundle and writes `jaipur.review.md`, flagging invented claims, odd orders, wrong areas, tone problems and doubtful photos.
3. `python -m catalogue mark-reviewed --city jaipur --flags jaipur.review.md` moves unflagged blocks to `claude_reviewed` and stores the flags in `review_notes`.
4. **You** read the flags and a sample in the HTML, then:
   - `python -m catalogue approve --city jaipur [--except <block keys>]` approves the rest of the blocks;
   - `python -m catalogue approve-photos --city jaipur <photo ids>` (or click a status in the Supabase dashboard for single fixes).
   Approvals record your name and the time.
5. `python -m catalogue publish --city jaipur` runs the readiness check and refuses unless it passes.

**When sources change** (weekly and monthly refresh)

- Prices, hours and photos update in place. Nothing needs regenerating, because blocks never store them. The 2-year rule is applied when they are read (row policies on `place_hours` and `place_prices`, seen through the two `*_visible` views).
- A stop removed, or its coordinates moved more than ~200 m: its blocks become `needs_recheck` and are hidden until re-drafted and approved.
- Source text changed a lot, or the prompt version was bumped: the block's text is regenerated and goes back through review.

## 7. Schedule (GitHub Actions, `.github/workflows/`)

| When (UTC) | Workflow | Jobs | Minutes (estimate) |
|---|---|---|---|
| Daily 16:45 | `fx.yml` | `fx` | ~1 |
| Daily 20:30 (02:00 IST) | `blocks-nightly.yml` | `block-text` within the token budget, then `auto-check` | ≤ 10 |
| Weekly (Mon 21:30) | `catalogue-weekly.yml` | `fetch-wikivoyage` + `enrich-wikidata` for pages whose revision changed | ~10 |
| Monthly (1st, 21:30) | `catalogue-monthly.yml` | full refresh, `wikipedia-summary`, `photo-check`, `routing`, `areas`, `price-bands`, `cost-estimate`, `readiness` | ~60–90 |
| Manual | `catalogue-manual.yml` | any command for one city (inputs: command, city) | — |

- **Budget:** about 30 + 300 + 40 + 90 ≈ **460 of the 2,000 free minutes a month** (private repo).
- **Side effect:** the daily writes keep the free Supabase project from pausing after 7 idle days.
- **Secrets** (GitHub encrypted secrets, names only): `CATALOGUE_DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_STORAGE_KEY` (a storage-scoped key for photo uploads, decided in Phase B), `GROQ_API_KEY`, `CF_ACCOUNT_ID`, `CF_AI_TOKEN`, `CONTACT_EMAIL`.
- **Failure:** a failed workflow emails you (GitHub's default) and records `import_runs.status = failed` with the error. Nothing half-written is published.

## 8. Not verified yet

- The ASI fee list's official location and date; state department sources.
- OSRM's licence page, memory use on a city clip, and the Geofabrik India extract size and download time inside a 2-core, 7 GB GitHub runner.
- How a storage upload key can be scoped to the `photos` bucket only (Supabase Storage policies vs the service-role key): decided in Phase B so the service-role key stays out of GitHub.
- Token counts per block (the ~1,250 estimate) and Cloudflare's Neurons-to-tokens conversion (Phase C benchmark).
- GitHub's scheduled-workflow behaviour for private repos (delays at busy times; whether schedules pause after long inactivity).
