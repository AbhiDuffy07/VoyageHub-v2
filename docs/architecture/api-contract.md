# API contract (mobile app ↔ Supabase and backend)

- **Date:** 2026-11-10 · **Status:** approved design. **Revised 2026-11-10:** the catalogue is read from static files, not from Supabase (section 1 and the start of section 2); the backend endpoints are unchanged. FastAPI also publishes the live OpenAPI schema at `/docs` once built. Where that schema and this doc disagree, fix one of them in the same change.
- **Tables:** [database.md](database.md) · **Backend internals:** [backend.md](backend.md) · **Screens:** [screen-plan.md](../design/screen-plan.md).

## 1. Three ways in

| Path | Used for | Auth |
|---|---|---|
| **Static catalogue files** `https://<project>.pages.dev/…` (Cloudflare Pages, built by the pipeline; see [catalogue-pipeline.md](catalogue-pipeline.md) section 9) | reading the whole catalogue: cities, places, photos, prices, estimates, blocks | none (public, read-only) |
| **Supabase directly** (`@supabase/supabase-js`, anon key, approval needed at Phase E) | reading and editing the user's own trips, expenses, packing, favourites and profile; the thin `destinations` registry | the user's session; **RLS decides** |
| **Backend** `https://<cloud-run-url>/v1` (RTK Query in [mobile/src/services/api.ts](../../mobile/src/services/api.ts)) | plan generation, suggestions, packing suggestions, weather, currency conversion, flight quotes, tours, account deletion | `Authorization: Bearer <Supabase access token>` where marked 🔒 |

The app never calls an outside API and never holds a secret.

## 2. Reads and writes, per screen

All money fields are `*_minor` integers + ISO codes, passed straight to MoneyText.

**How to read the table below (revised 2026-11-10).** Names such as `destinations`, `places_visible`, `place_prices_visible`, `photos`, `price_bands`, `cost_estimates`, `collections`, `collection_items` and `stories` now mean **the matching section of the static files**, not a Supabase table:

| Screen need | File |
|---|---|
| S06 Home (featured, popular, collections, stories) | `home.json` |
| S07/S08 Explore and search, filters | `search.json` (compact list) and `countries/<cc>.json` |
| S11–S13, S10, S34 detail, places, photos, prices, estimates | `cities/<slug>.json` |

- Files are plain `GET`s with ETag; the app sends `If-None-Match` and treats `304` as "unchanged". `index.json` carries the schema version and build time, so the app can ignore a file whose major schema version it does not know.
- The 2-year rule for Wikivoyage prices and hours is applied when the files are built. The app still checks each `as_of` date when it shows hours or a price.
- **Personal data** (`favourites`, `destination_requests`, `profiles`, `trips`, `trip_days`, `activities`, `trip_members`, `trip_budget_lines`, `expenses`, `packing_items`) stays in Supabase. **For now the app reads and writes trips and favourites through the backend** (`/v1/trips`, `/v1/favourites`, section 3), not the Data API directly (revised 2026-11-24). Trips and favourites are keyed by the **city slug** (migration 10); there is no destinations registry row behind them.
- **A saved plan block is an `activities` row with `block_key`, `place_key` (its first stop) and `details`**, a server-built snapshot of the block as the plan showed it (database.md section 9), not a foreign key, so a trip survives catalogue changes. Screens that showed "`places_visible` for pins" read the snapshot's stops.

