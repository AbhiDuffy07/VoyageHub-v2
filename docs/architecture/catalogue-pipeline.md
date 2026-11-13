# Catalogue pipeline

- **Date:** 2026-11-10 · **Status:** approved design (revised from the 2026-11-09 version). B1 (skeleton), B2 (`discover`), B3 (`fetch-listings`), B4a (`enrich-wikidata`) and B4b (`wikipedia-summary`) are built and merged; B4c (`derive-timezone`, a B15 blocker) is an open pull request; the rest is not. Sections 3, 4, 5, 7, 12 and 13 were updated with real numbers and the owner's scope decisions of 2026-11-10 and 2026-11-12.
- **Goal:** every tourist destination and attraction in the world. **Nothing in the design is country-specific**: any country code, any currency. India is only the **rollout order**: proving batch (Jaipur, Agra, Varanasi, Udaipur, Kochi; swap one if its Wikivoyage data is thin) → all of India → neighbouring countries → every other country, wave by wave.
- **No per-item manual approval.** Photos and blocks are approved by rules that need no manual calibration by the owner (section 5, decision 2026-11-12): automatic checks plus a sample the pipeline's author reviews, then they run unattended with spot-check reports.
- **Free tiers only.** No card, no paid domain, no bill that can surprise anyone (section 11).
- Tables named here are defined in [database.md](database.md). The plan this file follows is also summarised in [build-order.md](build-order.md) (Phase B).

## 1. Shape

