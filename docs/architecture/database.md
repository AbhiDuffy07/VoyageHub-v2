# Database (Supabase Postgres)

- **Date:** 2026-11-10 · **Status:** approved design. Migrations are in [`supabase/migrations/`](../../supabase/migrations/). Files 1–10 are **applied** to the dev project and frozen (change them only with a new migration). The owner verified on 2026-11-10 that 8 and 9 are applied, and applied 10 on 2026-11-26; the comments inside files 9 and 10 still say "NOT applied" because applied files are not edited.
- **Migration 10 (applied 2026-11-26):** trips and favourites are keyed by catalogue **slug** instead of a `destinations` row, and a saved plan block keeps a server-built snapshot (section 9). Owner decision 2026-11-24.
- **Migration 11 (applied 2026-11-27 by the owner; 97 RLS checks passed):** `plan_save_keys`, the Idempotency-Key store for `POST /v1/plans` (section 9). Owner decision 2026-11-26.
- **Migration 12 (written 2026-11-29, NOT applied):** `favourite_places`, saved places (a heart on a sight) with the place's Wikidata QID when known and a name snapshot (section 9). Owner decision 2026-11-29.
- **Planned change (approved 2026-11-10, now migration 13, B15):** the catalogue stops being read by the app through Supabase. It is published as static files instead (see [catalogue-pipeline.md](catalogue-pipeline.md) sections 1 and 9, and section 9 of this file). Until migration 12 is applied, the catalogue tables and policies below stay exactly as they are.
- **Based on:** screen-plan §4 (data per entity and the group-trip rules), data-sources §11 (day blocks, fees, "Report a price").

## 1. Rules the schema enforces

- **RLS is on for every table** (the test script checks this).
- **User-owned tables** have `user_id uuid NOT NULL` → `auth.users`, deleted with the account. **Shared trip rows** use `created_by` + trip membership. **Catalogue tables** are public read-only. (The CLAUDE.md rule was updated with your approval, screen-plan §5 answer 11.)
- **Money** is always an integer in minor units (`*_minor bigint`) plus a 3-letter ISO code, exactly as typed. No floats anywhere for money. Exchange rates are `numeric`.
- **Real data only.** Coordinates may be empty (= no pin). Wikivoyage prices and hours are hidden after 2 years **by row policies** (migration 8): a stale `place_hours` or `place_prices` row simply isn't visible, so a left join gives empty hours. `places` has a policy for active places of published cities. The views `places_visible` and `place_prices_visible` are `security_invoker`, so the caller's own RLS applies, and they only add the joins and the "official fee first" choice. Column grants keep import bookkeeping (`source_read_at`, `source_revid`, `wikivoyage_listing_key`, `source_url`, timestamps) private. (Migrations 2 and 7 first used definer views with no grants on the base tables; the Supabase advisor flagged that as an ERROR.)
- **Group trips later, without rework:** membership-based access from day one, an owner row created with every trip, `created_by` on shared rows, `paid_by` on expenses, `version` on trips and activities, and fractional `position` for ordering.
- Clients get only the grants they need (migration 7 starts from nothing). Update grants list columns, so a client can't change `created_by`, `trip_id`, `destination_id` or `version`.

## 2. Migration files

