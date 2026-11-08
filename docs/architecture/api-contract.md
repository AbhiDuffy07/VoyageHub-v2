# API contract (mobile app ↔ Supabase and backend)

- **Date:** 2026-11-09 · **Status:** approved design. FastAPI also publishes the live OpenAPI schema at `/docs` once built. Where that schema and this doc disagree, fix one of them in the same change.
- **Tables:** [database.md](database.md) · **Backend internals:** [backend.md](backend.md) · **Screens:** [screen-plan.md](../design/screen-plan.md).

## 1. Two ways in

| Path | Used for | Auth |
|---|---|---|
| **Supabase directly** (`@supabase/supabase-js`, anon key, approval needed at Phase E) | reading the catalogue; reading and editing the user's own trips, expenses, packing, favourites and profile | none (signed out) or the user's session; **RLS decides** |
| **Backend** `https://<cloud-run-url>/v1` (RTK Query in [mobile/src/services/api.ts](../../mobile/src/services/api.ts)) | plan generation, suggestions, packing suggestions, weather, currency conversion, flight quotes, tours, account deletion | `Authorization: Bearer <Supabase access token>` where marked 🔒 |

The app never calls an outside API and never holds a secret.

## 2. Supabase reads and writes, per screen

All money fields are `*_minor` integers + ISO codes, passed straight to MoneyText.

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
- Photos: `storage_path` → `<SUPABASE_URL>/storage/v1/object/public/photos/<path>/{500|1280}.jpg`. If that fails, use the Commons file at a standard width (500, 960 or 1280), then the placeholder. Never another place's photo.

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
| 422 | `destination_not_available` | destination not published or has no approved blocks | "Not in VoyageHub yet" |
| 429 | `plan_limit_reached` | 5 plans today | "You've reached today's plan limit" |
| 429 | `rate_limited` | over 60 requests a minute (`Retry-After` header) | wait and retry once |
| 502 | `upstream_unavailable` | an outside source failed and there's no fallback | that part says "Not available" |
| 502 | `account_delete_failed` | Auth Admin call failed | "Nothing was deleted. Try again." |
| 503 | `ai_unavailable` | every AI provider failed or the budget is used | per screen (S25: "Add your own") |
| 500 | `internal_error` | anything else (logged with the request id) | ErrorState + Retry |

## 5. Timeouts the app should use

| Call | App timeout |
|---|---|
| `POST /plans`, `/regenerate` | 60 s (S18), one request per tap |
| suggestions, packing suggest | 30 s |
| weather, FX, flight quote, tours | 10 s |
| everything else | 15 s |

## 6. Versioning

- All paths start with `/v1`. A breaking change gets `/v2` while `/v1` keeps working until the store version that uses it is gone.
- Additive fields are not breaking; the app ignores unknown fields.