| Screen | Reads (table or view → fields) | Writes |
|---|---|---|
| S06 Home | `destinations` (featured, popular ranks, category tags) + hero `photos`; `collections` + `collection_items`; `stories` (title, destination) | — |
| S07/S08 Explore, filters | `destinations` (name, country, category tags, best months) with text filter on name/country/tags; `countries` (continent) | — |
| S09 Collection | `collections`, `collection_items` → `destinations` | — |
| S10 Story | `stories` (chapters), `places_visible` for linked places, `photos` | — |
| S11 Destination | `destinations` (summary + link, best months, intro); `places_visible`; `place_prices_visible`; `photos`; `price_bands`; `cost_estimates` | `favourites` insert/delete 🔒 |
| S12 Gallery | `photos` (author, licence, link, storage path or Commons file) | — |
| S13 Attraction | `places_visible`, `place_prices_visible`, `photos` | "Add to a trip": `activities` insert 🔒 |
| S15–S17 Planner, pickers | `destinations` (search), `favourites`, `profiles.home_currency` | `destination_requests` insert 🔒 |
| S19 Trip | `trips`, `trip_days`, `activities` (+ `places_visible` for pins), `trip_members` | `trips` update (title, travellers…; `version` check), `rpc('set_trip_dates')`, `trips` delete (owner), `activities` insert/update/delete (reorder = update `day_id` + `position`) |
| S20 Activity editor | `places_visible` of the trip's destination | `activities` insert/update/delete |
| S22–S24 Budget, expense editor, insights | `trips` (budget), `trip_budget_lines`, `expenses` | `expenses` insert/update/delete |
| S25/S26 Packing | `packing_items` | `packing_items` insert/update/delete |
| S32 My Trips | `trips` (+ `trip_days` count, hero photo) for the user's memberships | — |
| S33/S36 Profile, edit name | `profiles` | `profiles` update (display name, home currency) |
| S34 Favourites | `favourites` → `destinations`, `photos` | `favourites` delete |

**Rules for app writes**

- Send `version` with updates to `trips` and `activities` (`.eq('version', v)`). Zero rows updated = someone else changed it → refetch and say so.
- Undo for deletes (S19, S32, S34) happens **before** the request: the row is hidden for the toast's duration and deleted only if the user doesn't undo.
- Photos (revised 2026-11-10): each photo record in the city file lists ready-made Commons URLs at standard widths (500, 960, 1280). If one fails to load, use the placeholder. Never another place's photo. **Every photo shows its author and licence** (from the record), with a link to the Commons file page.

## 3. Backend endpoints (`/v1`)

**Envelope (every response):**

```json
{ "data": { }, "error": null }
{ "data": null, "error": { "code": "plan_limit_reached", "message": "You've reached today's plan limit." } }
```

Every response carries `X-Request-Id`. Messages are safe to show; the app maps codes to its own copy where it wants different words.

### `GET /v1/health`

`200 {"data": {"status": "ok", "version": "0.1.0"}}`. No auth.

### `POST /v1/plans` 🔒 (S18: save a draft as a trip; built 2026-11-24)

The app first gets a draft (`POST /v1/plans/draft`, below), then saves the user's choice. Request (unknown fields are refused, at every level):

```json
{
  "city": "jaipur", "days": 2, "pace": "standard", "interests": ["history", "food"],
  "plan": { "days": [
    { "title": "Old city and gardens", "blocks": [ { "id": "jaipur-a01-morning-01", "note": "Go early." }, { "id": "jaipur-a07-afternoon-01" } ] },
    { "blocks": [ { "id": "jaipur-a03-full_day-01" } ] } ] },
  "generated_by": { "provider": "groq", "prompt_version": "plan-draft-v1" },
  "title": "Pink City weekend",
  "travellers": 2,
  "budget_minor": 1500000, "budget_currency": "INR",
  "start_date": "2026-12-10", "origin_code": "DEL"
}
```