| Part | Where |
|---|---|
| Pipeline code and schedules | A **separate public repo**, `voyagehub-catalogue` (code under MIT; the data keeps its source licences). Public repos get unlimited GitHub Actions minutes on 4-core / 16 GB runners; private repos get about 2,000 minutes a month on 2-core / 8 GB (GitHub docs, checked 2026-11-10). This repo (`voyagehub-v2`) stays private. |
| Working data | Postgres: the existing Supabase dev project for India. When it passes ~250 MB it moves to **Neon free** (verified by the owner from Neon's docs on 2026-11-11: 1 GB per project, 100 projects, 20 GB in total across projects, and an insert that would pass the limit fails instead of billing). Every query is scoped by country, so splitting across Neon projects later is a configuration change. |
| Published catalogue | **Static JSON files on Cloudflare Pages** (`*.pages.dev`), section 9. The app and the backend planner read these, not Supabase. |
| Photos | **Hotlinked from Wikimedia Commons** at standard widths, with the author and licence shown on every photo. No copies of our own in v1. |
| Personal data | Stays in Supabase (auth, profiles, trips, favourites), unchanged. |

- One command line: `python -m catalogue <command> [--country <cc>] [--city <slug>] [--dry-run]`.
- It connects to Postgres as **`catalogue_importer`**. That role can touch only the catalogue, blocks, routing and bookkeeping tables, never trips or profiles (grants and RLS in migration 7). The owner runs the script that gives it a login.
- Every run writes a row to `import_runs` (columns: `job`, `city_slug`, `status`, `started_at`, `finished_at`, `stats`, `report`, `error`). **There is no country column: the country goes in `stats`** (for example `{"country": "IN", "places_updated": 12}`). The stored `error` is the exception's class name, plus its message only for the pipeline's own errors, which are written to be safe, because public-repo Actions logs are public and other messages can hold data or secrets. Each city is written in **one transaction**, so a failed run never leaves half-written rows.
- The two repos share nothing at run time. The contract between them is `schema/city.schema.json` (section 9).

## 2. Rules every job follows

1. **Idempotent.** Re-running updates rows in place and never duplicates. Upsert keys: `destinations.slug`; `places (destination_id, wikivoyage_listing_key)` and `(destination_id, wikidata_id)`; `photos (place or destination, commons_file)`; `place_prices (place_id, audience, source)`; `day_blocks.key`.
2. **Provenance.** Every stored fact keeps its source URL, the revision ID where one exists, its licence, its attribution text and the date it was read.
3. **Polite fetching.** User-Agent `VoyageHub/<version> (<website>; <project email>) bot`. Wikimedia: at most 3 requests at once, at most 200 a minute, wait out `Retry-After` on HTTP 429 (Wikimedia's 2026 API limits: 200 requests a minute for a compliant bot, concurrency 3). Only the standard Commons thumbnail widths. Timeouts on every call.
4. **Never guess.** A missing value stays empty and the app says "Not available". Estimates are always labelled as estimates.
5. **Open licences only.** Wikivoyage, Wikidata, Commons and OpenStreetMap, plus official open datasets per country later (the ASI fee list first). No scraping of any site whose terms forbid it.

## 3. Discovering every destination in a country

Wikivoyage decides *what counts as a destination*. Wikidata supplies facts and IDs. (Wikidata alone returns millions of settlements with no travel content.)

1. **The Wikivoyage dump.** The dated file `enwikivoyage-<date>-pages-articles.xml.bz2` (about 133 MB; the `latest` name moves, so it is not used) is downloaded once per dump cycle, checked against the SHA-1 Wikimedia publishes in the same folder, and stream-parsed with the standard library. Parsing costs no API calls. The 2026-11-01 dump holds **34,821 articles** and 34,153 redirects (measured in B2). Wikimedia makes a dump on the 1st of each month (folders 20260201 to 20261101 seen on 2026-11-10).
2. From each article it reads: the type and status template (for example `{{usablecity}}`, `{{guidecountry}}`), the parent from `{{IsPartOf|…}}` (a one-parent tree; the last tag wins), and the listings.
3. **Country assignment.** Walk up the tree to the nearest article of type `country`, then confirm with Wikidata (`P17` country, `P297` ISO code, `P421` time zone). The article's Wikidata ID comes from `pageprops`, 50 titles per request. If the two disagree the city is logged and **not** guessed. Two rules refine this (owner decisions, 2026-11-10):
   - **Territories.** A dependent territory that has its own ISO 3166-1 code counts as its own catalogue country with that code (Puerto Rico PR, Guam GU, French Polynesia PF). Wikidata then names the sovereign state for its places (Bora Bora: France), which is accepted. Where Wikivoyage has no country article for a territory (Puerto Rico is a region, Gibraltar a city), the nearest page in the parent chain whose Wikidata item has exactly one ISO code becomes the country. Disputed places (Sevastopol, East Jerusalem) stay in `conflicts.csv` with no country and are not published. Places claimed by an unrecognised state with no ISO code (Abkhazia, Transnistria) keep the tree's country, labelled unconfirmed or conflict.
   - **Overrides.** `overrides/country_iso.csv` in the pipeline repo gives a country its code when Wikidata cannot (the Netherlands: Wikidata keeps `NL` at deprecated rank on the country item). Every override needs a written reason.
4. **Candidates:** city, district and park articles at usable, guide or star status. Measured in B2 on the 2026-11-01 dump: **10,841 candidates** worldwide, of which **9,166 cities** (8,420 usable, 719 guide, 27 star), 914 districts and 761 parks, in 235 countries and territories. The design's earlier figure of 9,206 cities came from live category counts (8,472 usable cities on 2026-11-10; the dump is nine days older). Outline cities, districts and parks (14,076) stay in the working data and are published only if they pass readiness.
5. **Between dumps.** The weekly job re-fetches pages whose revision changed (API `recentchanges`), so data is never more than a week old.
6. **Every article is kept** in the working data, not only the candidates (`articles.jsonl`, one row per article, with a role). Continents, countries and regions are needed to browse World → country → region → city and for their overview text. Itineraries, travel topics, airports, stations, dive guides, phrasebooks and events are kept, typed and counted, and marked for a **later wave** (itineraries first). Rural areas are marked `review` because their place in the catalogue is not decided. A continent is the nearest continent page in the parent chain, left empty when the chain does not reach one.
7. **Slugs.** The Wikivoyage **page ID** is the stable key (with the Wikidata ID kept too), because Wikivoyage renames pages. A slug is lowercase, ASCII-folded and hyphenated, is assigned once and never changes. A renamed page keeps its old slug and the new title is recorded. On a later collision only the newcomer gets the country suffix. Every collision and rename is logged (`slug_events.csv`). The loader upserts on the page ID and never updates an existing slug.
   - **Where the slug registry lives (decided by the owner, 2026-11-10).** `out/` does not survive on GitHub runners, so the registry (page ID → slug, latest title) is a committed data file, `data/slugs.json` in the pipeline repo (public data: titles and slugs only). It changes only through a reviewed pull request, made after each by-hand `discover` wave. The unattended weekly jobs **never assign slugs**, so they never need to write it. After B15 the database column `destinations.slug` (unique, never updated) becomes the source of truth: `discover` reads existing slugs by page ID from the database before assigning new ones, and the file stays as a backup export.
   - **Built (B3-0, voyagehub-catalogue PR #3, merged 2026-11-11).** `discover` reads and writes `data/slugs.json` (`--data-dir` changes the folder) and stops with an error if the file is missing (`--init-registry` only for a genuine first run). The old `out/discover/slugs.json` is no longer read. The first registry has 10,841 entries.

**Honest limit.** "The world" means what open data covers. Thin countries can later be enriched from other-language Wikivoyages (same licence) and from OSM `tourism=*` objects that carry a Wikidata tag. That is a later wave and is not in the first estimate.

## 4. The jobs

| # | Command | Reads | Writes | Notes |
|---|---|---|---|---|
| 1 | `discover` | the dump | `destinations` (draft), country and parent links | Section 3. Any country |
| 2 | `fetch-listings` | dump and changed pages (parse API) | `places`, `place_prices` (Wikivoyage), `place_hours`, Sleep/Eat price samples, and the per-article section texts | **Collects everything** (owner decision 2026-11-10), because every page is parsed anyway. All listing types (`{{see}}`, `{{do}}`, `{{buy}}`, `{{eat}}`, `{{drink}}`, `{{sleep}}`, `{{go}}`, other) with all their fields: name, alternative name, address, coordinates, phone, website, hours, price, Wikidata ID, description, `lastedit`, revision ID. All standard section texts per article (Understand, Get in, Get around, Stay safe, Stay healthy, Respect, Connect, Cope and the rest). Each piece keeps its source, revision, licence (CC BY-SA 4.0) and attribution. What the app shows is decided later. The raw `price`, `hours` and `lastedit` text always stays in the row; the read-in versions are extra fields and are filled **only when the text has one clear reading**: prices become tiers (adult, child, student, senior, foreigner, resident, with the verbatim label kept), ranges and amounts in minor units with the ISO currency (from the text, or the country's currency marked `country_default`; shared symbols such as `$`, `¥`, `Rs` only when they are the country's own currency; a number such as `1.600` or `2,5` is never guessed); hours are structured for `Mon-Fri 9AM-5PM` or `3-8PM` but `9-5PM`, seasons and free text stay raw; `lastedit` keeps a year as a year. Every row also carries quality flags (section 12.1), and typed `{{marker}}` templates on city, district and park pages are collected as listings (`from_marker`). Country-specific knowledge lives in two committed data files (`data/country_currency.csv`, built from Wikidata and the ISO 4217 list, blank where a country has several or no current currency; `data/demonyms.csv`), not in code. Cross-check: the 2016 baturin/wikivoyage-listings CSV is too old to validate today's parser, so it was **not used**; live-page spot checks (Jaipur, Agra, Kochi) are the check |
| 3 | `enrich-wikidata` | `wbgetentities` (batches of 50); Wikivoyage and English Wikipedia `pageprops` | A Wikidata ID for every article, and for listings that only have a `wikipedia=` link; coordinates when Wikivoyage has none (only exactly one precise Earth point whose country matches, that is not a destination's own item and is within the page type's far limit; otherwise a flag, never a guess); `is_unesco` (strict: World Heritage designation and ID), `unesco_component` with the parent site's ID and label, and `unesco_badge` only with a verified parent; P31 → `kind` (`config/kind_map.toml`); description, image name; time zone (the place's own Wikidata zone, else the country's single zone, labelled; completed by `derive-timezone`) | **Built (voyagehub-catalogue PR #6).** **No SPARQL** (the query service is moving to a new backend from ~16 Nov 2026). `fee_body` is not derived here (fees wave). **P2555 entry fees are counted, never used** (owner, 2026-11-12): 479 of 58,826 attractions with an item have one, 20 dated, so official sources only (the ASI list first). A coordinate that comes through a `wikipedia=` link is **held back** (`via_link_unverified`) for the OSM match that goes with B7 |
| 4 | `wikipedia-summary` | MediaWiki Action API `extracts` (20 titles per request, up to 3 requests at once), not REST `page/summary` | One credited row per article and per see/do listing with an English article: lead, first paragraph, article link, permalink, history link, revision, CC BY-SA 4.0; later `destinations.wiki_summary`, URL, timestamp | Monthly. **Built (PR #8).** REST `page/summary` takes one title per request and RESTBase is being retired. Missing, disambiguation, empty, very short, gap-bearing (`Agra (; Hindi: ...)`) and redirected pages are flagged, never fixed; text reached through a redirect is **held back** (a lake's article redirecting to its town's is the wrong summary) and listed for review |
| 4b | `derive-timezone` | `tzfpy` 2.1.1 (offline; MIT code, ODbL boundary data inside the wheel) | `destinations.timezone` from each destination's coordinates, `timezone_basis: coordinates` | **B15 blocker, built (PR #9).** After B4, 14,687 of 24,917 destination rows had no zone while `destinations.timezone` is NOT NULL. A place's own Wikidata zone is never replaced; a country's single zone gives way to a clear coordinate zone (Wikidata names `US/Eastern` as Canada's only zone); sea, overlapping-zone, unknown-name and bad-coordinate results get a flag, not a guess. Credit wherever zones are published: "Time zones: timezone-boundary-builder, © OpenStreetMap contributors, ODbL" |
| 5 | `photo-candidates` | Wikidata P18, Commons Quality/Featured/Valued images, Commons geosearch ≤ 150 m | `photos` (`candidate`) | Section 5 |
| 6 | `photo-score` | candidates | `photos.status` → `approved` or `rejected`, with the score and `rules_version` | Replaces manual photo approval |
| 7 | `routing` (**deferred**, owner 2026-11-12: section 7) | Geofabrik country extract → `osmium extract` per city → OSRM `foot` and `car` | `travel_times` | Section 7 |
| 8 | `areas` | places with coordinates, `travel_times` | `areas`, `places.area_id` | Greedy clustering: a place joins an area when it is ≤ ~1.2 km on foot from the area centre. Plain Python |
| 9 | `draft-blocks` | areas, places, `rules/durations.toml` | `day_blocks` (`draft`), `day_block_stops` | 1–3 blocks per area by time of day and interest; full-day blocks for day trips. Duration table keyed on a global list of place kinds (from Wikidata `P31`) |
| 10 | `block-text` | a block's stops and their **source text only** | block title, intro, stop tips | Section 8. Facts first; AI wording added within budget |
| 11 | `auto-check` | blocks with text | `auto_checked`, or `draft` with reasons in `check_failures` | Section 6. This is the **final gate** for blocks |
| 12 | `price-bands` | Wikivoyage Sleep/Eat samples, fresh first (within 2 years); older and undated samples only when there are too few fresh ones, then labelled "approximate" (B11 rule after the job table) | `price_bands` | Middle of the spread, not the extremes; the minimum sample count is set in B11 from real data, below it no row |
| 13 | `cost-estimate` | price anchors + World Bank ICP 2021 category levels (`catalogue/data/icp_2021.csv`, with its source URL) | `cost_estimates` | A city with too few anchors is scaled from a well-covered city in the same price zone. Always labelled "Estimate" |
| 14 | `readiness` | everything above | `import_runs.report`, and publishes or unpublishes cities | Section 10 |
| 15 | `publish-static` | published cities | JSON files, uploaded to Cloudflare Pages | Section 9 |
| 16 | `fx` (daily) | Frankfurter v2; ExchangeRate-API open as fallback | `fx_rates` | Stores date and provider exactly as returned; never overwrites history |
| 17 | `photo-check` (monthly) | Commons `imageinfo` for every approved photo | `photos.last_checked_at` | A photo whose file is gone or whose licence changed goes back to `candidate` (hidden). Never replaced by another place's photo |

**Moved to a later wave:** `fees` (official open fee lists per country, ASI first; Wikivoyage prices are shown until then; the loader stays a plain CSV reader and an official fee still beats a Wikivoyage price).

**Price display rule (owner ruling, 2026-11-12; the prices are built in B11 and shown by B13).** B3 only stores facts (the raw text, the read-in tiers and the `lastedit` date); this is what the app does with them:

1. A price **dated within 2 years** (age measured from the data date) is shown **exactly, with its visitor tiers** (resident, foreigner, adult, child and so on).
2. A price that is **older than 2 years or undated is not shown as an exact number.** Such prices instead feed a **per-city range built from real listing prices** (for example "usually ₹20–₹500"), always labelled **"approximate"**. **Prices are never generated by AI.** (In the world 14.5% of priced listings are within 2 years, 44.8% older and 40.8% undated, so most cities will show the range; the numbers are in section 12.1.)
3. **Official fee sources override everything** (the ASI fee list first, later the state departments' lists): where one exists for a place it is the price shown.
4. **Every price carries a "Check on official site" link.**

**B11 rule for bands and ranges (owner ruling, 2026-11-12).** The Sleep/Eat `price-bands` (job 12) and the per-city attraction range both follow the same order, **fresh first**: for each city and kind, use **only samples dated within 2 years** when there are enough of them. When there are not, **include the older and undated samples as well** and label the band or range **"approximate"**. Either way the band or range covers **the middle of the spread, not the extremes**, so that outliers do not distort it. B11 sets the minimum sample count and the percentiles from real data (the freshness numbers in section 12.1 are the starting point); this rule fixes only the order and the labelling.

**Also later waves (owner decision 2026-11-10):** the content of **itineraries first**, then travel topics, airports, stations, dive guides, phrasebooks and events (job 1 already keeps, types and counts every one of these pages); and OpenStreetMap `diet:vegetarian` / `diet:vegan` tags on restaurants, read from the Geofabrik extracts that job 7 already downloads, for a vegetarian-friendly filter.
**Removed:** `photo-copy` (hotlinks), `export-review`, `mark-reviewed`, `approve`, `approve-photos` (replaced by section 5), `publish --city` by hand (replaced by `readiness`).

## 5. Approval by rules: calibrate once, then spot-check

1. **Rules live in versioned files** in the pipeline repo (`rules/photos.toml`, `rules/blocks.toml`, `rules/durations.toml`), read with the standard library's `tomllib`. Each has a `rules_version`.
2. **Photo score** combines: the licence allow-list (CC0, public domain, CC BY / BY-SA 2.0–4.0, FAL); long side ≥ 2,000 px for heroes and ≥ 1,280 px otherwise; aspect ratio 4:3 to 2:1 and no panoramas over 2.5:1; bonus points for Quality, Featured or Valued images and for being the Wikidata P18 image; distance ≤ 150 m from the place; exclusions by Commons category and file name (maps, logos, diagrams, people as the subject); duplicates removed by file hash. Author HTML is stripped before storing.
3. **No manual calibration by the owner** (decision 2026-11-12). Photos are chosen in this order: the Wikidata P18 image first; then Commons Quality, Featured and Valued images; then the best remaining candidate by size, shape and distance (the score in item 2 ranks within each step). Blocks are checked automatically (`auto-check`). The pipeline's author reviews about 30 sample photos and a sample of blocks per wave, writes down what the sample showed, and sets the thresholds from that and from the data; then `rules_version` is frozen. Nothing waits on the owner.
4. **After that it is automatic.** An approved row stores `approved_by = 'auto:<rules_version>'`. (The existing status values are kept rather than renamed; the exact values are confirmed against migrations 1 and 3 in session B8.)
5. **Spot-check report** for each wave and each week: 20 random photos and 10 random blocks as an HTML workflow artifact (kept 14 days, never committed). The owner may look at it; nothing depends on it.
6. **Overrides, not approvals.** `overrides/rejected_photos.csv`, `hidden_places.csv` and `blocked_cities.csv` in the repo: an overridden item never comes back. Changing a rule bumps `rules_version`, and affected items are re-scored.

## 6. Automatic checks for blocks (job 11)

A block becomes `auto_checked` only when **all** of these pass. Otherwise it stays `draft` and `check_failures` lists why.

- Every stop is an `active` place of the same destination **with coordinates**.
- Each stop has an approved photo with an allowed licence, or the block accepts the placeholder (counted in the readiness report).
- The slot fits each stop's known hours and closed days. Stops with unknown hours are allowed but never first or last in a block.
- Walking inside the block ≤ the pace limit; no single hop over ~30 min. A hop whose time is only an estimate (section 7) counts, and is labelled.
- **Text rules** (code, not AI):
  - every number in the text appears in that stop's source text ("built in 1799" passes, "entry ₹50" fails);
  - capitalised names match a catalogue name or the city, otherwise the sentence is dropped;
  - word limits (title ≤ 8 words, intro ≤ 60, tip ≤ 30);
  - none of "best", "must", "cheapest", "guaranteed" and similar claims;
  - no prices, opening hours or URLs in the text at all (they are shown from the catalogue).

## 7. Routing at global scale: a mix

**Deferred (owner decision, 2026-11-12):** B7 (OSRM routing) is not built for now. Until it is, day blocks use the straight-line distance times a detour factor (the 1.3 at 4.5 km/h on foot described below), always labelled "estimate". The strict OpenStreetMap match for listings without coordinates, and for coordinates held back because they came through a `wikipedia=` link, goes with B7.

- **OSRM `foot` and `car` on small city clips.** The Geofabrik country extract is downloaded once per refresh and cached in Actions. All of that country's cities are cut in **one** `osmium extract` pass, and OSRM runs on each small clip.
- **Store only nearby pairs** (≤ ~5 km, up to 15 nearest neighbours per place) plus the area centres. Storing every pair would reach tens of millions of rows for the world.
- **A labelled straight-line estimate only as a fallback**, for pairs OSRM cannot route: distance × 1.3 at 4.5 km/h on foot, stored with `method = 'estimate'` and shown as an estimate. It is never used silently. (Kochi's water crossings are exactly why it cannot be the default.)
- **Refresh:** once a year per city, or when the city's places change. Not monthly.
- Credit "© OpenStreetMap contributors"; the published travel-time section is offered under the ODbL (to be checked in session B7; not legal advice).
- Not measured yet: OSRM memory and time on a city clip, and the Geofabrik India extract size and download time on a runner.

## 8. Block text: facts first, AI as gradual polish

- The AI budget is the first limit the world would hit. Groq's free tier is about 200,000 tokens a day per model (the numbers the docs page showed were the Developer plan's; free-tier numbers are confirmed in session B9) and Workers AI gives 10,000 Neurons a day. With the ~50% guard and about 1,250 tokens a block (estimate), that is roughly 160–250 blocks a day: India in about two weeks, the world in 9–15 months.
- So the **default text is built from catalogue facts**, for example "Morning in Amer · Amber Fort → Panna Meena ka Kund · about 3 h · 1.2 km on foot", with stop tips taken as attributed excerpts from Wikivoyage. A block is publishable **without** AI text.
- The nightly job then adds AI wording within the budget, most-requested cities first. Chain: Groq `gpt-oss-120b` → `gpt-oss-20b` → Cloudflare Workers AI, strict JSON schema, then Pydantic. It reads `ai_usage` and uses at most ~50% of the day's remaining tokens per model, so app users keep the rest. It stops cleanly and continues the next night. AI text always goes through the section 6 text rules.

## 9. Publishing: static files on Cloudflare Pages

- `publish-static` builds the files below for **published** cities, validates **every file against `schema/city.schema.json`**, and refuses to upload if any file fails. Money stays as minor units plus ISO code. The 2-year rule for Wikivoyage prices and hours is applied at build time, and the app checks the dates again when it shows them.

| File | Contents |
|---|---|
| `index.json` | manifest: schema version, build time, country and city counts |
| `home.json`, `search.json` | featured and popular cities; a compact list for text search |
| `countries/<cc>.json` | country, currency, its cities |
| `cities/<slug>.json` | the city: intro, Wikipedia summary, best months, places with coordinates, visible hours and prices, photo records (Commons file, width URLs, author, licence, link), price bands, cost estimates, blocks |

- **Every section carries its own `source`, `licence` and `attribution`.**
- Until blocks exist for a city, its file says `"plannable": false`, and the app shows the city and its places but not "plan a trip".
- **Why Cloudflare Pages** (Cloudflare docs, checked 2026-11-10): requests to static assets are free and unlimited; the free plan allows 20,000 files per site, 25 MiB per file, 100 projects per account; ETag and 304 responses are supported; a `_headers` file sets `Cache-Control`. It gives a free `*.pages.dev` address without a custom domain.
- **Not chosen:** Cloudflare R2 (recent sources say it needs a card; no hard spending cap; its free `r2.dev` address is rate-limited and meant for development, so production needs a custom domain); GitHub Pages (1 GB site limit, and its terms exclude sites used to run a business); `workers.dev` (Cloudflare calls it fit for hobby projects, not business-critical).
- **When the world outgrows 20,000 files,** a second Pages project per continent takes about an hour.

## 10. Readiness (job 14) and automatic publishing

One row per candidate city. A city is **ready** when all of these hold:

| Check | Threshold |
|---|---|
| Wikivoyage article status | usable, guide or star |
| Mappable sights (active places with coordinates) | ≥ 10 |
| Auto-approved hero-quality photos for the destination | ≥ 3 |
| Auto-checked blocks | enough for **≥ 3 full days** (morning + afternoon, or full-day). **Switched off by a flag in `rules/blocks.toml` until blocks exist**; cities then publish as `plannable: false` |
| Currency | in Frankfurter |
| Shown, not required | prices ≤ 2 years, hours ≤ 2 years (the display rule is decided: see "Price display rule" after the job table; the numbers are in section 12.1), photo placeholders used, fares missing |

- **Compute these from the base tables, not from `places_visible`.** The importer's policies allow every row, so through the (invoker) views it would see removed places and stale data too. Filter explicitly (`status = 'active'`, hours and prices not older than 2 years where the rule applies).
- A ready city is **published automatically**. A published city is **unpublished only after two failed runs in a row**, so a city does not flip on and off.
- The report is stored in `import_runs.report` and rendered as an HTML workflow artifact (never committed).

**Status flows:** destination `draft → ready → published` (automatic); photo `candidate → approved | rejected` (by score); block `draft → auto_checked → approved` (by rules; any state → `needs_recheck` when its places change).

**When sources change.** Prices, hours and photos update in place, because blocks never store them. A stop removed, or one whose coordinates moved more than ~200 m, sends its blocks to `needs_recheck` (hidden until re-drafted). A large change in source text, or a new prompt version, regenerates the block's text and re-runs the checks.

## 11. Schedule and cost (GitHub Actions in `voyagehub-catalogue`)

| When (UTC) | Workflow | Jobs |
|---|---|---|
| Daily | `fx.yml` | `fx` |
| Nightly | `blocks-nightly.yml` | `block-text` within the token budget, `auto-check` |
| Twice a week | `catalogue-weekly.yml` | changed-page `fetch-listings` and `enrich-wikidata`, `photo-candidates`, `photo-score`, `readiness`, `publish-static` |
| Monthly | `catalogue-monthly.yml` | `wikipedia-summary`, `photo-check`, `price-bands`, `cost-estimate` |
| Per wave, by hand | `catalogue-wave.yml` | `discover`, `fetch-listings`, `enrich-wikidata`, photos, `routing`, `areas`, `draft-blocks`, … for a list of countries |
| Manual | `catalogue-manual.yml` | any command (inputs: command, country or city) |

- **No bill can occur.** Pages, Neon free, Supabase free and public-repo Actions all block or throttle at their limits and never bill. Wikimedia, Groq free and Workers AI free return errors at their limits, and the jobs stop cleanly.
- The daily and twice-weekly writes keep the free Supabase project from pausing after 7 idle days. (If the working data moves to Neon, a suspended compute costs nothing and its data stays.)
- **Secrets** (GitHub encrypted secrets, names only): `CATALOGUE_DATABASE_URL`, `GROQ_API_KEY`, `CF_ACCOUNT_ID`, `CF_AI_TOKEN`, `CF_PAGES_TOKEN`, `CONTACT_EMAIL`.
- **Failure:** a failed workflow emails the owner (GitHub's default) and records `import_runs.status = failed` with the error. Nothing half-written is published.

### Public-repo security

- Workflows run only on `schedule`, the manual button and `push`. Pull-request checks run tests with **no secrets**. No `pull_request_target`.
- `permissions: contents: read` by default, third-party actions pinned by commit SHA, fork workflows need approval.
- The importer login can touch only catalogue and ops tables, so a leaked secret cannot reach user data.
- GitHub disables scheduled workflows in a **public** repo after 60 days with no repository activity (docs, 2026-11-10). Session B14 picks the fix: a tiny monthly commit of the readiness summary, or a warning in the spot-check report from day 45.

## 12. Sizes and what breaks first (estimates)

| | India | World |
|---|---|---|
| Destinations at usable+ | **258** measured in B2 (221 cities, 28 districts, 9 parks; plus 1,074 at outline). The earlier estimate of 300–500 was too high | **10,841** measured in B2 (9,166 cities, 914 districts, 761 parks) |
| Working data (Postgres) | ~50–100 MB (B3 data about 35–55 MB of that, section 12.1) | ~2.3–3.1 GB if everything is loaded (B3 data 0.8–1.1 GB of that); about 64% of it if only the needed pages are loaded |
| Published JSON | ~25–50 MB, ~500 files | ~1 GB, ~10–12K files |
| Wikimedia requests | under 1 hour | ~200K, 1–2 days elapsed |
| Routing | ~5–8 runner-hours | ~250 runner-hours, 1–2 weeks of waves |
| Elapsed machine time to publish | ~1–2 days once the code exists | ~2–4 weeks of unattended waves |

Measured in B2: a full world `discover` (Wikidata check of every candidate) took about 13 to 14 minutes of elapsed time. The number of calls was not counted; batches of 50 give roughly 450, so most of the time is spent receiving Wikidata's large whole-item replies, not waiting on the 200-a-minute limit. The working-data sizes were estimated before the "collect everything" decision and re-estimated after B3 with real file sizes (section 12.1).

### 12.1 Measured in B3 (Wikivoyage dump 20261101, run on 2026-11-12)

| | India | World |
|---|---|---|
| Pages read, failed | 1,600, 0 | 34,821, 0 |
| Listings | 20,474 | 476,189 (see 121,951, do 58,111, buy 29,596, eat 80,381, drink 30,604, sleep 91,532, go 23,242, other 40,772) |
| Of which from typed markers | 198 | 13,205 |
| Rolled up from districts | 3,596 | 51,673 |
| Section texts, other markers | 18,476, 2,436 | 371,928, 66,247 |
| Output files (local, gitignored) | listings 38.4 MB, sections 19.1 MB | listings 933.2 MB, sections 439.0 MB, markers 44.5 MB (B3a alone was 633.2, 421.4 and 49.8 MB; the new price, hours, quality and distance fields add about 47% to the listings file) |
| Run time, peak memory | under 1 minute | 6 to 11 minutes (673 s the first time, 378 to 517 s after); peak about 855 MB (the README follow-up about keeping key inputs in memory still holds; 463K listings used about 430 MB in B3a) |
| Largest city | | London: 2,639 listings, 5.1 MiB of rows; the 25 MiB Pages limit is not close, and one file per city stays |

**Size re-estimate (estimates; nothing was loaded into Postgres).** Averages measured on the files: a listing row is 1,978 B, of which 1,611 B is content and 18.5% is the provenance repeated on every row; a section row is 1,178 B, 811 B content. Content alone is about 767 MB for listings and 302 MB for sections in the world (31 MB and 12 MB in India). Rows in Postgres do not repeat key names or provenance, and long text is compressed, so the B3 data comes to about **35–55 MB for India** and **0.8–1.1 GB for the world** with indexes. The earlier estimate (450–600 MB) was too low because a listing averages 1.6 KB, not 420 B. India still fits Supabase; the Neon move at ~250 MB is not reached by India alone. The world needs 3–4 Neon projects out of the 100 and 20 GB allowed, sharded by country group (every query is already scoped by country). **Recommendation unchanged:** B15 loads only what is needed (usable-or-better destinations, their districts and the browse pages); `out/` stays the full archive because the dump regenerates everything in minutes for free.

**How old are prices and hours (the numbers behind the 2-year rule of the price display rule).** Age is measured from the dump date (2026-11-01); a year is never turned into a day, and no value straddled the cutoff.

| Listings with text | Within 2 years | Older | Undated (no, unreadable or implausible `lastedit`) |
|---|---|---|---|
| World, prices (105,373) | 15,244 (14.5%) | 47,170 (44.8%) | 42,959 (40.8%) |
| World, hours (113,220) | 17,439 (15.4%) | 57,618 (50.9%) | 38,163 (33.7%) |
| India, prices (3,207) | 499 (15.6%) | 1,087 (33.9%) | 1,621 (50.5%) |
| India, hours (1,937) | 413 (21.3%) | 803 (41.5%) | 721 (37.2%) |

Only about 1 in 7 world prices and hours is dated within 2 years. The owner's decision (2026-11-12) is the price display rule after the job table: exact only when dated within 2 years, otherwise an approximate per-city range, official fee sources first, a "Check on official site" link on every price. B3 stores the facts either way.

**How well the text was read.** World prices (105,373 with text): 66,147 parsed, 13,055 label only (Free, Budget, Mid-range), 9,442 partial, 16,729 unparsed. World hours: 63,153 structured, 50,067 raw only. India prices (3,207): 2,683 parsed, 249 label only, 158 partial, 117 unparsed; hours 1,408 structured, 529 raw only. A code review found that the first version read numbers that are not prices (percentages, room counts, clock times, years), size words (`3.5 lakh` read as 3.5), currency words (`10 dollars` read as the country's currency) and the word "free" anywhere as a free price. The fixes make the parser stricter: a number with no currency is read only when the rest of the text is plainly a price list, which is why 13,000 more world prices now stay raw only. Wrong amounts are worse than missing ones, so this stays; widening it later is a small change in `prices.py`.

**Quality flags** (flagged, never dropped; the limits are in `config/listing_quality.toml`, each with its written reason, set from the real India percentiles and checked against the world table). World, of 476,189 listings: no coordinates 170,139 (35.7%), invalid coordinates 1,249, coordinates on a page with no usable `{{geo}}` 15,143, far from the page's own point 1,143 (0.24%; city 100 km, district 30 km, park 250 km, rural area 200 km, airport 25 km; park was 60 km from India alone and would have flagged 5.7% of world parks), missing name 722, name with markup or a `{{station}}` template 8,430, bad URL 5,193, bad email 122, bad Wikidata ID 6, duplicates inside a city 1,541 (Wikidata 221, name and coordinates 424, name and address 222, name only 674; the last is low confidence), the same place under two kinds 393.

**The Wikidata gap.** Listings without usable coordinates: 171,388 in the world, of which 22,675 (13.2%) have a Wikidata ID, 726 (0.4%) only a Wikipedia link, and 147,987 (86.3%) neither. India: 10,085, of which 788 (7.8%), 13 and 9,284. B4 can therefore fill about 1 in 8 of the world's missing coordinates and 1 in 13 in India. Address text is never geocoded.

**Listing keys.** Keys now keep the letters of every script (NFKC, case-folded, long names capped with a hash; `key_version` 2). Before the change, counted on the world run: 775 keys were `unnamed` (680 with a truly empty name, 95 with a non-Latin name, mostly CN, RU, KR) and a further 2,959 names lost letters in the ASCII fold (DK 724, NO 386, PL 289, TR 236). The ASCII keys were never loaded, so no key changes in any database.

### 12.2 Measured in B4 (world run on dump 20261101, 2026-11-12)

**`enrich-wikidata`** (86.9 min, peak 911 MiB, 111,984 items, 64 missing, 586 merged). Missing coordinates filled: **13,040 of 171,388 listings (7.6%)** and **524 of 651 destinations (80.5%)**; India 670 of 10,085 and 126 of 167. Listings filled of missing, by country: US 1,395 of 44,090, ES 1,317 of 3,557, GB 849 of 7,077, CA 806 of 8,962, IN 670, IT 572 of 4,404, DE 526 of 4,104, TW 466 of 915, CN 408 of 5,322, CZ 363 of 748 (every country: `coord_fill_by_country.csv`). A further 262 coordinates came through `wikipedia=` links and are held back. The limit is Wikidata's coverage: 148,053 listings (86% of the gap) have no item; the others are blocked by an item with no coordinate (4,359), the city's own item (1,280), several coordinates (604), a coordinate too coarse (292), too far from the page (246) or the wrong country (51). The first run showed that Wikipedia and Wikidata data need flags, not fixes: territories (Hong Kong, Macau, Puerto Rico) had no accepted-country set and were fixed.

**UNESCO.** 625 distinct World Heritage Sites and 583 distinct components (marked "part of UNESCO World Heritage Site", for example Amber Fort) carry a badge; a component's badge always names its parent site ("Part of UNESCO World Heritage Site: <site>"), and 37 articles and 456 listing rows without a verified parent get the flag and no badge. **Kind:** 21,838 of 61,362 see/do listings with an item get one, 799 are ambiguous. **P2555:** 479 of 58,826 attractions with an item have a fee statement (0.8%), 20 are dated, 13 within 2 years (IT 81, JP 78, ID 69, DE 51), so Wikidata fees are not used.

**`wikipedia-summary`**, India: 4,110 rows (1,495 articles, 2,615 see/do listings) from 4,027 titles in 9.7 min, 4,105 with text; 42 redirects (held back), 29 very short (limit 80 characters, 0.7%), 4 empty, 1 disambiguation, none missing; 2.1% of first paragraphs carry a gap left by removed pronunciation markup (flagged, kept). Lead length: median 498 characters, p90 1,414. **World** (47.9 min with 3 requests at once, against about 3 h one at a time; peak 331 MiB; 73,268 distinct titles, about 3,700 requests): 77,963 rows (31,827 articles, 46,136 see/do listings), **75,403 with text (96.7%)**. 459 redirects held back, 2,087 disambiguation pages (most on pages with no country), 1,893 leads with a pronunciation gap (2.4%, flagged, kept), 300 very short (0.4%, so the 80-character limit stays), 26 empty, none missing. Lead length: median 554 characters, p90 1,565.

**`derive-timezone`** (world, 2.5 s): 24,839 of 24,917 destinations (99.7%) get a zone: 15,768 from coordinates, 9,055 country zones confirmed by the coordinates and 16 own Wikidata zones. 600 country zones were corrected (mostly Canada) and 559 renamed to the exact name; no own Wikidata zone is contradicted. 78 remain without one (37 with no coordinate, 27 in disputed overlaps, mostly China, 14 at sea).

What breaks first, in order: (1) the AI token budget, handled by facts-first text; (2) Supabase's 500 MB for working data, so move to Neon at ~250 MB (the weekly report prints the database size); (3) pipeline reads against Supabase's 5 GB egress; (4) Pages' 20,000 files; (5) Wikimedia's 2026 rate limits (they only slow the job); (6) Commons hotlink policy ("allowed but not generally recommended"; softened by the on-device image cache, the monthly photo check and the placeholder).

## 13. Not verified yet

- Whether Pages direct uploads count toward the 500 builds a month on Cloudflare's free plan.
- **Verified by the owner on 2026-11-11, no longer open:** Cloudflare sign-up did not ask for a card (the account was created with the project email; nothing else is set up yet).
- **Decided in B3:** the 2016 baturin/wikivoyage-listings CSV is not used as a cross-check (too old); the live-page spot checks are.
- **Open after B3:** whether Cloudflare compresses the published JSON automatically (the largest city file is about 5 MiB raw); degrees-minutes-seconds coordinates such as `17°21'18"N` are flagged invalid, not converted; names that are unrendered `{{station|...}}` templates (about 2.6% of India's names) are flagged, not repaired.
- **Measured in B2, no longer open:** dumps are made on the 1st of each month (folders 20260201 to 20261101); India has 258 destinations at usable status or better.
- **New from B2:**
  - Where the browse tree (continents, countries, regions) and the overview texts are stored in the database. Migration 2's `destinations` table is for cities, so this needs a design before B3 and B15.
  - Whether `destinations` has a column for the Wikivoyage page ID, which the loader keys on (confirm in B15).
  - How Wikidata's `wbgetentities` reports a merged (redirected) item. Such a page would currently come out as `unconfirmed`.
  - The earlier reference counts of about 11,233 usable, 1,191 guide and 70 star articles were not reproduced. Wikivoyage's live "articles" categories on 2026-11-10 give 12,129 usable, 1,471 guide and 80 star, and the 2026-11-01 dump gives 12,028, 1,472 and 80, so the pipeline agrees with the live categories within nine days of drift. Where the older figures came from is unknown.
  - 14 candidate pages are unassigned because their Wikivoyage parent chain is broken (cycles, missing parents, a piped `IsPartOf`) or crosses borders (Iguaçu Falls, Kgalagadi). They are listed, not guessed, and can be fixed on Wikivoyage or by an override later.
  - 10 candidate pages are conflicts: Grand Case, Jerusalem/East, Macquarie Island, New Athos, Quiroga, Rome/Vatican, Sevastopol, Shanghai/French Concession, Tristan da Cunha and Villa Las Estrellas. They are disputed or territorial cases, plus at least one that looks like a data error (Quiroga). They are listed in `conflicts.csv`, given no country and not published; each needs a human look. Saint Martin (1 destination) also has no ISO code in the pipeline; the reason was not checked.
- Groq's free-tier limits; Cloudflare's Neurons-to-tokens conversion; tokens per block.
- OSRM licence, memory and time per city clip; the Geofabrik India extract size; how the ODbL applies to the published travel times.
- Whether Wikimedia objects to app hotlinking at scale.
- What GitHub counts as repository "activity" for the 60-day rule, and how scheduled workflows are delayed at busy times.
- The official location and date of the ASI fee list, and the state departments' lists (later wave).
