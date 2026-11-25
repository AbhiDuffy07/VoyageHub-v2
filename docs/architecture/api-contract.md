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
- **Still read from Supabase** (personal data): `favourites`, `destination_requests`, `profiles`, `trips`, `trip_days`, `activities`, `trip_members`, `trip_budget_lines`, `expenses`, `packing_items`, and the `destinations` registry (id, slug, name, country code, status) that trips and favourites point to.
- **`activities` stores a catalogue place by `place_key` plus a snapshot of its title and coordinates** (database.md section 9), not by a foreign key, so a trip survives catalogue changes. Screens that showed "`places_visible` for pins" read the snapshot.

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

### `POST /v1/plans` 🔒 (S18)

Request:

```json
{
  "destination_id": "uuid",
  "origin_code": "DEL",
  "start_date": "2026-12-10",
  "days": 3,
  "travellers": 2,
  "budget_minor": 1500000,
  "budget_currency": "INR",
  "interests": ["history", "food"],
  "pace": "standard"
}
```

- `start_date` optional (undated plan → Trips › Saved). `days` 1–14 is always required; with a start date, the end date is `start + days − 1`.
- `interests`: up to 6 from the fixed list (history, architecture, spiritual, food, nature, markets, photography, family, nightlife, shopping, adventure, relaxing).
- Response `201 {"data": {"trip_id": "uuid"}}`. The plan is already saved; the app opens S19 and reads the trip from Supabase.
- Typical time: a few seconds (no AI call). The app shows one honest indeterminate indicator and gives up at 60 s.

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

### `GET /v1/destinations/{id}/weather` (S11)

```json
{ "data": { "available": true, "temp_c": 31.1, "symbol": "clearsky_day", "summary": "Clear sky",
            "today_min_c": 18.0, "today_max_c": 31.0, "source": "MET Norway", "fetched_at": "2026-11-09T09:20:00Z" } }
```

When no source answers: `{"data": {"available": false}}` → "Weather not available". No auth.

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

### `DELETE /v1/account` 🔒 (S05)

Body `{"confirm": "DELETE"}`. `200 {"data": {"deleted": true}}`, then the app signs out. Any failure → `502 account_delete_failed`, and nothing was deleted.

## 4. Error codes

| HTTP | `code` | When | Screen behaviour |
|---|---|---|---|
| 422 | `validation_error` | body or query fails validation (field details in `error.fields`) | inline field errors |
| 401 | `unauthorized` | missing, invalid or expired token | refresh the session once, then S04 sign-in prompt |
| 403 | `forbidden` | not allowed on this trip (e.g. viewer regenerating) | message, no retry |
| 404 | `not_found` | trip or destination not visible to this user | "This trip no longer exists" |
| 404 | `feature_unavailable` | partner feature not switched on | hide the card |
| 409 | `generation_in_progress` | a plan is already being made for this user | "We're still building your last plan" |
| 409 | `version_conflict` | regenerate on a stale version | refetch |
| 422 | `destination_not_available` | destination not published, or not plannable (`"plannable": false`: no auto-checked blocks yet) | "Not in VoyageHub yet" |
| 429 | `plan_limit_reached` | 5 plans today (C5); for `/plans/draft` today: 10 new AI generations an hour (`Retry-After`) | "You've reached today's plan limit" |
| 429 | `rate_limited` | over 60 requests a minute (`Retry-After` header) | wait and retry once |
| 502 | `upstream_unavailable` | an outside source failed and there's no fallback | that part says "Not available" |
| 502 | `account_delete_failed` | Auth Admin call failed | "Nothing was deleted. Try again." |
| 502 | `plan_invalid` | `/plans/draft`: the AI's plan still broke the rules after one repair and the rules fallback failed too | "We could not build a reliable plan. Try again." |
| 503 | `ai_unavailable` | every AI provider failed or the budget is used (for `/plans/draft`: only when even the rules path fails) | per screen (S25: "Add your own") |
| 503 | `catalogue_unavailable` | the published catalogue could not be read and no copy under an hour old is held | retry later |
| 500 | `internal_error` | anything else (logged with the request id) | ErrorState + Retry |

## 5. Timeouts the app should use

| Call | App timeout |
|---|---|
| `POST /plans`, `/plans/draft`, `/regenerate` | 60 s (S18), one request per tap |
| suggestions, packing suggest | 30 s |
| weather, FX, flight quote, tours | 10 s |
| everything else | 15 s |

## 6. Versioning

- All paths start with `/v1`. A breaking change gets `/v2` while `/v1` keeps working until the store version that uses it is gone.
- Additive fields are not breaking; the app ignores unknown fields.