- `city`, `days`, `pace`, `interests`: same rules as the draft. `plan` is **only the draft's choices**: block ids, and the AI's day titles (≤ 60) and notes (≤ 160). There is no place for names, minutes, prices, stops or photos; sending them is a `422 validation_error`.
- The server re-checks every id, day shape, pace cap and AI-text rule against today's catalogue, then rebuilds every fact from it. A plan that no longer passes is `422 plan_rejected` ("Make a new draft"). With `provider: "rules"`, any titles or notes sent are dropped (a rules plan has no AI text).
- `title` optional, 1–80 after trimming (default "Jaipur: 2 days"). `travellers` 1–50. `budget_minor` > 0 with an ISO `budget_currency`, stored exactly as typed. `start_date` optional (undated plan → Trips › Saved); with one, the end date is `start + days − 1` and each day gets its date. `origin_code` optional (3 capital letters).
- Response `201 {"data": {"trip_id": "uuid"}}`. Trip, days and one activity per block are saved in one transaction (all or nothing). The app opens S19 with `GET /v1/trips/{id}`.
- At most 200 saved trips per user (`409 trip_limit_reached`), so one account can't fill the shared database.
- **`Idempotency-Key: <uuid>`** (optional header, added 2026-11-26; the app should send a new one per "Save" tap and reuse it for retries). Within 24 hours, the same key with the same body saves nothing new: `201` with the first save's `trip_id` and the header `Idempotent-Replayed: true`, even if the catalogue changed or the user is at the trip cap. The same key with a different body is `422 idempotency_key_reused`. Two requests with the same key at the same moment save one trip; both get its id. Keys are per user. After 24 hours, or once that trip is deleted, the key saves a new trip. A key that isn't a UUID is `422 validation_error`.
- A block whose snapshot would be over 16 KB is `422 plan_too_large` ("This plan is too big to save. Make a new draft.").
- Errors: `401`, `409 trip_limit_reached`, `409 conflict` (a same-key save won and its trip was deleted at that moment; try again), `422 validation_error`, `422 plan_rejected`, `422 plan_too_large`, `422 idempotency_key_reused`, `404 not_found` (city not in the catalogue), `422 destination_not_available`, `429 rate_limited`, `503 catalogue_unavailable`, `503 service_unavailable` (no database). Budget lines and FX (rest of C4) come later.

### `GET /v1/trips?limit=20&cursor=…` 🔒 (S32 My Trips)

The user's trips (active membership), newest first. `limit` 1–50 (default 20); `cursor` is the opaque `next_cursor` from the previous page (a changed cursor is `422`).

```json
{ "data": { "trips": [ { "id": "uuid", "city_slug": "jaipur", "title": "Pink City weekend", "days": 2,
    "start_date": "2026-12-10", "end_date": "2026-12-11", "travellers": 2,
    "budget_minor": 1500000, "budget_currency": "INR", "pace": "standard", "created_at": "…" } ],
  "next_cursor": "…" | null }, "error": null }
```

### `GET /v1/trips/{trip_id}` 🔒 (S19)

`{"data": {"trip": {…summary fields, "interests", "origin_code", "catalogue_version", "generated_by": {"provider", "prompt_version"}}, "days": [ …same shape as the draft's days, plus "date" ], "disclaimer", "credits"}}`. Blocks come from the saved snapshots (so the trip reads the same after the catalogue changes); day titles, minutes and costs use the draft's rules. Someone else's trip and an unknown id are both `404 not_found` (never 403).

### `DELETE /v1/trips/{trip_id}` 🔒 (S19, S32)

Owner only. Days and activities go with it. `200 {"data": {"deleted": true}}`; `404` when there was nothing of yours to delete.

### `GET /v1/favourites`, `PUT` / `DELETE /v1/favourites/{city_slug}` 🔒 (S11, S34)

- `GET`: `{"data": {"favourites": [ {"city_slug": "jaipur", "created_at": "…"} ]}}`, newest first (at most 500).
- `PUT`: the slug must be in the published catalogue index (any tier, so browse-only cities count), else `404 not_found` and nothing is written. Idempotent. `200 {"data": {"city_slug": "jaipur", "favourite": true}}`.
- `DELETE`: idempotent (also for a city that has left the catalogue). `200 {"data": {"city_slug": "jaipur", "favourite": false}}`.
- A slug that fails the pattern is `422` before anything is read.