| # | File | Contents |
|---|---|---|
| 1 | `…120100_extensions_and_helpers.sql` | `set_updated_at()`, `bump_version()`, all enum types |
| 2 | `…120200_catalogue.sql` | countries, destinations, areas, places, place_prices, photos, price_bands, cost_estimates, collections, collection_items, stories; views `places_visible`, `place_prices_visible`; public read policies |
| 3 | `…120300_blocks_and_routing.sql` | day_blocks, day_block_stops, travel_times (backend-only) |
| 4 | `…120400_user_core.sql` | profiles (+ created at sign-up), favourites, destination_requests |
| 5 | `…120500_trips.sql` | trips, trip_members, trip_days, activities, trip_budget_lines, expenses, packing_items; owner and clean-up triggers; membership helpers; `set_trip_dates()`; policies |
| 6 | `…120600_backend_ops.sql` | fx_rates, ext_cache, ai_cache, ai_usage, plan_requests, import_runs (no client access) |
| 7 | `…120700_roles_and_grants.sql` | roles `catalogue_importer` and `api_server` (NOLOGIN), all grants, importer and backend policies |
| 8 | `…150000_security_advisor_fixes.sql` | new table `place_hours` (hours moved out of `places`), row policies and column grants on `places`, `place_hours`, `place_prices`, invoker views, membership helpers moved to schema `private`, index `activities (trip_id, day_id)` replacing `activities_trip_idx` |
| 9 | `…180000_api_server_limits.sql` | role settings for `api_server`: `CONNECTION LIMIT 25`, `statement_timeout = 15s`, `idle_in_transaction_session_timeout = 30s`. The real connection cap is the pooler's Pool Size (15), see backend.md section 11 |
| 10 | `20261124120000_user_data_by_slug.sql` (applied 2026-11-26) | `trips.city_slug` (NOT NULL, slug pattern) + `catalogue_version`, `destination_id` nullable, insert policy = "created by me" only; `activities.block_key`, `place_key`, `details` (a JSON object ≤ 16 KB, no client update grant); `favourites` re-keyed to `(user_id, city_slug)`. Safe only while trips and favourites are empty |
| 11 | `20261126120000_plan_save_keys.sql` (applied 2026-11-27) | `plan_save_keys (user_id, key, request_hash, trip_id, created_at)`, primary key `(user_id, key)`, **one key per trip** (unique `trip_id`); deleted with the account and with the trip; the user reads, adds (only for a trip they created, and only the four columns the backend writes, so `created_at` is always the server's) and deletes own rows, no update grant |
| 12 | `20261129120000_favourite_places.sql` (**not applied**) | `favourite_places (user_id, city_slug, place_key, wikidata_qid, place_name, created_at)`, primary key `(user_id, city_slug, place_key)`; deleted with the account; the user reads, adds (only the five columns the backend writes) and deletes own rows, no update grant |

`supabase/tests/rls_test.sql` runs through `backend/scripts/db_rls_test.py`, inside one transaction that is always rolled back (`--rehearse` also applies pending migrations inside it first). It seeds two users and runs 121 checks (97 before migration 12, 84 before migration 11, 73 before migration 10), including one after every role switch that the role really is subject to RLS. `supabase_stubs.sql` is only for a local throwaway Postgres (never Supabase); that local route has never been used because Docker needs WSL.

## 3. Tables in plain words

### Catalogue (written by the import pipeline, read by everyone)

| Table | One row is… | Key fields | Notes |
|---|---|---|---|
| `countries` | a country | ISO code, name, currency, continent, official visa-info link | Default expense currency comes from here (owner answer 15) |
| `destinations` | a city | slug, name, country, coordinates, time zone, Wikidata ID, Wikivoyage page/status/revision, category tags, best months, intro, Wikipedia summary + link + date, hero photo, featured/popular rank, `status` | App sees only `published` |
| `areas` | a walkable cluster inside a city | name, centre point | Used by blocks and meal slots |
| `places` | an attraction or other catalogue place | name, kind, description + source + licence, coordinates (optional), Wikidata ID, UNESCO, **fee body** (ASI/state), closed weekdays + source, visit duration, indoor, day trip, `status`, source URL + revision + read date | App reads `places_visible` (active places of published cities; import bookkeeping columns are not granted) |
| `place_hours` | the opening hours of one place (0 or 1 row per place) | hours text, source, source link, as-of date | Wikivoyage hours older than 2 years are invisible to the app (row policy); `places_visible` left-joins it. Moved out of `places` in migration 8 |
| `place_prices` | one entry fee for one audience | audience (Indian, foreigner, SAARC/BIMSTEC, child, student, all), amount minor + currency, source (official/owner/Wikivoyage), set by, link, as-of date | App reads `place_prices_visible`: official first; Wikivoyage rows older than 2 years are invisible (row policy) |
| `photos` | a licensed photo of a city or a place | Commons file, page link, author, licence code + link, size, cropped, storage path, order, `status`, approved by/at, last checked | App sees only `approved` |
| `price_bands` | a stay or food band for a city | category, band, unit, min/max minor + currency, sample count, newest year, sources | Stay/Food price bands; no business names |
| `cost_estimates` | a per-person-per-day estimate | band, category, amount minor + currency, method, sources, year | Always shown as "Estimate" with sources (owner answer, 2026-11-09) |
| `collections`, `collection_items` | an owner-curated set and its ordered cities | title, intro, cover, `status` | |
| `stories` | an editorial article | chapters (JSON), `status`, AI-drafted, reviewed by/at | Can't be published before review |

### Day blocks and routing (backend and pipeline only)

| Table | One row is… | Notes |
|---|---|---|
| `day_blocks` | a checked morning/afternoon/evening/full day in one area | slot, interests, effort, good months, heat and indoor flags, walking, AI title/intro + model + prompt version, check failures, review notes, approval, provenance. **No prices or hours stored** |
| `day_block_stops` | one stop in a block | place, order, min/max minutes, AI tip |
| `travel_times` | walking or road time between two places | from, to, mode, seconds, metres, OSM data date |

### User-owned

| Table | One row is… | Notes |
|---|---|---|
| `profiles` | a user's settings | display name (1–50), home currency. Created automatically at sign-up (name from Google when available). Theme stays on the device |
| `favourites` | a hearted city | user + city slug, unique pair (by `destination_id` until migration 10) |
| `favourite_places` | a hearted place (migration 12) | user + city slug + catalogue place key, unique; the place's Wikidata QID when known and its name as saved, so a renamed key still matches or shows "no longer available" |
| `destination_requests` | "Request this destination" | one request per city per user |

### Trips (shared by members)

| Table | One row is… | Notes |
|---|---|---|
| `trips` | a trip | created by, city slug (checked against the published catalogue by the backend; migration 10) and the catalogue file version it was planned from, title, origin code, optional start/end dates, **days 1–14 (must match the dates)**, travellers, **trip budget** minor + currency, interests, pace, cover photo, how the plan was made (generator, model, prompt version, time), `version` |
| `trip_members` | a person on a trip | role (owner/editor/viewer), status, invited by, joined at. **Exactly one owner**, added by a trigger in the same statement as the trip |
| `trip_days` | a day of a trip | day number (1–14), optional date, title |
| `activities` | a stop in the plan | day (must be a day of the same trip), fractional position, kind, times, title, catalogue place **or** free-text place, block, AI text, note, estimated cost (both amount and currency or neither), source (plan/user), created by, `version`. A saved plan block (migration 10) has `block_key`, `place_key` and `details`, the server-built snapshot of the block (slot, minutes, walk, stops with coordinates/photo/credit, cost pair, catalogue version) |
| `trip_budget_lines` | the planned amount for one category | stay/food/activities/transport/flights, amount minor + currency, basis (estimate/user), source note |
| `expenses` | money spent | title, amount minor (> 0) + currency as typed, category (+ other), date, note, created by, **paid by** (UI in v1.1; must be a member) |
| `packing_items` | an item to pack | label (unique per trip, ignoring case), group, quantity, packed, source (ai/user), position, created by |

The definitions from the screen plan are used as-is: **trip budget** = everyone, whole trip; **per person** = budget ÷ travellers; **per day** = budget ÷ days; **days** count the first and last day.

### Backend bookkeeping (no client access)

| Table | Purpose |
|---|---|
| `fx_rates` | daily rates, history kept (date, base, quote, rate, provider) |
| `ext_cache` | cached weather, flight and tour responses with expiry |
| `ai_cache` | validated AI output keyed by a hash of every input + model + prompt version |
| `ai_usage` | tokens and requests per provider, model and day (the budget guard) |
| `plan_requests` | daily plan limit and "one generation in flight" |
| `import_runs` | every pipeline run, its counts, errors and readiness report |

## 4. Who can do what (RLS + grants)

| Table group | Signed out (anon) | Signed in (authenticated) | `api_server` (backend) | `catalogue_importer` (jobs) |
|---|---|---|---|---|
| Catalogue | read published rows; places, hours and prices only the rows the policies allow (no stale Wikivoyage data, no removed places), listed columns only | same as anon | same (inherited from `authenticated`: membership has inherit and set) | read and write everything, **including through the views** (its policies allow all rows, so readiness checks must filter explicitly) |
| `day_blocks`, `day_block_stops`, `travel_times` | none | none | read **owner-approved** blocks of published cities | read and write |
| `profiles` | none | read and update own (name, home currency) | as the user only | none |
| `favourites`, `destination_requests` | none | own rows | as the user only | none |
| `plan_save_keys` | none | read, add (own trip only, one key per trip, not `created_at`) and delete own rows; no update | as the user only | none |
| `favourite_places` | none | read, add (own rows, not `created_at`) and delete own rows; no update | as the user only | none |
| `trips` | none | read if member; create for self (after migration 10 the slug is checked by the backend, not RLS); update if owner/editor (listed columns); delete if owner | as the user only | none |
| `trip_members` | none | read members of own trips (no writes in v1) | as the user only | none |
| days, activities, budget lines, expenses, packing | none | read if member; write if owner/editor | as the user only | none |
| `fx_rates`, `ai_cache`, `ai_usage` | none | none | read and write | read and write |
| `ext_cache`, `plan_requests` | none | none | read and write | none |
| `import_runs` | none | none | none | read and write |

"As the user only" means the backend switches to `authenticated` with that user's verified claims, so the same policies apply.

**Helpers:** `private.is_trip_member(trip)`, `private.can_edit_trip(trip)`, `private.is_trip_owner(trip)` are `SECURITY DEFINER` with an empty `search_path`, and answer only for the caller. They live in the `private` schema, which the Data API does not expose, so they cannot be called at `/rest/v1/rpc` (migration 8; before that they sat in `public`, which the advisor flagged). The app still talks to `public` through the Data API by design (api-contract.md), so `public` must stay exposed; GraphQL (`pg_graphql`) is not installed. `set_trip_dates(trip, start)` is `SECURITY INVOKER`: RLS decides whether the caller may edit, and the day dates change in the same transaction.

**Triggers:** `handle_new_user` (profile at sign-up), `add_trip_owner` (owner row with each trip), `delete_memberless_trip` (a trip with no active members is deleted: account deletion in v1, "leave trip" in v1.1), `set_updated_at`, `bump_version`.

**Moving an activity** needs no special function: the app updates its `day_id` and `position` (the midpoint between its neighbours), and the composite foreign key guarantees the day belongs to the same trip.

## 5. Offline (read-only in v1)

The device keeps copies of trips, days, activities, budget lines, expenses and packing items for every trip opened plus all upcoming trips (owner answer 14). `updated_at` and `version` let the app refresh only what changed and, later, detect edit conflicts.

## 6. Designed now, migrated in v1.1 (not in the 7 files)

| Table | Fields | Rules |
|---|---|---|
| `trip_invites` | trip, token hash, role, expires at, created by, used by, used at | Created by owners; accepted only through a backend endpoint that checks the token; a new `trip_members` row |
| `expense_shares` | expense, member, share minor | Sum of shares = expense amount (checked by a trigger) |
| `settlements` | trip, from member, to member, amount minor + currency, settled at, created by | Members read; members write their own |
| `reviews` | destination, user_id, rating 1–5, text, status (visible/under_review/hidden) | One per user per destination; author sees own hidden reviews as "Under review" |
| `review_reports` | review, reporter user_id, reason | One per user per review; Play UGC rules |
| `visited_countries` | user_id, country code, source (trip/manual) | Own rows only |
| `price_reports` | user_id, place or price or hours or fare, kind (changed/closed/wrong), amount minor + currency as typed, seen on, status | One report per user, per item, per day; owner review queue; never auto-published (data-sources §11.4) |

v1.1 also adds member policies (invite, change role, leave) and the owner hand-over step inside `delete_memberless_trip`.

**Known gaps to close in v1.1** (from the database review, 2026-11-09; harmless while every trip has one member):

- **Faked AI labels and snapshots.** A client may insert an activity with `source = 'plan'` and its own `ai_text` or `details` snapshot (migration 10), a trip with any `city_slug`, or a budget line with `basis = 'estimate'`, straight through the Data API. In v1 that only fools the user themself; the backend API never trusts the app and rebuilds every fact from the catalogue. Before editors exist, move those fields behind a `SECURITY DEFINER` function that only `api_server` may call, and narrow the client insert grants to user fields.
- **Owner deletes their account while others remain.** The trip survives with no owner row and nobody can delete it. Fix: the hand-over step above (promote the longest-standing editor).
- **Two members leaving at the same moment** can both see "someone else is still here". Fix: lock the trip row inside `delete_memberless_trip`.
- **Day rows beyond `days`.** Changing `trips.days` doesn't trim `trip_days`. Today only the backend's regenerate changes `days` and it rewrites the days; enforce with a trigger if clients ever can.
- **Cross-destination stops.** Nothing in SQL stops a block stop or travel time pointing at another city's place. The pipeline's auto-check enforces it; a composite key can follow if needed.
- **Request spam.** `destination_requests` allows one row per city per user, but unlimited cities. Add a per-user daily cap if it's abused.

## 7. Free-tier fit (estimate)

- Catalogue for ~50 Indian cities: ~2,500 places, ~1,000 blocks, ~150,000 travel-time rows (≈ 15 MB), photos metadata, a few MB of text. **Well under the 500 MB free database.**
- Photos: ~1,000 approved × (500 px + 1280 px) ≈ 400 KB each ≈ **400 MB of the 1 GB storage**.
- The 5 GB/month download allowance is the first limit users will hit; the device image cache and the Commons fallback cover it until the paid plan is needed.

## 8. Not verified yet

- **Executed on 2026-11-09** against the new dev project (Postgres 17.11, session pooler): migrations 1–7 applied in one transaction, and `rls_test.sql` passed (run inside a transaction that is always rolled back). Migrations 8 and 9 were applied afterwards; the owner confirmed both are applied on 2026-11-10. The local `postgres:17` dry-run never ran (Docker Desktop needs WSL).
- **Verified on 2026-11-09 (owner, live):** the owner set the `api_server` password with `set_api_password.py`, and all 12 smoke tests passed through the session pooler with TLS: login as `api_server.<ref>`, `as_user`, pool hygiene, timeouts, connection limit, and the live signing-key list.
- **Still not verified:** account deletion as `supabase_auth_admin` (the test deletes as `postgres`); Supavisor transaction-pooler behaviour (only the session pooler was used).
- **`grant authenticated to api_server` worked** on Supabase: the dashboard's `postgres` role has ADMIN OPTION on `authenticated` (checked by `scripts/db_preflight.py`).
- The `api_server` password lets its holder set any user's claims. That is by design (the backend has already verified the token), so that credential lives only in Cloud Run's secret settings.
- Approved `photos` rows expose `approved_by` and `last_checked_at` to clients. Harmless (it's the owner's name or initials); narrow with column grants if wanted.
- The database review was by reading only; it found one HIGH issue (`INSERT … RETURNING` on trips, now documented and tested as a known limit) and several medium ones (fixed: base-table bypass of the 2-year rule, missing indexes; deferred: the v1.1 gaps above).

## 9. Migrations 10, 11 and 12, and planned migration 13 (B15)

### 9a. Migration 10: user data by slug (applied 2026-11-26)

**Why.** The catalogue is published as static files, so `destinations`, `places` and `day_blocks` stay empty (checked on the dev project 2026-11-24: 0 rows in each, and in `trips`, `favourites` and `auth.users`). Trips and favourites needed a published `destinations` row, so nothing could be saved at all. Owner decision 2026-11-24: key user data by catalogue slug.

**What it does:** see the migration table in section 2. The backend checks every slug against the published catalogue before it writes (`POST /v1/plans`, `PUT /v1/favourites/{slug}`); the database checks only the slug pattern. A saved block keeps its catalogue key plus a snapshot, so a trip survives catalogue changes. `rls_test.sql` now covers slug trips and favourites, the snapshot checks, that a client can't insert a trip for someone else, and that deleting the auth user removes the profile, favourites, trip memberships, trips, days and activities.

**Applied** by the owner on 2026-11-26 with `db_apply --apply`, after a passing `--rehearse`; the plain RLS test passed afterwards.

### 9b. Migration 11: plan save keys (applied 2026-11-27)

**Why.** A double tap on "Save", or a retry after a lost reply, must save one trip. The app sends an `Idempotency-Key` with `POST /v1/plans`; the backend keeps (user, key) → trip for 24 hours and answers a repeat with the trip already saved (api-contract.md). It is a table, not memory, because the backend runs on up to 2 Cloud Run instances and restarts. Owner decision 2026-11-26; this took the number 11, so the catalogue lock-down below is now 12.

**What it does:** see the migration table in section 2. The backend writes the key in the same `as_user` transaction as the trip, after it, so a second save with the same key rolls its whole trip back. It deletes the user's keys older than 24 hours whenever it stores a new one and ignores older rows when it looks a key up, so keys don't pile up; keys of a user who never saves again stay until the account or the trip is deleted (a few rows). `rls_test.sql` covers own rows only, own trip only, no update, the hash format, one row per user and key, one key per trip, that a client cannot set `created_at`, the backend's `on conflict do nothing`, and deletion with the trip and with the account.

**Review changes (2026-11-26, after the first rehearsal):** the database and security reviews found that a client could write unlimited key rows through the Data API, and backdate or future-date `created_at`. Fixed before applying: `trip_id` is unique (so a client's key rows are bounded by its trips, the same known gap as trips themselves, §6) and insert is granted only on `user_id, key, request_hash, trip_id`. Rehearsed again before applying.

**Rehearsal:** `python -m scripts.db_rls_test <ref> --rehearse` before the owner applies it. Until it is applied, a plain `db_rls_test` run fails (the RLS test already expects the table), and a save **with** an `Idempotency-Key` fails with a database error; saves without the header are unaffected.

### 9c. Migration 12: saved places (written 2026-11-29, **not applied**)

**Why.** Home, Explore and City heart individual places (DESIGN.md), but `favourites` holds cities only. Owner decision 2026-11-29; this took the number 12, so the catalogue lock-down below is now 13.

**What it does:** `favourite_places (user_id, city_slug, place_key, wikidata_qid, place_name, created_at)`, primary key `(user_id, city_slug, place_key)`, and a partial unique index on `(user_id, city_slug, wikidata_qid)`, so the same QID under a new key in the same city is the same saved place (and two racing saves of a renamed place can't both land). The user reads, adds (only the five columns the backend writes, so `created_at` is always the server's) and deletes own rows; no update. Deleted with the account (`DELETE /v1/me` deletes the auth user; on delete cascade). The backend checks the city and the place against the published city file before it writes, and takes the QID and the name from the catalogue, never from the request; it caps a user at 500 saved places.

**Stable keys (owner condition 2026-11-29).** Track 3 will clean place names and merge duplicates, and a place key can change. So the QID is stored when known, the app matches saved places by QID first and key second, and a saved place that matches neither shows its saved name as "no longer available". The catalogue publishes no per-place QID yet; until it does the backend reads it from the name markup (`#Q243`), which covers only some places (22 of 221 in Paris, 0 in Jaipur and Kyoto, checked 2026-11-29). **Dependency on Track 3:** publish a `wikidata` field per place and keep `previous_keys` when a place is renamed.

**Checks:** `rls_test.sql` covers own rows only, the slug, key (no `/`, no control characters, 1–200 characters), QID and name checks, one row per QID per city (and the same QID allowed in another city), no update (including `created_at` and `user_id`), no client `created_at` on insert, no access at all for signed-out users, that B cannot see or delete A's saved places, and deletion with the account (24 checks, 121 in total). Real keys in the 12 featured cities are at most 83 characters (checked 2026-11-29).

**Review changes (2026-11-29, database review before the owner's review):** the QID index became unique per user and city; the name check rejects tabs, newlines and other control characters; tests added for the control-character and 200-character halves of the key check.

**Rehearsal:** `python -m scripts.db_rls_test <ref> --rehearse` before the owner applies it with `db_apply --apply`. Until it is applied, a plain `db_rls_test` run fails (the RLS test already expects the table), and the saved-places endpoints answer with a database error; nothing else is affected.

### 9d. Planned: migration 13 (approved 2026-11-10 as "migration 10", renumbered 11 on 2026-11-24, 12 on 2026-11-26 and 13 on 2026-11-29; written in session B15, applied by the owner)

**Why.** The catalogue grows to the whole world, and every app read of it would use Supabase's 5 GB/month egress and 500 MB database. So the catalogue is published as static files (catalogue-pipeline.md sections 1 and 9) and Supabase keeps only personal data. The tables in section 3 stay as the pipeline's **working data**: in this project for India, then in Neon's free plan if it outgrows ~250 MB (every query is scoped by country, so the move is a dump and a new connection string).

**What migration 13 will do** (nothing here is built or applied yet):

| # | Change | Reason |
|---|---|---|
| a | Revoke `anon` and `authenticated` access to the catalogue, block and routing tables and to the views `places_visible` and `place_prices_visible` | The app reads static files instead |
| b | Keep `destinations` readable, **listed columns only** (id, slug, name, country code, status), as a thin registry, if still wanted (trips no longer need it since migration 10) | `trips.destination_id` is nullable and unused after migration 10 |
| c | ~~`activities`: `place_key` plus a snapshot~~ | Done in migration 10 (`place_key`, `block_key`, `details`) |
| d | The `api_server` policy for owner-approved blocks becomes unused (the planner reads city JSON) | Left in place until a later clean-up; harmless |

**What the B4 output has no column for yet (decide in B15).** `destinations`: the Wikipedia licence, revision, permalink and history link (only `wiki_summary`, its URL and fetch time exist, and a check ties the first two together); `timezone_basis` and the time-zone credit; `timezone` is NOT NULL, so destinations without a zone (78 after B4c, no coordinate or a disputed border) stay `draft`. `places`: the coordinate's source (Wikivoyage or Wikidata) and any flag, the UNESCO badge and its parent site's ID and label (`is_unesco` alone cannot say "Part of UNESCO World Heritage Site: <site>"). `data_source` has no `wikidata` value. Coordinates held back as `via_link_unverified` are not loaded.

`supabase/tests/rls_test.sql` is updated in the same session, and the migration is rehearsed with `python -m scripts.db_rls_test <ref> --rehearse` (always rolled back) before the owner applies it. Applied files are not edited.
