# VoyageHub v2 — data sources (research Part 1 of 3)

- **Date checked:** 2026-11-08 (every limit, term and test below is from this date unless a different date is given).
- **Status:** research for the owner's decision. Part 2 (backend architecture) and Part 3 (database schema) build on it.
- **Owner answers used:** the app **may earn money later** (affiliate links or ads), so every primary source must allow commercial use. AI providers are judged **from docs only**. Their JSON reliability and speed are tested in Part 2 with real keys.
- **How facts are labelled:** **Documented** = read on the provider's own page (link given). **Tested** = a real call made from this machine today, 3 runs each, one after another. **Estimate** = my calculation, with the assumptions written down. **Could not reach** = the page failed or showed nothing; nothing was filled in from memory.

## 1. Decisions at a glance

| # | Need | USE | Fallback | NOT USING | Key? | Free limit (documented) | Users per day the free tier supports (estimate) |
|---|---|---|---|---|---|---|---|
| 1 | Photos | **Wikimedia Commons** (copies stored by us, owner-approved) | Commons hotlink at a standard width, then the photo placeholder. Unsplash API only for a place with no usable Commons photo | Pexels (new API keys paused; the old dataset's Pexels photos were wrong) | No | API: 200 req/min with a proper User-Agent; image files: no documented cap | **No user limit.** Photos are fetched once per destination at import time, not per user |
| 2 | Catalogue (destinations + attractions) | **Wikidata** (CC0) as the backbone + **Wikivoyage** "See" listings (CC BY-SA) for the curated attraction list | The owner adds or fixes rows by hand in the Supabase dashboard | OpenStreetMap/Overpass (share-alike risk, public server bans app backends, timed out 2 of 3 runs); OpenTripMap (free tier non-commercial, looks unmaintained) | No | Offline import only; the app never calls these live | **No user limit** (data lives in our database) |
| 3 | AI itinerary | **Groq `openai/gpt-oss-120b`** with strict JSON schema | Groq `openai/gpt-oss-20b` (separate quota) → **Gemini paid tier** → honest "We couldn't build this plan" | OpenRouter free models in production (50 requests/day, small models, some providers may train on prompts); **Gemini free tier for real users** (trains on prompts; not allowed for EEA/UK/Swiss users) | Yes (backend only) | Groq free: 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD per model | **~30 active planners per day, about 1 plan per minute at most.** This is the real bottleneck |
| 4 | Weather | **MET Norway** (`api.met.no`, commercial use allowed) | Open-Meteo, **only while the app has no ads or subscriptions**, then "Weather not available" | Open-Meteo as primary (free tier is non-commercial only) | No (User-Agent required) | 20 requests/second total for the whole app | **No user limit.** Cached per destination: at most ~900 calls/day for 110 cities |
| 5 | Currency rates | **Frankfurter v2** (161 currencies, daily, commercial use allowed) | ExchangeRate-API open endpoint (needs a credit link) → last stored rate with its date → "Conversion not available" | fawazahmed0 currency-api (terms page unreachable, data sources unclear) | No | No quotas; rate-limited only to stop abuse | **No user limit** (1–2 calls per day) |
| 6 | Wikipedia summary (Overview tab) | **Wikipedia REST `page/summary`** | MediaWiki Action API `extracts`, then the stored copy | — | No | 200 req/min with a proper User-Agent | **No user limit** (stored at import time, refreshed monthly) |
| 7a | Flight prices (later) | **Travelpayouts Data API: provisional** (decide after sign-up) | Hide the price card (product rule) and keep a plain "Check flights" link | Amadeus Self-Service (shut down July 2026); Kiwi Tequila (could not confirm it's open) | Yes (backend only) | Cached prices (48 h for "latest"); search API 200 queries/hour per IP | Data API cache: not measured |
| 7b | Maps (later) | **MapLibre + OpenFreeMap tiles** (no key, commercial use allowed) | Self-hosted Protomaps file (one static file) | Google Maps SDK (key inside the app); OSM's own tile server; Stadia and MapTiler free plans (non-commercial) | No | "No limits on the number of map views" | **No documented limit** (donation-funded, no SLA) |
| 7c | Trains and buses in India (later) | **Link out only**, with no prices | — | Any "train API" (no official public API exists; IRCTC works only through licensed partners) | No | — | — |
| 7d | Booking links (later) | Plain search links to well-known sites, built from fixed patterns (never AI-made URLs) | The site's home page | — | No | — | — |

**The three things to know first**

1. **The old dataset can't be imported as it is.** 52 of 110 cities share one tropical-beach photo. 35% of attractions have no coordinates. Every description is template filler ("Explore Jaipur, a vibrant destination in India."), and every cost is a meaningless string ("₹100L"). It also has **no Lisbon** (only 22 countries, exactly 5 cities each). Section 3 has the details.
2. **The free AI tier is the bottleneck.** It's enough for development and a closed beta, but not for a public launch. The approved plan says "Gemini and other free models as fallbacks". That is no longer safe: Gemini's free tier trains on prompts and is not allowed for EEA/UK/Swiss users. The realistic fallback is **Gemini's paid tier**, which needs a billing account and therefore the owner's approval (section 4.3).
3. **The "wow" is real and free.** Commons photos of Jaipur and Lisbon are sharp, bright, correctly placed and properly licensed. Wikivoyage plus Wikidata give 22–35 real attractions per city with coordinates (section 5).

## 2. Method

- **Tested:** about 25 endpoints, each called 3 times in a row with `curl`. Raw responses were kept in a scratchpad outside the repo. User-Agent `VoyageHub-research/0.1 (https://github.com/AbhiDuffy07)`. Times are total request time from Windows 11 on a home connection in India. The first run is usually slower (cold cache).
- **Documented:** official docs, terms and status pages read on 2026-11-08 (links in section 9).
- **Not tested:** anything that needs a key: Groq, Gemini, Unsplash, Pexels, OpenTripMap, Travelpayouts. Also AI JSON reliability and latency (owner's choice: Part 2).
- **Could not reach:**
  - Travelpayouts support articles (HTTP 403).
  - GitHub pages for Frankfurter, Open-Meteo, fawazahmed0 and OpenFreeMap (HTTP 504, twice each), so their star counts, last-commit dates and project ages are unknown.
  - The OpenRouter and Google AI Studio status pages (JavaScript-only).
  - Amadeus, Kiwi Tequila, Agoda, IRCTC and redBus pages (JavaScript-only or timed out).
  - Groq's pricing page (redirects to the home page).
  - Gemini's per-model free limits (shown only inside AI Studio after sign-in).

## 3. Old dataset audit (`VoyageHub_fresh/backend/destinations_with_real_attractions_final.json`, read-only)

| Check | Result | What it means |
|---|---|---|
| Size | 110 destinations, 1,870 attractions, 22 countries × exactly 5 cities, exactly 17 attractions per city | Machine-generated to a quota, not curated |
| Lisbon / Portugal | **Not in the dataset** | The Lisbon sample in section 5 comes from the new sources only |
| Destination photo | All 110 hotlinked from `images.pexels.com`. **15 photos are shared by several cities; one beach photo is used for 52 cities** (Jaipur, Kyoto, Cusco, Santorini, Goa, …) | Viewed by eye: Jaipur = palm-tree beach; Delhi = a Kerala houseboat; Paris = a man posing at the Arc de Triomphe (a person as the subject, and the same photo is used for Buenos Aires, Córdoba, Nairobi and Guadalajara). Agra (Taj Mahal) is the only correct one checked. **Throw all of them away** |
| Destination description | 44–60 characters, one template sentence | Replace with the Wikipedia summary plus an owner-reviewed line |
| `avgCost` | Strings like `"₹100L"` for every city (₹68L–₹129L) | Meaningless. PRODUCT.md already says "no daily cost without a named source and date". **Drop** |
| `rating` (city + attraction) | 4.2–4.7, invented | Already hidden in v1. **Drop** |
| `bestSeason` | One word ("Autumn") | Wrong for the southern hemisphere and the tropics. Replace with months (Part 3), owner-reviewed |
| Attraction coordinates | **655 of 1,870 (35%) missing**. Only 3 cities have all 17. Kruger and Halong Bay have none | The present ones look accurate: Hawa Mahal is within ~15 m of Wikivoyage's point |
| Coordinates far from the city (> 75 km from the city's median point) | 7: Plaza España (Mendoza) 196 km and Pinacoteca (São Paulo) 306 km are **wrong**. Abu Simbel (Aswan, 234 km), Elafonisi (Crete) and two Garden Route sites are real day trips or regional | Fix the 2 wrong ones. Mark day trips as such |
| Duplicates within a city | 0 names, 0 coordinate pairs | Good |
| Types | 180+ free-text values ("Museum", "Art Museum", "Historic Site", "Historical Site", "Public Square", "Square"…) | Map to a small fixed list in Part 3 |
| `isUNESCO` | 343 flagged. Spot checks (Delhi, Agra, Mumbai, Goa, Paris, Jaipur) are defensible ("inside a World Heritage site"), but Venice, Machu Picchu and Halong Bay flag all 17 | Re-derive from Wikidata P1435 instead of trusting the flag |
| Attraction descriptions | 59–186 characters, readable, of unknown origin (probably AI) | Usable only as a draft for owner review. Prefer Wikivoyage/Wikidata text with credit |
| Currencies needed by the 22 countries | 18: ARS AUD BRL CAD CNY EGP EUR INR JPY KES MAD MXN NZD PEN THB USD VND ZAR | ECB alone lacks **6** (ARS, EGP, KES, MAD, PEN, VND). Frankfurter v2 covers all 18 (tested) |

**Cleaning list before anything goes into Supabase (Part 3):**

1. Match each city and attraction to a Wikidata ID (Wikivoyage listings already carry most IDs; 23 of 35 for Jaipur).
2. Take coordinates from Wikivoyage or Wikidata. Leave them empty when unknown, which means no pin (the product rule).
3. Drop `avgCost`, `rating`, the template descriptions and every Pexels URL.
4. Replace `bestSeason` with owner-reviewed months.
5. Normalise `type`.
6. Re-derive the UNESCO flag from Wikidata.
7. Fix the two wrong coordinates.
8. Add the missing cities the owner wants (Lisbon first, as it's in the quality check).

**Recommendation:** treat the old file only as a **list of city names** to seed the new import, not as data.

## 4. Each need in detail

### 4.1 Photos (destinations + attractions)

| | Wikimedia Commons | Unsplash API | Pexels API |
|---|---|---|---|
| Free limits (documented) | API: 10 req/min without a User-Agent, **200 req/min with a compliant User-Agent**, 3 concurrent. New in 2026, "subject to experimentation and change". Image files: no documented cap | Demo 50 req/h; production 1,000 req/h after approval. Image loads don't count | 200 req/h, 20,000 req/month; "unlimited for free" on request |
| At the limit | HTTP 429 + `Retry-After`; 403 if the User-Agent is missing | Not documented; "access turned off" for abuse | HTTP 429 |
| Storing | Allowed and **recommended** ("download files for reuse"). Hotlinking is allowed but "not generally recommended" because files get renamed or deleted | **Must hotlink** `photo.urls`, must call the download-tracking endpoint, keep `ixid` | No storage rule found; ToS bans "bulk, large-scale or systematic copying" |
| Attribution | Author + licence + link (CC BY / BY-SA); say "cropped" if we crop | "Photo by {Name} on Unsplash" with UTM links, every time it's shown | API docs: prominent link to Pexels; licence page: not required (the pages conflict) |
| Commercial use | Yes (CC BY, BY-SA, CC0, FAL); people's faces may need consent | Yes (Unsplash licence; not fully re-read) | Yes, with model/brand-release warnings |
| Key | None | Yes | Yes. **"New API key issuance is currently paused"** |
| Right place? (tested) | Yes: Amber Fort, Jal Mahal, Hawa Mahal, Praça do Comércio and two Lisbon viewpoints, all correct and sharp. Keyword search alone also returns noise (Lisbon zoo pigs, a cemetery) | Not tested (needs a key) | Old dataset: mostly wrong |
| Reliability | Wikimedia status: 1 API outage in the last 2 weeks (28 Oct, ~1 h 45 m) | Status page: no incidents in 2 weeks. History: retired `source.unsplash.com` (2021–2024) | No status page |
| Exit plan | Our stored copies keep working even if Commons is down | — | — |

**Tested:**

| Call | Runs (s) | Sample |
|---|---|---|
| Commons search "Jaipur" in Quality images, with `imageinfo` + `extmetadata` | 1.14 / 0.19 / 0.24 | 12 hits: Amber Fort 5304×3315 FAL by A.Savin; Hawa Mahal 3888×3784 CC BY-SA 4.0 by Jakub Hałun; … |
| Commons search "Lisbon" in Quality images | 1.29 / 0.19 / 0.20 | 12 hits: Praça do Comércio 5632×3984 CC BY-SA 4.0 by Berthold Werner; … |
| Thumbnail widths 250/330/500/960/1280/1920 | 0.21–1.14 | 12–629 KB |
| Thumbnail width **640** | — | **HTTP 400** "Use thumbnail sizes listed on w.wiki/GHai" |

**Important finding:** Wikimedia now serves only **standard widths: 20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840 px**. Hotlinks at any other width are rejected ([Common thumbnail sizes](https://www.mediawiki.org/wiki/Common_thumbnail_sizes), phab T414805).

**Decision:** **USE Commons.** The backend's import job picks candidates (the Wikidata P18 "main image" first, then Commons Quality, Featured or Valued images of the item). **The owner approves them** in the dashboard, the same review flow as stories. Approved files are copied to our own storage at 500, 960 and 1280 px; Part 2 decides where, after checking that storage service's free egress, which was not checked here. **Fallback:** hotlink the Commons file at a standard width, then the DESIGN.md photo placeholder. Unsplash only for a place with no acceptable Commons photo, after applying for production. **NOT USING Pexels.**

**Photo quality rules** (these extend DESIGN.md › Photos)

1. **Licence allow-list:** CC0, Public Domain, CC BY 2.0–4.0, CC BY-SA 2.0–4.0, Free Art License (FAL). **Reject** NC, ND (we crop), GFDL-only, "fair use" and anything without a machine-readable licence.
2. **Resolution:** original long side **≥ 2,000 px** for a hero, ≥ 1,280 px for cards and the gallery. Serve 500 px (cards), 960 px (gallery), 1280 px (hero); 1920 only for tablets.
3. **Shape:** landscape 4:3 to 2:1 for heroes and the gallery. Must survive a centre crop to the photo-card shape (about 2:3). Reject panoramas wider than 2.5:1 (one Lisbon hit was 11,728×3,091).
4. **Content:** the place is the subject; daylight or golden hour; colour (no black-and-white, sepia or heavy HDR); no watermarks, borders, text, collages, maps or diagrams; **no adverts, alcohol branding or a recognisable face as the focus** (DESIGN.md; Commons warns that commercial use of images of people may need consent). No archival photos unless labelled.
5. **Prefer** the Wikidata P18 image and Commons "Quality images" / "Featured pictures" / "Valued images".
6. **Store with every photo:** the file page URL, author (from `Artist`, HTML stripped), licence name + licence URL, original size, "cropped" flag, approved-by and approved-at.
7. **Check monthly** that each file still exists and its licence hasn't changed. If it fails, hide the photo and show the placeholder, never another place's photo.

### 4.2 Catalogue (destinations + attractions) and growing past 110 cities

| | Wikidata | Wikivoyage | OSM / Overpass | OpenTripMap |
|---|---|---|---|---|
| Licence | **CC0** (no attribution required; "please mention Wikidata") | **CC BY-SA 4.0** (credit + link; reused text stays BY-SA) | ODbL (share-alike for derivative databases; whether our extract counts as one is **not settled** by OSMF pages) | ODbL; legal terms only in Russian ("this document has no legal value") |
| Commercial | Yes | Yes | Yes, but the public Overpass server says "commercial use should use self-hosted or paid" | **Free tier: "Non-commercial use"** |
| Limits | Query service: 60 s per query, 60 s of query time per minute per client, 30 error queries/min; 429 + `Retry-After` | Same Wikimedia API limits as above | Public Overpass: < 10,000 queries/day and < 1 GB/day **for all your users together** | 5,000 req/day, 10 req/s (free) |
| Coverage, India + world | Every notable place: coordinates (P625), image (P18), heritage (P1435) | Traveller-curated "See" lists with coordinates, opening hours and dated prices. ~13,700 articles at usable/guide/star level | Huge, but uneven and noisy | Aggregates OSM + Wikidata |
| Reliability notes | **The query service moves to a new backend (QLever) from ~16 Nov 2026**; the old one "may degrade from February 2027". The `wikibase:label` service isn't supported in the new one | Stable, human-edited | Public server "overloaded" | Every page says "© 2019"; no changelog; `opentripmap.io/product` redirects to a third-party site |

**Tested:**

| Call | Runs (s) | Result |
|---|---|---|
| Wikidata SPARQL, "notable places located in Jaipur" | **30.0 timeout** / 2.46 / 0.75 | 15 rows, but noisy: Jaipur airport, the metro, the university and the railway station rank next to Jantar Mantar and Jal Mahal; one duplicate row |
| Same query for Lisbon (larger area) | **30.0 timeout ×3** | Failed every time |
| Wikidata `wbgetentities` for the 22 Lisbon highlights linked from Wikivoyage | 1.17 / 1.81 / 1.80 | **22 of 22 have coordinates and a photo; 15 have a heritage listing** |
| Wikivoyage `parse` Jaipur (guide status) | 1.28 / 1.17 / 1.33 | **35 "See" listings, all 35 with coordinates or a Wikidata ID**; 30 with a description; prices dated by `lastedit` (2017–2026) |
| Wikivoyage Lisbon districts (Baixa, Alfama, Belém; usable status) | 0.70–0.80 | 35 "See" listings, 24 with coordinates or a Wikidata ID, 12 with a description |
| Overpass: attractions within 3 km of Hawa Mahal | 26.8 / **30.0 timeout** / **30.0 timeout** | 28 elements, 19 named, only 4 with a Wikidata ID. Includes "dune", "rooftop view", "Rooftop view stairs" |

**Decision:** **USE Wikidata + Wikivoyage, through an offline import job** that the owner reviews. The app never calls them live.

- **Pipeline:**
  1. Wikivoyage city (or district) page → "See" listings.
  2. Each listing's Wikidata ID → `wbgetentities` (fast, reliable), which gives coordinates, image, heritage status and a CC0 description.
  3. Wikivoyage text and price are kept **with their `lastedit` date and a credit**.
- Use SPARQL only for occasional offline jobs, written without the `wikibase:label` service so they keep working on the new backend.
- **Fallback:** the owner adds or fixes rows by hand.
- **NOT USING:** Overpass/OSM (licence uncertainty for a stored extract, a public server that bars app backends, timeouts, noise) and OpenTripMap (non-commercial free tier, maintenance doubts).
- **Growing past 110 cities:** candidates are Wikivoyage articles at **usable / guide / star** status (12,115 / 1,471 / 80). Import in owner-chosen batches, Indian cities first. A city needs at least ~10 attractions with coordinates and 3 approved photos before it is published. The `destination_requests` table tells the owner which ones users want.

### 4.3 AI itinerary provider

| | Groq | Gemini API | OpenRouter (`:free` models) |
|---|---|---|---|
| Free limits (documented) | Per model, free plan: **gpt-oss-120b and gpt-oss-20b each 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD**; qwen3.8-27b the same but **preview** ("not for production") | Per-model numbers shown only inside AI Studio (**not reached**). Free models: 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite, 3.1 Flash-Lite. RPD resets at midnight Pacific; limits per project | 20 RPM; **50 requests/day** (1,000/day after buying $10 of credits once) |
| At the limit | HTTP 429 + `retry-after`; `x-ratelimit-*` headers | 429; "actual capacity may vary" | 429 with `X-RateLimit-*` |
| Strict JSON schema | **Yes** for gpt-oss-120b/20b (`strict: true`, constrained decoding). No streaming with it | Yes (JSON Schema subset; `minLength`/`maxLength` not enforced) | Per endpoint; 5 of 12 free models support `structured_outputs` (tested) |
| Trains on prompts? | **No** (Services Agreement 4.2). Logs kept up to 30 days; zero data retention available | **Free tier: yes, and human reviewers may read prompts.** Paid tier: no | Depends on the provider; "exceptions" exist |
| Regional rules | None found (data stored in the US) | **"You may use only Paid Services when making API Clients available to users in the EEA, Switzerland or the UK"**. Our Lisbon users are in the EEA | Some providers block some countries |
| Model churn | **Llama 3.3 70B and 3.1 8B were shut down on 16 Aug 2026** (notice 17 Jun). 2026 notices gave 17–60 days | 2.5 Flash/Pro deprecated with 29 days' notice (2 Nov → 1 Dec 2026) | "Does not guarantee availability of any Model" |
| Status | groqstatus.com: API 100% (Aug–Nov 2026) | Status page JavaScript-only (not read) | Status page JavaScript-only (not read) |
| Other terms | Agreement says services are "not for consumer use"; it also covers "End Users of Customer Applications", so this probably means *we*, not our users, are the customer. Unclear; worth one question to Groq | "for professional or business purposes, not for consumer use" | Free models are "usually not suitable for production use" (their FAQ) |

**Tested:** OpenRouter's keyless model list (0.30 / 0.23 / 0.22 s): 461 models, 12 free. The free ones are small or new models such as `google/gemma-4-31b-it:free` and `nvidia/nemotron-3.5-lightning:free`. **Not tested:** JSON reliability and latency for every provider (Part 2).

**Capacity (estimate):**
- Assumption: a 5-day plan costs ~6,000 tokens (~2,000 in, including the catalogue's attraction list; ~4,000 out, including gpt-oss reasoning). **Part 2 must measure this.**
- Groq 200,000 TPD ÷ 6,000 ≈ **33 plans/day per model**, so ~66/day on 120b + 20b together.
- **8,000 TPM ≈ one plan per minute per model.** A second user in the same minute waits or goes to the fallback.
- With packing lists and suggestions (cached), assume ~12,000 tokens per active planner per day. That gives **about 30 active planners per day** in total.
- People who only browse use no AI at all.

**Decision:** **USE Groq `openai/gpt-oss-120b`** with a strict JSON schema, and Pydantic validation after it anyway. **Fallbacks:**
1. Groq `openai/gpt-oss-20b` (same API, separate quota).
2. **Gemini, paid tier** (no training, allowed for EEA/UK/Swiss users). Gemini's free tier is for development only, with test data, never real users.
3. Then S18's honest error.

**NOT USING** OpenRouter's free models in production.

**Owner decision needed before a public launch:** a Gemini or Groq billing account. It's free to set up, pay per use, and spend caps exist (Gemini added project spend caps on 12 Mar 2026). Prices were **not checked** here (Groq's pricing page didn't load); check them in Part 2. Until then, the free tier supports development and a small closed beta.

### 4.4 Weather

| | MET Norway (`api.met.no`) | Open-Meteo |
|---|---|---|
| Commercial use | Allowed. NLOD 2.0 + CC BY 4.0; no commercial restriction found | **Free tier is non-commercial only**: "Websites or apps that have subscriptions or display advertisements" count as commercial. Affiliate links aren't named ("promotional activities" is the closest match) |
| Limits | **20 requests/second total for the whole app**; 429 above that. Repeat an identical request no more often than the `Expires` header allows (and not more than every 3 h outside the Nordic region). Coordinates **max 4 decimals** | < 10,000/day, 5,000/hour, 600/min, 300,000/month. Paid "Standard" plan: 1M calls/month (price not shown) |
| Rules | **User-Agent with contact required** (403 without one; "okhttp" and "Dalvik" are banned). Mobile apps should go through a backend proxy (we do) | "Weather data by Open-Meteo.com" link next to the data |
| Data | Forecast only, 9 days, hourly; no observed "current" weather. The first hour of the forecast stands in for "now" | Current conditions + 16-day forecast, daily min/max, weather codes, local time zone |
| Reliability | status.met.no shows frequent incidents on *other* MET services (thredds); none on the forecast API in 2 weeks. No SLA | StatusCake page: no announcements; "no uptime guarantee" on the free tier |

**Tested:**

| Call | Runs (s) | Sample |
|---|---|---|
| MET Jaipur `locationforecast/2.0/compact` | 3.74 / 0.87 / 0.86 | Updated 09:20 UTC; 09:00 UTC: 31.1 °C, 26.7% humidity, clear sky; 90 time steps to 17 Nov |
| MET Lisbon | 0.81 / 0.83 / 0.84 | 19.8 °C, 84% cloud, "partly cloudy day" |
| Open-Meteo Jaipur (current + 7 days) | 0.75 / 0.60 / 0.61 | 15:15 IST: 31.2 °C, clear; next 4 days max 31.2 / 30.1 / 29.2 / 29.1 °C, rain 0% |
| Open-Meteo Lisbon | 0.61 / 0.61 / 0.59 | 18.5 °C, overcast; rain chance 90 / 93 / 81 / 85% |

The two sources agree within ~1 °C.

**Decision:** **USE MET Norway**, because it stays legal when the app earns money. The backend turns the hourly series into "now" plus daily min/max. **Fallback:** Open-Meteo, **only while VoyageHub has no ads or subscriptions**; remove it, or buy the paid plan, before monetising. Then "Weather not available" (S11 already plans this).

### 4.5 Currency rates

| | Frankfurter | ExchangeRate-API (open endpoint) | ECB directly | fawazahmed0 |
|---|---|---|---|---|
| Coverage | **v2: 161 currencies** blended from 108 central banks (v1 = ECB's 30) | 166 | 29 + EUR (no ARS, EGP, KES, MAD, PEN, VND) | 340 codes (incl. crypto) |
| Limits | "No quotas"; abuse rate-limited (number not given) | Not given; 429 for 20 minutes when exceeded | — | No limits (CDN) |
| Terms | Commercial use OK for blended rates; providers' own terms apply to direct provider queries; caching "encouraged"; MIT code | **Credit link required** on pages using the rates; may cache; **no redistribution**; "not recommended for actual transactions"; free plan can end without notice | Free reuse; must cite the ECB | **Could not reach** the terms page |
| Updates | Daily; can be late or revised | Daily | ~16:00 CET on working days | Daily |

**Tested** (base INR):

| Call | Runs (s) | INR → EUR | Date given |
|---|---|---|---|
| Frankfurter v2 blended (12 quotes incl. ARS, EGP, KES, MAD, PEN, VND, AED, LKR, NPR) | 0.70 / 0.14 / 0.09 | 0.0094792 | 2026-11-08 (a Sunday) |
| Frankfurter v2, ECB provider (EUR → INR) | 0.52 / 0.07 / 0.08 | 1/104.8645 = 0.0095361 | 2026-11-06 (Friday) |
| Frankfurter v1 | 0.48 / 0.07 / 0.08 | 0.0095365 | 2026-11-06 |
| ExchangeRate-API open | 0.30 / 0.07 / 0.08 | 0.009521 | 2026-11-08 00:02 UTC |
| fawazahmed0 (jsDelivr) | 0.27 / 0.11 / 0.12 | 0.0095428 | 2026-11-07 |

All sources agree within ~0.7%.

**Decision:** **USE Frankfurter v2**: store one row per currency per day (date, base, quote, rate, **provider**). The rate date is shown wherever conversions appear (PRODUCT.md rule). **Fallbacks:** ExchangeRate-API open (show its credit link), then the last stored rate *with its older date*, then "Conversion not available". **NOT USING** fawazahmed0 (unknown sources and terms).

**For Part 3:** the blended v2 rate carries the request date even on a weekend. Store the provider and date exactly as returned, and don't treat them as an ECB fixing.

### 4.6 Wikipedia summaries (Overview tab)

| Call | Runs (s) | Sample |
|---|---|---|
| REST `page/summary/Jaipur` | 0.91 / 0.14 / 0.16 | "Jaipur is the capital and largest city of the north-western Indian state of Rajasthan… known as the Pink City…"; Wikidata Q66485; lead image Hawa Mahal 3345×2509; edited 2026-11-02 |
| REST `page/summary/Lisbon` | 0.44 / 0.14 / 0.16 | "Lisbon is the capital and most populous city of Portugal… fronting the northern shore of the River Tagus."; Q597; lead image 2048×1313 |
| Action API `extracts` (Jaipur intro) | 0.43 / 0.56 / 0.45 | 1,447-character intro + Wikidata ID |

- **Terms:** CC BY-SA 4.0. Credit by linking to the article, plus a licence notice with a link.
- **Rate limits:** 200 req/min with a proper User-Agent (new in 2026).
- **Deprecation risk:** no announced deprecation of `page/summary` in the API changelog (Oct 2025 – Oct 2026). However, the RESTBase technology behind it "is being deprecated". Hence the Action API fallback.
- **Decision:** **USE REST `page/summary`** at import time, storing the extract, its `timestamp` and the article URL. Refresh monthly. **Fallback:** Action API `extracts`, then the stored copy. The app never calls Wikipedia directly.

### 4.7 Later features (lighter check)

**Flight prices**
- **Travelpayouts Data API** (documented, partly):
  - Prices come "from the cache" of real Aviasales searches; `prices_for_dates` covers the last 48 hours; don't show expired prices (`expires_at`).
  - The token goes in the `X-Access-Token` header (backend only).
  - You must be registered in their affiliate network; sign-up is free.
  - Default currency RUB, with a `currency` parameter. **INR and Indian-route coverage were not confirmed.** The support pages returned 403, and the "Requirements for Data API access" and "API for mobile apps" articles exist but could not be read.
  - Search API (not the Data API): 200 queries/hour per IP, user-initiated only, and a ≥ 9% buy-link conversion rule (secondary summary).
- **Amadeus Self-Service:** **shut down 17 July 2026** (announced Feb 2026). Sources: secondary news ([PhocusWire](https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers), [AirLabs](https://airlabs.co/amadeus-self-service-api-shutdown), [Ignav](https://ignav.com/docs/amadeus-self-service-shutdown)); Amadeus's own pages didn't render. **NOT USING.**
- **Kiwi Tequila:** could not confirm it's open to new partners.
- **Decision:** **Travelpayouts provisional.** Sign up at the flight stage and confirm INR, India routes and mobile-app rules. Until then, the S19 card stays hidden (the screen plan's rule), and a plain "Check flights" link-out shows no price.

**Maps**
- **OpenFreeMap**:
  - "No limits on the number of map views or requests", no key, commercial use "Yes".
  - Attribution added automatically by MapLibre.
  - Offline downloads capped at 3,000 tiles / 50 MB, with a unique User-Agent.
  - Donation-funded, "may discontinue at any time", no SLA.
  - **Tested:** style 0.10 / 0.06 / 0.06 s; tile metadata 0.05–0.32 s (planet build 2026-11-01, max zoom 14); a z14 tile over Jaipur 0.29 / 0.53 / 0.05 s.
- **Google Maps Platform:** the "Maps SDK" free cap is listed as "Unlimited". It still needs a billing account and an API key shipped in the app (restricted by package and signing key). This goes against the screen plan's "no key in the app" target.
- **MapTiler free plan:** "personal, or non-commercial use".
- **Stadia free plan:** "Commercial use not allowed".
- **OSM's tile server:** no offline use; access "may be withdrawn at any point".
- **Protomaps:** BSD/ODbL; a single static file that can be self-hosted.
- **Decision:** **MapLibre + OpenFreeMap.** Fallback: a self-hosted Protomaps file. Final choice at the map stage. The MapLibre React Native package is a new dependency, which needs owner approval then; nothing is installed now.

**Trains and buses (India)**
- No official public API was found. ConfirmTkt calls itself an "IRCTC Authorised Partner"; IRCTC pages are JavaScript-only (unreadable); redBus timed out in the docs check.
- **Decision:** link out only, no prices, no scraping.
- Link checks:
  - `https://www.redbus.in/bus-tickets/delhi-to-jaipur` → HTTP 200 (0.68 s).
  - `https://www.ixigo.com/by-train-rail/delhi-to-jaipur-by-train` → HTTP 200 (0.36 s).
  - IRCTC `nget/train-search` → timeout.
- These URL patterns are **observed, not documented**. Use them only after a manual phone test, and fall back to the site's home page.

**Booking link-out**
- **Booking.com:** affiliate via CJ; eligibility not shown.
- **Skyscanner:** affiliates need **> 5,000 monthly website visitors** and apps aren't listed; widgets work without joining but earn nothing.
- **Travelpayouts:** "anyone with a public channel" can join, and it carries many travel brands. It's likely the easiest single affiliate route later.
- **Server-side link checks don't work:** Booking.com returned a 202 bot challenge, Skyscanner a captcha, Google Flights an "unsupported" page, and MakeMyTrip timed out. Hostelworld's guessed search URL returned 404.
- **Rule for Part 2:** keep a small fixed table of link patterns (site → URL template with city/date placeholders). Test each by hand on a phone, and **never open AI-generated URLs** (an old-app bug).

## 5. Quality check: Jaipur and Lisbon (recommended sources only)

**Photos** (Commons, viewed by eye at 500 px; all bright, sharp, correct place, no adverts or faces as the focus)

| City | Subject | Original size | Licence | Author | Note |
|---|---|---|---|---|---|
| Jaipur | Amber Fort across Maota Lake ([file](https://commons.wikimedia.org/wiki/File:Jaipur_03-2016_02_Amber_Fort.jpg)) | 5304×3315 | FAL | A.Savin | Hero-ready |
| Jaipur | Jal Mahal at dusk ([file](https://commons.wikimedia.org/wiki/File:Jaipur_03-2016_39_Jal_Mahal_-_Water_Palace.jpg)) | 3959×2639 | FAL | A.Savin | Hero-ready, mirror reflection |
| Jaipur | Hawa Mahal façade ([file](https://commons.wikimedia.org/wiki/File:20191218,_Hawa_Mahal_%28The_Palace_of_Winds%29_in_Jaipur,_1128_9119.jpg)) | 3888×3784 | CC BY-SA 4.0 | Jakub Hałun | Near-square: card or crop |
| Lisbon | Rua Augusta Arch, Praça do Comércio ([file](https://commons.wikimedia.org/wiki/File:Lisbon_Pra%C3%A7a_do_Com%C3%A9rcio_BW_2018-10-03_13-33-44.jpg)) | 5632×3984 | CC BY-SA 4.0 | Berthold Werner | Deep blue sky; slight scaffolding at the edge (crop) |
| Lisbon | City view from São Pedro de Alcântara ([file](https://commons.wikimedia.org/wiki/File:View_of_Lisbon_from_S%C3%A3o_Pedro_de_Alc%C3%A2ntara,_20250604_1609_9354.jpg)) | 5391×3599 | CC BY 4.0 | Jakub Hałun | Good gallery photo |
| Lisbon | Red roofs and the Tagus from the castle ([file](https://commons.wikimedia.org/wiki/File:View_from_Castelo_de_S._Jorge_-_Lisbon_-_Portugal.jpg)) | 6112×4075 | CC BY-SA 4.0 | NorbertNagel | **Best hero**: the classic Lisbon view |

**Overview text** (Wikipedia, CC BY-SA 4.0): see section 4.6. Both read well as a short first paragraph.

**Weather now** (MET Norway, 2026-11-08 09:00 UTC): Jaipur 31.1 °C, clear sky · Lisbon 19.8 °C, partly cloudy (rain likely over the next days per Open-Meteo).

**Currency** (Frankfurter v2, 2026-11-08): ₹1,000 = €9.48 · €100 ≈ ₹10,549 (from 0.0094792).

**Attractions: Jaipur** (Wikivoyage "See", all with coordinates; 10 of 22 rows that have a Wikidata ID and a description)

| Name | Lat, long | Wikidata | Entry price (Wikivoyage, as written) | Description (start) |
|---|---|---|---|---|
| Amber Fort | 26.985486, 75.851345 | Q456817 | ₹100/20 Indian adult/student; ₹500/100 foreign | "This massive fort-palace complex built in hybrid Hindu-Muslim style…" |
| Jaigarh Fort | 26.986654, 75.845654 | Q2722759 | ₹35/100 Indian/foreigner | "Never conquered in battle… world's largest cannon…" |
| Nahargarh Fort | 26.939946, 75.816768 | Q2723401 | ₹50/200 | "…excellent views over Man Sagar lake…" |
| Hawa Mahal | 26.924000, 75.826720 | Q836531 | ₹10 Indians, ₹200 foreigners | "Built in 1799 by Maharaja Sawai Singh as part of City Palace…" |
| Jal Mahal | 26.953333, 75.846111 | Q2757538 | Free to view (private property, as of 2015) | "…water palace… in the middle of the Man Sagar Lake…" |
| Jantar Mantar | 26.924722, 75.825000 | Q508634 | ₹40 Indians, ₹200 foreigners | UNESCO World Heritage site |
| Albert Hall Museum | 26.911800, 75.819500 | Q4710411 | ₹40/300 Indian/foreigner | "A fine example of Indo-Saracenic architecture… opened… in 1887" |
| Galtaji | 26.916920, 75.858120 | Q3635211 | ₹100 foreigners | "An ancient Hindu pilgrimage site…" |
| Birla Mandir | 26.892161, 75.815530 | Q4916529 | Free | "…white marble with beautiful carvings…" |
| Sisodia Rani Palace and Garden | 26.899269, 75.858629 | Q7530898 | ₹50/200 | "…tiered multi-level gardens…" |

**Attractions: Lisbon** (Wikidata highlights linked from the Wikivoyage Lisbon guide; 22 of 22 with coordinates and a photo)

| Name | Lat, long | Wikidata | Heritage listed | Wikidata description |
|---|---|---|---|---|
| Belém Tower | 38.69139, -9.21583 | Q215003 | Yes | fortified tower … Santa Maria de Belém |
| Jerónimos Monastery | 38.69785, -9.20560 | Q272781 | Yes | building in Santa Maria de Belém |
| Castle of Saint George | 38.71389, -9.13333 | Q636780 | Yes | Moorish castle in Lisbon |
| Praça do Comércio | 38.70750, -9.13639 | Q999002 | Yes | square in Lisbon |
| Lisbon Cathedral | 38.70985, -9.13298 | Q432290 | Yes | Roman Catholic cathedral |
| Santa Justa Lift | 38.71194, -9.13917 | Q168001 | Yes | cultural heritage monument |
| Padrão dos Descobrimentos | 38.69368, -9.20569 | Q1133712 | Yes | memorial in Lisbon |
| Lisbon Oceanarium | 38.76353, -9.09375 | Q652806 | Yes | oceanarium |
| Calouste Gulbenkian Museum | 38.73667, -9.15417 | Q211262 | No | art museum |
| National Coach Museum | 38.69669, -9.19817 | Q1659559 | Yes | museum (Wikivoyage: €8) |

**Verdict:**
- **Photos: wow, a clear step up** from the old app.
- **Attractions: solid and honest.** Jaipur is excellent: 35 sights, all mappable, with dated prices. Lisbon highlights are excellent too. Lisbon's district lists are thinner (11 of 35 lack both coordinates and a Wikidata ID; 23 of 35 have no description), so the owner will need to fill some gaps.
- **Weak spots:**
  - Wikidata descriptions are dry ("square in Lisbon"). Use the Wikivoyage or Wikipedia text with credit, or owner-reviewed AI drafts labelled as such.
  - Wikivoyage prices can be old (`lastedit` back to 2017). Show them **only with their date** ("Entry ₹200 · Wikivoyage, Mar 2026"), or hide anything older than ~2 years (owner decision).

## 6. Attribution and caching rules (also feeds S37 Privacy & legal)

| Source | Show where | Credit text | Licence | How long we may keep it |
|---|---|---|---|---|
| Commons photo | On each photo (S12 credit line; info button elsewhere) | "Photo: {Author} · {Licence} · Wikimedia Commons" (links to the file page + licence), "cropped" when cropped | CC0 / PD / CC BY / BY-SA / FAL | Indefinitely, while the licence holds (check monthly) |
| Wikipedia summary | Under the Overview text | "From Wikipedia · CC BY-SA 4.0" (links to the article + licence) | CC BY-SA 4.0 | Indefinitely; refresh monthly |
| Wikivoyage text / prices | Under the attraction text | "From Wikivoyage · CC BY-SA 4.0" (links to the article); price shows its `lastedit` date | CC BY-SA 4.0 | Indefinitely; refresh monthly |
| Wikidata | S37 | "Place data from Wikidata (CC0)" | CC0 | Indefinitely |
| MET Norway | Next to weather | "Weather: MET Norway" | CC BY 4.0 / NLOD | Until the `Expires` header (≥ 3 h outside the Nordic region) |
| Open-Meteo (fallback only) | Next to weather | "Weather data by Open-Meteo.com" (link) | CC BY 4.0 | No rule found; cache 1 h |
| Frankfurter | Next to converted amounts + S37 | "Rates: Frankfurter (central-bank data), {date}" | Providers' terms; ECB: cite the ECB | Indefinitely (history kept) |
| ExchangeRate-API (fallback) | On any page using its rates | "Rates by Exchange Rate API" (link, **required**) | Their terms; no redistribution | Indefinitely, for our own use |
| OpenFreeMap / OSM | Map corner (automatic in MapLibre) | "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap" | ODbL (data) | Device tile cache; offline packs ≤ 3,000 tiles / 50 MB |
| Groq / Gemini output | Every AI item | "AI suggestion" tag (product rule) | — | Saved with the trip (model + prompt version stored) |

## 7. Reliability risks (ranked)

1. **AI model churn and quota.** Groq retired its Llama models with 60 days' notice; Gemini retired 2.5 with 29 days'. The free tier allows about 1 plan per minute. → Model IDs live in configuration, not code. Watch the deprecation pages weekly. Validate every response against the schema. Keep a paid fallback ready.
2. **Wikidata query service backend change** (Nov 2026 to Feb 2027). → Use `wbgetentities` for lookups. Keep SPARQL offline and portable.
3. **Wikimedia's 2026 API rate limits are "experimental".** → Import slowly (≤ 3 concurrent requests, honour `Retry-After`). Serve photos from our own copies.
4. **OpenFreeMap is one person, donation-funded, with no SLA.** → Protomaps self-host fallback (later).
5. **Open-Meteo's terms block monetisation.** → It's fallback only, with a reminder in Part 2's config.
6. **ExchangeRate-API's free plan "can be discontinued without notice".** → It's the second source only; stored history covers gaps.
7. **Travelpayouts details unverified** (403 pages). → The card stays hidden until verified.

## 8. What Part 2 (backend) must handle

**Caching times**

| Data | Where | Refresh |
|---|---|---|
| Catalogue (Wikidata/Wikivoyage), Wikipedia summary, photo metadata | Our database (import job) | Monthly job + owner review; photo file/licence check monthly |
| Photo files | Our storage, at 500 / 960 / 1280 px | On approval; storage choice and its free egress decided in Part 2 |
| Weather | Backend cache per destination (coordinates rounded to ≤ 4 decimals) | Honour MET `Expires`; no repeats within 3 h outside the Nordic region. Open-Meteo fallback: 1 h |
| FX rates | Table (date, base, quote, rate, provider) | Once a day (after ~16:30 CET); never overwrite history |
| AI plans / suggestions / packing | Database; the cache key holds **every input** (destination, days or dates, travellers, budget minor units + currency, sorted interests, category, prompt version, model ID) | Only schema-valid output is cached |
| Flight prices (later) | Cache per origin, destination and month | 24 h, and never past the source's `expires_at` |

**Rate limiting and protection**
- Per user: a daily plan limit (start at ~5/day; S18 shows "today's plan limit"), **one generation in flight per user**, and a general per-user request limit.
- Per provider, a budget guard: count tokens per day and minute against Groq's 200,000 TPD / 8,000 TPM. Near the limit, route to the fallback or queue, never a retry storm. Honour `retry-after`.
- Wikimedia: ≤ 3 concurrent requests, ≤ 200 req/min, back off on 429. Use only the standard thumbnail widths.
- MET Norway: total < 20 req/s (automatic with caching).

**Fallback order** (each step logged server-side; clients never see raw errors)
- AI: Groq gpt-oss-120b → Groq gpt-oss-20b → Gemini paid → "We couldn't build this plan". Users in the EEA, UK or Switzerland **never** go to Gemini's free tier.
- Weather: MET Norway → Open-Meteo (non-commercial period only) → "Weather not available".
- FX: Frankfurter v2 → ExchangeRate-API open → last stored rate with its date → "Conversion not available".
- Wikipedia: stored copy (live REST, then Action API, only in the refresh job).
- Photos: our copy → Commons hotlink at a standard width → placeholder.
- **Circuit breaker:** after ~5 failures or timeouts in a row, skip that source for a few minutes, then try again.

**Timeouts:** AI ≈ 45 s (S18's limit is 60 s); weather, FX and Wikipedia ≈ 5–8 s. No blocking sleeps (backend rules).

**User-Agent (required by Wikimedia and MET):** `VoyageHub/<version> (<website URL>; <contact email>)` for the backend. Never okhttp or Dalvik defaults; the app never calls these services directly.

**Keys and sign-ups for the owner (action list)**

| # | What | When | Why |
|---|---|---|---|
| 1 | **Groq** account + API key (free) | Before Part 2's AI benchmark | Primary AI; also confirms the free-plan limits on the console's Limits page |
| 2 | **Google AI Studio** Gemini key (free, dev and test data only) | Part 2 | Fallback testing |
| 3 | **Decision: a billing account** for a paid AI fallback (Gemini paid tier, or Groq's Developer plan), with spend caps | Before public launch | The free tiers can't legally or practically serve real users at scale (section 4.3) |
| 4 | A **project contact email** (e.g. a VoyageHub mailbox) | Part 2 | Goes in the User-Agent required by Wikimedia and MET Norway (your personal email shouldn't be used) |
| 5 | **Travelpayouts** affiliate account + Data API token | Flight stage | Confirm INR, India routes and mobile-app eligibility |
| 6 | Unsplash developer app (+ production application) | Only if Commons leaves gaps | Photo fallback |
| — | **No key needed:** Wikimedia Commons, Wikipedia, Wikidata, Wikivoyage, MET Norway, Open-Meteo, Frankfurter, ExchangeRate-API open, OpenFreeMap | — | — |

**Open questions for the owner**
1. Approve "Gemini **paid** tier, not free, as the AI fallback for real users"? This changes the approved stack's wording in CLAUDE.md.
2. Show Wikivoyage entry prices with their date, or hide prices older than ~2 years?
3. Lisbon is not in the old 110. Which cities make up the launch catalogue (keep the 110 names, swap some, add Lisbon)?

## 9. Sources (all read 2026-11-08 unless noted)

**Photos:**
- Unsplash: [documentation](https://unsplash.com/documentation), [API terms](https://unsplash.com/api-terms), [API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines), [attribution](https://help.unsplash.com/en/articles/2511315-guideline-attribution), [hotlinking](https://help.unsplash.com/en/articles/2511271-guideline-hotlinking-images), [download tracking](https://help.unsplash.com/en/articles/2511258-guideline-triggering-a-download), [changelog](https://unsplash.com/documentation/changelog), [status](https://status.unsplash.com/).
- Pexels: [API docs](https://www.pexels.com/api/documentation/), [API page](https://www.pexels.com/api/) (key issuance paused), [terms](https://www.pexels.com/terms-of-service/) (updated 20 Oct 2026), [licence](https://www.pexels.com/license/).
- Wikimedia: [User-Agent policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy), [API rate limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits) (edited 15 Oct 2026), [API etiquette](https://www.mediawiki.org/wiki/API:Etiquette), [API usage guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines), [reuse: technical](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/technical), [reuse: licences](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/licenses), [thumbnail sizes](https://www.mediawiki.org/wiki/Common_thumbnail_sizes), [status](https://www.wikimediastatus.net/).

**Catalogue:**
- Wikidata: [licensing](https://www.wikidata.org/wiki/Wikidata:Licensing), [data access](https://www.wikidata.org/wiki/Wikidata:Data_access), [WDQS user manual](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual), [graph split](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/WDQS_graph_split), [backend update](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/WDQS_backend_update), [migration guide](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/WDQS_backend_update/Migrate).
- Wikivoyage: [copyleft](https://en.wikivoyage.org/wiki/Wikivoyage:Copyleft), [listings](https://en.wikivoyage.org/wiki/Wikivoyage:Listings), [article status](https://en.wikivoyage.org/wiki/Wikivoyage:Article_status).
- OpenStreetMap and Overpass: [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API), [Overpass commons](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html), [OSMF licence FAQ](https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ), [attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines), [produced work guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline), [OSM copyright](https://www.openstreetmap.org/copyright).
- OpenTripMap: [product](https://dev.opentripmap.org/product), [price](https://dev.opentripmap.org/price), [terms](https://dev.opentripmap.org/legal/short-offer).

**AI:**
- Groq: [rate limits](https://console.groq.com/docs/rate-limits), [models](https://console.groq.com/docs/models), [structured outputs](https://console.groq.com/docs/structured-outputs), [deprecations](https://console.groq.com/docs/deprecations), [your data](https://console.groq.com/docs/your-data), [services agreement](https://console.groq.com/docs/legal/services-agreement), [status](https://groqstatus.com/).
- Gemini: [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [pricing](https://ai.google.dev/gemini-api/docs/pricing), [terms](https://ai.google.dev/gemini-api/terms) (effective 23 Mar 2026), [structured output](https://ai.google.dev/gemini-api/docs/structured-output), [regions](https://ai.google.dev/gemini-api/docs/available-regions), [changelog](https://ai.google.dev/gemini-api/docs/changelog). All redirect to aistudio.google.com/docs/….
- OpenRouter: [limits](https://openrouter.ai/docs/api-reference/limits), [privacy and logging](https://openrouter.ai/docs/features/privacy-and-logging), [terms](https://openrouter.ai/terms) (31 Aug 2026), [structured outputs](https://openrouter.ai/docs/features/structured-outputs), [FAQ](https://openrouter.ai/docs/faq), [model list](https://openrouter.ai/api/v1/models) (tested).

**Weather:**
- Open-Meteo: [terms](https://open-meteo.com/en/terms), [pricing](https://open-meteo.com/en/pricing), [licence](https://open-meteo.com/en/licence).
- MET Norway: [terms of service](https://api.met.no/doc/TermsOfService) (revised 5 Nov 2026), [licence](https://api.met.no/doc/License), [locationforecast docs](https://api.met.no/weatherapi/locationforecast/2.0/documentation), [status](https://status.met.no/).

**Currency:**
- Frankfurter: [home](https://frankfurter.dev), [docs](https://frankfurter.dev/docs), [v2 currencies](https://api.frankfurter.dev/v2/currencies).
- ExchangeRate-API: [free docs](https://www.exchangerate-api.com/docs/free), [terms](https://www.exchangerate-api.com/terms).
- ECB: [reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), [reuse terms](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html).
- fawazahmed0: [GitHub](https://github.com/fawazahmed0/exchange-api) (could not reach).

**Wikipedia:** [reusing content](https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content), [REST API](https://www.mediawiki.org/wiki/Wikimedia_REST_API), [API changelog](https://www.mediawiki.org/wiki/Wikimedia_APIs/Changelog).

**Later features:**
- Flights: [Travelpayouts API docs](https://travelpayouts.github.io/slate/), [Travelpayouts partner FAQ](https://www.travelpayouts.com/en/terms); Travelpayouts [Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163), [data API requirements](https://support.travelpayouts.com/hc/en-us/articles/203956083-Requirements-for-Aviasales-data-API-access) and [mobile API](https://support.travelpayouts.com/hc/en-us/articles/203956153-API-for-mobile-apps) articles (all three: could not reach, 403); Amadeus shutdown ([PhocusWire](https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers), [AirLabs](https://airlabs.co/amadeus-self-service-api-shutdown), [Ignav](https://ignav.com/docs/amadeus-self-service-shutdown)).
- Maps: [OpenFreeMap](https://openfreemap.org/), [OpenFreeMap terms](https://openfreemap.org/tos/) (14 Oct 2026), [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/), [MapTiler pricing](https://www.maptiler.com/cloud/pricing/), [Stadia pricing](https://stadiamaps.com/pricing/), [Protomaps](https://protomaps.com/), [Google Maps pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [Google Maps India pricing](https://mapsplatform.google.com/pricing/).
- Booking and transport: [Booking.com affiliate programme](https://www.booking.com/affiliate-program/v2/index.html), [Skyscanner affiliates](https://www.partners.skyscanner.net/product/affiliates), [ConfirmTkt](https://www.confirmtkt.com/), [ixigo](https://www.ixigo.com/).

**Not verified anywhere in this document:** AI JSON reliability and latency; any key-only API; Groq and Gemini paid prices; Travelpayouts INR and mobile rules; free egress for photo storage; GitHub project activity for Frankfurter, Open-Meteo and OpenFreeMap.