### `GET` / `PUT` / `DELETE /v1/favourite-places` 🔒 (Home, Explore, City; migration 12, owner decision 2026-11-29)

A saved **place** (a sight in a city), not a city. Stored by city slug and the catalogue's place key, plus the place's Wikidata QID when the catalogue gives one, plus the place's name **as the catalogue showed it when it was saved**.

- **Why the QID and the name snapshot:** the catalogue is about to clean place names and merge duplicates (Track 3), and a place key can change when that happens. The app matches a saved place to the catalogue by QID first and key second; if neither matches, it shows the saved name as "no longer available" instead of failing. The catalogue publishes no per-place QID yet: until it does, the backend takes it from the place's name markup (`#Q243` in `[[Paris/7th arrondissement#Q243|Eiffel Tower]]`), which covers only some places. **Dependency:** Track 3 should publish a `wikidata` field per place and keep a `previous_keys` list when it renames one.
- `GET`: `{"data": {"places": [ {"city_slug": "paris", "place_key": "see:…-eiffel-tower", "wikidata_qid": "Q243" | null, "place_name": "Eiffel Tower", "created_at": "…"} ]}}`, newest first (at most 500).
- `PUT` body `{"city_slug": "paris", "place_key": "see:…"}` (unknown fields refused). The backend reads the published city file: the city and a place with that exact key must exist, else `404 not_found` and nothing is written. The QID and the name are taken from the catalogue, never from the request. Idempotent: the same place saved again (same key, or the same QID under a new key in the same city; enforced by a unique index) changes nothing. A user with 500 saved places gets `409 favourite_limit_reached` (saving a place that is already saved still succeeds). `200 {"data": {"city_slug", "place_key", "wikidata_qid", "favourite": true}}`: `place_key` and `wikidata_qid` are those of the **row that is saved**. When the same place was already saved under another key (same QID in this city), `place_key` is that stored key, not the one in the request, so the app should reconcile to it. The same key saved again keeps its stored QID.
- `DELETE ?city_slug=paris&place_key=…` with optional `&wikidata_qid=Q243`: removes the user's rows for that city with that key, or with that QID when it is given (so a place whose key has since changed can still be removed). Idempotent, no catalogue check (a place that has left the catalogue can be removed). `200 {"data": {"city_slug", "place_key", "favourite": false}}`.
- The catalogue's own key and name are checked against the same rules before saving; a place whose key breaks them is `404 not_found` (a malformed catalogue entry is never a 500). Names are cut to 2000 characters before the markup is read, then to 200 when saved. Validation before anything is read: `city_slug` matches the slug pattern; `place_key` is 1–200 characters with no control characters and no `/`; `wikidata_qid` matches `^Q[1-9][0-9]{0,11}$`. Anything else is `422`.
- Deleting the account (`DELETE /v1/me`) deletes the user's saved places too (foreign key to `auth.users`, on delete cascade).

### `POST /v1/plans/draft` 🔒 (built 2026-11-23; not saved)

Request (unknown fields are refused):

```json
{ "city": "jaipur", "days": 2, "pace": "standard", "interests": ["history", "food"] }
```

- `city`: a catalogue slug (`^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 64). `days` 1–14. `pace` `relaxed` (≤ 300 min a day) | `standard` (≤ 420) | `packed` (≤ 540), default `standard`. `interests`: up to 6, no repeats, from the fixed list above. Interests only steer the AI's choice: catalogue blocks carry no interest tags, so they cannot filter.
- Response `200`:

```json
{ "data": {
  "city": { "slug": "jaipur", "title": "Jaipur", "version": "\"<etag>\"", "timezone": "Asia/Kolkata", "hero": { "thumb_url": "…", "credit": { … } } },
  "days": [ { "day": 1, "title": "Old city and gardens", "title_from_ai": true, "free_day": false, "minutes": 327,
      "blocks": [ { "id": "jaipur-a01-morning-01", "slot": "morning", "title": "Morning around Jantar Mantar",
          "intro": "…", "minutes": 228, "walk_km": 0.213, "day_trip": false,
          "note": "Go early, before the tour groups.", "note_from_ai": true,
          "stops": [ { "name": "Jantar Mantar", "lat": 26.92, "long": 75.82, "minutes_min": 120, "minutes_max": 180, "photo": { … } | null } ],
          "cost": { "label": "estimate", "foreigner": { "currency": "INR", "total_low_minor": 63375, "total_high_minor": 113875, "complete": false, "note": "Check on official site", … }, "resident": { … } } } ],
      "cost": { "label": "estimate", "foreigner": { "currency": "INR", "low_minor": 126750, "high_minor": 227750, "complete": false }, "resident": { … } } } ],
  "disclaimer": "Costs are approximate catalogue estimates. Check on the official site.",
  "credits": [ { "attribution": "…", "author": "…", "licence": "CC BY-SA 4.0", "licence_url": "…", "source_url": "…" } ],
  "generated_by": { "provider": "groq", "prompt_version": "plan-draft-v1", "fallback_reason": null } },
  "error": null }
```

- `generated_by.provider`: `groq` | `gemini` | `openrouter` | `rules`. With `rules`, `fallback_reason` is `no_providers` (no AI key set), `all_failed` (every provider failed or ran out of time) or `ai_invalid` (the AI's plan still broke the rules after one repair). `prompt_version` is then null and there is no AI text (`title_from_ai` and `note_from_ai` are false; the day title is the first block title the catalogue has).
- Everything except `day.title` and `block.note` comes from the catalogue. A day's `cost` side is the sum of its blocks only when every block total is known and in one currency, otherwise `null` (unknown is never 0; no conversion). A day with no blocks has `free_day: true` and the title "Free day: no more checked plans for this city".
- Limits: 60 requests a minute per user (`rate_limited`), 10 new AI generations an hour per user (`plan_limit_reached`; cached answers don't count). Both are in memory per instance until C5.
- Errors: `401 unauthorized`, `422 validation_error`, `404 not_found` (slug not in the catalogue), `422 destination_not_available` (browse-only or not ready), `429 rate_limited` / `plan_limit_reached` (with `Retry-After`), `502 plan_invalid` (the AI's answer still broke the rules after one repair **and** the rules plan failed too), `503 catalogue_unavailable`, `503 ai_unavailable` (no AI answered **and** the rules plan failed). Neither has happened in the sweep of all 70 plannable cities.
- App timeout: 60 s (the backend stops calling AI after 55 s).

### `POST /v1/trips/{trip_id}/regenerate` 🔒 (S19 menu)

Body: optional changes (`days`, `start_date`, `interests`, `pace`, `budget_minor`, `budget_currency`, `travellers`). It rebuilds the plan's `source = 'plan'` activities and the budget lines, and keeps the user's own activities (on the same day number when it still exists, otherwise on the last day). Needs owner/editor. `200 {"data": {"trip_id": "uuid", "version": 7}}`. Counts toward the daily plan limit.

### `GET /v1/weather?lat=26.92&lon=75.82&dates=2026-12-10,2026-12-11` 🔒 (Trip day tabs; **approved by the owner 2026-12-06**)

Weather for the days of a trip, at one point (the city's centre, from the catalogue). It replaces the old `GET /v1/destinations/{id}/weather` stub (MET Norway, "today only", never built), which is deleted from this contract.

- Query: `lat` (−90…90), `lon` (−180…180), `dates`: 1–14 comma-separated `YYYY-MM-DD` dates, no repeats. Anything else is `422 validation_error`.
- **Two modes, chosen per day by the backend** (the app never decides):
  - `forecast`: the day is today or up to 15 days ahead (16 days in all), counted on the **location's** calendar. Source: Open-Meteo forecast API, one call for all such days.
  - `typical`: the day is further ahead. The values are an **average over the same dates in the last 10 complete years** (the day itself ±3 days, to smooth out one odd year). Source: Open-Meteo archive API, one call per year (10 calls), then averaged. If fewer than **7** of the 10 years answer, the day is not given at all (a thin average is not called "typical"). A year's window never reaches the last 7 days (the archive has none yet). It is never shown as a forecast.
  - A **past** day gets no entry (an old day is not "typical weather").
- Response `200`:

```json
{ "data": {
  "days": [
    { "date": "2026-12-10", "mode": "forecast", "temp_max_c": 27.4, "temp_min_c": 12.1, "condition": "partly_cloudy" },
    { "date": "2027-02-03", "mode": "typical",  "temp_max_c": 25.0, "temp_min_c": 10.6, "condition": "clear" } ],
  "attribution": { "text": "Weather data by Open-Meteo.com", "url": "https://open-meteo.com/", "licence": "CC BY 4.0",
                   "licence_url": "https://creativecommons.org/licenses/by/4.0/",
                   "note": "Typical values are averages of past years, calculated by VoyageHub." } },
  "error": null }
```

- `days` is in request order. **A day with no data is left out** (past day, upstream gap): the app shows no chip for it. `days` may be `[]`.
- `temp_*_c`: °C, one decimal. `typical` temperatures are the mean of the daily highs and the mean of the daily lows. `condition` is one of `clear`, `partly_cloudy`, `cloudy`, `fog`, `drizzle`, `rain`, `snow`, `thunderstorm`, or `null` if Open-Meteo sends a code we do not know (the temperatures are still shown). The backend maps Open-Meteo's WMO codes to these (`typical`: the most common code in the window); the app has no WMO table. There is no rain chance, wind or text summary: not needed by the design (add later, additive).
- `attribution` is always present so the app does not hard-code the credit. The app shows "Weather data by Open-Meteo.com" (linked) under the day tabs, and for `typical` days the caption says "Typical weather for these dates (average of past years)"; for `forecast` days, "Forecast".
- **Caching** (**in memory, per instance: lost on every restart and not shared between instances. Fine for v1**; a shared cache comes only if the numbers below start to matter): `lat` and `lon` are rounded to 2 decimals (about 1 km) before anything else, so the same city is one cache entry for every user. Keys: `forecast|lat|lon|date` (kept 1 hour) and `typical|lat|lon|MM-DD` (kept 30 days; the year is not in the key, since the average does not depend on it). The key holds every input that changes the result. A day in the cache is not fetched again.
- **Outside calls:** Open-Meteo, `timezone=auto`, 5 s timeout on each call, no retries, no sleeps. The 10 archive calls go through **one small pool shared by the whole instance (4 at a time)**, so a burst of requests queues instead of flooding Open-Meteo, and all years together get 8 s (a slower year counts as failed). After an Open-Meteo `429` the instance makes **no calls for 60 s** (those requests get no chips or the `502` rule below). The worst case for one new city and month is 1 forecast call + 10 archive calls, then nothing for 30 days.
- **Limits:** the existing 60 requests a minute per user, **and** 30 requests an hour per user that have to call Open-Meteo (cache misses only; cached answers are free). Both answer `429 rate_limited` with `Retry-After`. Open-Meteo's free limits are 600 a minute, 5,000 an hour, 10,000 a day. Not done in v1: coordinates are not checked against the catalogue, so one user can still fill the cache with made-up places (30 fetches an hour each); and there is no single-flight, so users opening the same new city at the same moment each fetch it once.
- Errors: `401 unauthorized`, `422 validation_error`, `429 rate_limited` (with `Retry-After`). If Open-Meteo fails for **some** days, those days are left out (`200`). If a call failed and **nothing at all** could be returned (no cached day either), `502 upstream_unavailable` (no raw upstream text; the log has the error class and status only, never the location). The app treats both the same way: no chips.
- App timeout: 10 s.
- **Differs from earlier docs:** `docs/research/data-sources.md` and `backend.md` chose MET Norway as the main weather source (commercial use allowed) and Open-Meteo only as a fallback while the app earns nothing. MET Norway has no history, so it cannot give "typical weather", and the owner asked for Open-Meteo on 2026-12-06. This endpoint is therefore Open-Meteo only; the owner approved this on 2026-12-06 and `data-sources.md` and `backend.md` now carry the same note.
- **Licence limit (decision for later):** Open-Meteo's free API is for **non-commercial use only**. It is fine for the demo and the free app. A paid launch needs a commercial Open-Meteo plan or another source before the first paid user. The attribution above is required by CC BY 4.0.

Not in this endpoint: the user's own weather alerts, hourly data, past trips, units other than °C (the app converts if it ever needs °F).

### `GET /v1/destinations/{id}/suggestions?category=stay|food&currency=INR` (S11 Stay/Food tabs)

### `GET /v1/trips/{trip_id}/suggestions?category=stay|food|activities|transport&band=budget|mid|premium` 🔒 (S21)

```json
{ "data": {
  "category": "stay", "band": "budget", "currency": "INR",
  "items": [
    { "title": "Old City (around Hawa Mahal)", "why": "Walk to the main sights; guesthouses and havelis.",
      "price": { "min_minor": 75000, "max_minor": 200000, "currency": "INR", "unit": "per_room_night",
                 "source": "Wikivoyage", "year": 2025, "samples": 4 },
      "ai_suggestion": true,
      "link": { "label": "Search on Booking.com", "site": "booking.com", "url": "https://www.booking.com/searchresults.html?ss=Jaipur…" } }
  ],
  "footer": "Prices are estimates. Check on the booking site." } }
```

- `price` is `null` when there's no dated band ("Not available"). Amounts come from `price_bands` (converted to `currency` with the dated rate, `rate_date` included when converted), **never from the AI**.
- AI text is cached per destination × category × band × prompt version × model, since those are the only inputs the AI receives. The trip's budget picks the default band in code.
- `activities`: Viator tours when that feature is on (each with its price, "from Viator, live" and fetch time), otherwise catalogue places not yet in the plan plus a "Find tours" link. `transport`: fixed link-outs for the country (IRCTC, redBus, ixigo; 12Go later). No fares.
- Links come only from the fixed pattern table. The app opens them in a Custom Tab.

### `POST /v1/trips/{trip_id}/packing/suggest` 🔒 (S25)

No body. Inserts AI items (`source = 'ai'`) the trip doesn't already have and never removes or changes existing items. `200 {"data": {"added": 12}}`. On AI failure: `503 ai_unavailable` (the screen shows "Add your own" + Retry).

### `POST /v1/fx/convert` 🔒 (S22, S24, Planner's per-person-per-day line)

```json
{ "to": "INR", "items": [ { "id": "expense-uuid", "amount_minor": 1250, "currency": "EUR" } ] }
```

```json
{ "data": { "to": "INR", "items": [
  { "id": "expense-uuid", "converted_minor": 131863, "rate": "105.49", "rate_date": "2026-11-08",
    "provider": "Frankfurter", "credit": null } ],
  "unavailable": [] } }
```

- Up to 200 items per call. Same currency → returned unchanged with `rate: "1"`.
- Rounding: half-even to the target currency's ISO minor-unit exponent (JPY 0, INR 2, KWD 3…).
- An item with no rate goes in `unavailable` (the app shows the typed amount + "Conversion not available").
- `credit` is a required link text when the ExchangeRate-API fallback was used.

### `GET /v1/trips/{trip_id}/flight-quote` 🔒 (S19 "Getting there"; Phase G)

`200` with `{price_minor, currency, found_at, source: "Aviasales", link}`, or **`204 No Content`** when there's no real, unexpired price → the card is hidden and a plain "Check flights" link stays.

### `GET /v1/destinations/{id}/tours` (Phase G)

Viator Basic Access results, cached ≤ 1 hour, each with price, currency, fetch time, a Viator link and, only if Viator's display rules allow, its rating credited to Viator. `404 feature_unavailable` until the sign-up.

### `DELETE /v1/me` 🔒 (S05; built 2026-11-24, renamed from `/v1/account`)

Body `{"confirm": "DELETE"}` (anything else is `422`). `200 {"data": {"deleted": true}}`, then the app signs out. The backend first asks Supabase whether the session is still good: if not, `401` and nothing is deleted. A Supabase failure → `502 account_delete_failed`, and nothing was deleted. If the delete was sent but its answer was lost (timeout), `502 account_delete_unconfirmed`: it may have worked, so the app asks the user to sign in again to check. `503 service_unavailable` when account deletion is not configured on the server. The trips, days, activities, favourites and profile go in the same delete.

## 4. Error codes

| HTTP | `code` | When | Screen behaviour |
|---|---|---|---|
| 422 | `validation_error` | body or query fails validation (field details in `error.fields`) | inline field errors |
| 401 | `unauthorized` | missing, invalid or expired token | refresh the session once, then S04 sign-in prompt |
| 403 | `forbidden` | not allowed on this trip (e.g. viewer regenerating) | message, no retry |
| 404 | `not_found` | trip or destination not visible to this user | "This trip no longer exists" |
| 404 | `feature_unavailable` | partner feature not switched on | hide the card |
| 409 | `generation_in_progress` | a plan is already being made for this user | "We're still building your last plan" |
| 409 | `trip_limit_reached` | `POST /plans`: the user already has 200 saved trips | "Delete some trips to save a new one" |
| 409 | `version_conflict` | regenerate on a stale version | refetch |
| 422 | `plan_rejected` | `POST /plans`: the saved choices no longer pass the plan rules against today's catalogue | "This plan no longer matches the catalogue. Make a new draft." |
| 422 | `destination_not_available` | destination not published, or not plannable (`"plannable": false`: no auto-checked blocks yet) | "Not in VoyageHub yet" |
| 429 | `plan_limit_reached` | 5 plans today (C5); for `/plans/draft` today: 10 new AI generations an hour (`Retry-After`) | "You've reached today's plan limit" |
| 429 | `rate_limited` | over 60 requests a minute (`Retry-After` header) | wait and retry once |
| 502 | `upstream_unavailable` | an outside source failed and there's no fallback | that part says "Not available" |
| 502 | `account_delete_unconfirmed` | `DELETE /me`: the delete was sent but its answer was lost (timeout), so it may have worked | "We couldn't confirm the deletion. Sign in again to check." (a failed sign-in means it worked) |
| 502 | `account_delete_failed` | `DELETE /me`: the Supabase session check or Auth Admin call failed | "Nothing was deleted. Try again." |
| 502 | `plan_invalid` | `/plans/draft`: the AI's plan still broke the rules after one repair and the rules fallback failed too | "We could not build a reliable plan. Try again." |
| 503 | `ai_unavailable` | every AI provider failed or the budget is used (for `/plans/draft`: only when even the rules path fails) | per screen (S25: "Add your own") |
| 503 | `catalogue_unavailable` | the published catalogue could not be read and no copy under an hour old is held | retry later |
| 500 | `internal_error` | anything else (logged with the request id) | ErrorState + Retry |

## 5. Timeouts the app should use

| Call | App timeout |
|---|---|
| `POST /plans`, `/plans/draft`, `/regenerate` | 60 s (S18), one request per tap |
| suggestions, packing suggest | 30 s |
| weather (`/v1/weather`), FX, flight quote, tours | 10 s |
| everything else | 15 s |

## 6. Versioning

- All paths start with `/v1`. A breaking change gets `/v2` while `/v1` keeps working until the store version that uses it is gone.
- Additive fields are not breaking; the app ignores unknown fields.
