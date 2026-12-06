# VoyageHub v2 — data sources (research Part 1 of 3, plus Parts 1b and 1c)

- **Date checked:** 2026-11-08 (every limit, term and test below is from this date unless a different date is given).
- **Revision note, 2026-11-10 (owner decisions after Part 2):** this file is research and is not rewritten. Where it says photo files are **our copies** or catalogue rows are **owner-approved**, the current design is different: photos are **hotlinked from Commons** in v1 (author and licence shown with each), and photos and blocks are approved by **calibrated automatic rules** with spot-check reports, not one by one. The catalogue is published as static files. See [catalogue-pipeline.md](../architecture/catalogue-pipeline.md). Checked on 2026-11-10: Wikimedia API limits (200 requests a minute for a compliant bot, concurrency 3, "new in 2026 and subject to change"); Commons says hotlinking is allowed but not generally recommended.
- **Status:** research for the owner's decision. Part 2 (backend architecture) and Part 3 (database schema) build on it. **Part 1b** (section 9) goes deeper on every way to get *real* data: affiliate APIs, Indian trains and buses, budgets, place details, extras and more AI capacity. Section 10 is the **real data matrix**. **Part 1c** (section 11, checked 2026-11-09) designs the **day-block planner**, checks **live prices without a contract** (widgets, search boxes, deep links) and compares **country scopes** with real counts from 8 sample cities. **Section 11.4** records the owner's decisions after Part 1c and the **Part 2 handoff**. Sources are in section 12.
- **Owner answers used:** the app **may earn money later** (affiliate links or ads), so every primary source must allow commercial use. AI providers are judged **from docs only**. Their JSON reliability and speed are tested in Part 2 with real keys.
- **Owner answers, 2026-11-08 (after Part 1):**
  1. Don't approve Gemini's paid tier yet. Decide the public-launch AI fallback after this research (section 9.8 has the recommendation).
  2. Show Wikivoyage prices **only if they are 2 years old or less, always with the year**.
  3. The launch city list comes after this research (section 8 proposes how to choose it).
- **Owner answers, 2026-11-09 (after Part 1b):**
  1. **Yes** to a typical daily cost shown as a **labelled estimate**, with its sources and year.
  2. **Yes** to Viator ratings on tour cards, **credited to Viator, if Viator's display rules allow** (marked "verify at sign-up").
  3. **Yes** to plans built **mainly from pre-made, checked day blocks** (designed in section 11.1).
- **Owner decisions, 2026-11-09 (after Part 1c)** (details and the Part 2 handoff in section 11.4):
  1. **Scope: India first, global later.** The app and the database stay global. The first release covers the **Indian cities that pass the readiness report**. More cities are added later through the import pipeline. This replaces the scope B recommendation in section 11.3.
  2. **No embedded widgets in the app.** "Check on …" buttons open a Custom Tab.
  3. **Added for Part 2:** official monument entry fees from the Archaeological Survey of India (ASI), a list of per-country equivalents for later, and a v1.1 "Report a price" idea.
  4. **PRODUCT.md is not edited yet.** Section 11.4 proposes wording for the owner's approval.
- **How facts are labelled:** **Documented** = read on the provider's own page (link given). **Tested** = a real call made from this machine today, 3 runs each, one after another. **Estimate** = my calculation, with the assumptions written down. **Could not reach** = the page failed or showed nothing; nothing was filled in from memory.

## 1. Decisions at a glance

| # | Need | USE | Fallback | NOT USING | Key? | Free limit (documented) | Users per day the free tier supports (estimate) |
|---|---|---|---|---|---|---|---|
| 1 | Photos | **Wikimedia Commons** (copies stored by us, owner-approved) | Commons hotlink at a standard width, then the photo placeholder. Unsplash API only for a place with no usable Commons photo | Pexels (new API keys paused; the old dataset's Pexels photos were wrong) | No | API: 200 req/min with a proper User-Agent; image files: no documented cap | **No user limit.** Photos are fetched once per destination at import time, not per user |
| 2 | Catalogue (destinations + attractions) | **Wikidata** (CC0) as the backbone + **Wikivoyage** "See" listings (CC BY-SA) for the curated attraction list | The owner adds or fixes rows by hand in the Supabase dashboard | OpenStreetMap/Overpass (share-alike risk, public server bans app backends, timed out 2 of 3 runs); OpenTripMap (free tier non-commercial, looks unmaintained) | No | Offline import only; the app never calls these live | **No user limit** (data lives in our database) |
| 3 | AI itinerary | **Groq `openai/gpt-oss-120b`** with strict JSON schema | Groq `openai/gpt-oss-20b` (separate quota) → **Cloudflare Workers AI** (free 10,000 Neurons/day, no training, requests fail at the limit instead of billing) → honest "We couldn't build this plan". Paid fallback for public launch: decided in Part 2 (section 9.8) | OpenRouter free models in production (50 requests/day, some providers may train on prompts); **Gemini free tier for real users** (trains on prompts; not allowed for EEA/UK/Swiss users); GitHub Models (retired 30 Jul 2026); SambaNova free (20 requests/day); Cerebras (no permanent free tier) | Yes (backend only) | Groq free: 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD per model | **~30 active planners per day, about 1 plan per minute at most.** This is the real bottleneck. Pre-built day plans (section 9.8) remove most per-user AI calls |
| 4 | Weather | **MET Norway** (`api.met.no`, commercial use allowed) | Open-Meteo, **only while the app has no ads or subscriptions**, then "Weather not available" | Open-Meteo as primary (free tier is non-commercial only) | No (User-Agent required) | 20 requests/second total for the whole app | **No user limit.** Cached per destination: at most ~900 calls/day for 110 cities |
| 5 | Currency rates | **Frankfurter v2** (161 currencies, daily, commercial use allowed) | ExchangeRate-API open endpoint (needs a credit link) → last stored rate with its date → "Conversion not available" | fawazahmed0 currency-api (terms page unreachable, data sources unclear) | No | No quotas; rate-limited only to stop abuse | **No user limit** (1–2 calls per day) |
| 6 | Wikipedia summary (Overview tab) | **MediaWiki Action API `extracts`** (batched, 20 titles per request) | The stored copy; REST `page/summary` is not used (see 4.6) | — | No | 200 req/min with a proper User-Agent | **No user limit** (stored at import time, refreshed monthly) |
| 7a | Flight prices (later) | **Travelpayouts Data API: provisional** (decide after sign-up) | Hide the price card (product rule) and keep a plain "Check flights" link | Amadeus Self-Service (shut down July 2026); Kiwi Tequila (invitation only since May 2024); Skyscanner Travel API ("established business with a large audience"); Duffel (a booking API that charges for excess searches) | Yes (backend only) | Cached prices (48 h for "latest"); search API 200 queries/hour per IP | Data API cache: not measured |
| 7b | Maps (later) | **MapLibre + OpenFreeMap tiles** (no key, commercial use allowed) | Self-hosted Protomaps file (one static file) | Google Maps SDK (key inside the app); OSM's own tile server; Stadia and MapTiler free plans (non-commercial) | No | "No limits on the number of map views" | **No documented limit** (donation-funded, no SLA) |
| 7c | Trains and buses in India (later) | **Link out only**, with no prices | — | Any "train API" (no official public API exists; IRCTC works only through licensed partners) | No | — | — |
| 7d | Booking links (later) | Plain search links to well-known sites, built from fixed patterns (never AI-made URLs); affiliate IDs added once the programmes approve us | The site's home page | — | No | — | — |
| 7e | Tours and activities with live prices (later) | **Viator Basic Access** (free, self-serve, commission-based) | Plain "Find tours" link-out | GetYourGuide and Klook APIs (access not confirmed; their pages are JavaScript-only) | Yes (backend only) | Not documented on a readable page; search results may be cached for 1 hour only | Not measured |
| 7f | Typical daily cost | **Wikivoyage price points (≤ 2 years old, with year)**, scaled by **World Bank ICP price levels** where a city has gaps, always labelled as an estimate | "Daily cost not available" | Numbeo (paid from $260/month; scraping banned); any hotel price API (none is free and open to a new app) | No | Keyless; yearly data | **No user limit** (stored) |
| 7g | Opening hours and ratings | **Wikivoyage `hours`** (dated) | "Check opening times before you go" | Google Places, Foursquare and Tripadvisor (paid or no storage allowed, section 9.6) | No | — | **No user limit** (stored) |

**The three things to know first**

1. **The old dataset can't be imported as it is.** 52 of 110 cities share one tropical-beach photo. 35% of attractions have no coordinates. Every description is template filler ("Explore Jaipur, a vibrant destination in India."), and every cost is a meaningless string ("₹100L"). It also has **no Lisbon** (only 22 countries, exactly 5 cities each). Section 3 has the details.
2. **The free AI tier is the bottleneck.** It's enough for development and a closed beta, but not for a public launch. The approved plan says "Gemini and other free models as fallbacks". That is no longer safe: Gemini's free tier trains on prompts and is not allowed for EEA/UK/Swiss users. Part 1b found a better free fallback (**Cloudflare Workers AI**: no training, and it stops at the limit rather than billing). It also found a way to cut AI calls sharply: **pre-built day plans** made offline from the catalogue (section 9.8).
3. **The "wow" is real and free.** Commons photos of Jaipur and Lisbon are sharp, bright, correctly placed and properly licensed. Wikivoyage plus Wikidata give 22–35 real attractions per city with coordinates (section 5).
4. **Live prices for hotels, flights and train or bus fares are not free for a new app** (Part 1b). Booking.com's and Agoda's APIs need a signed contract, Skyscanner wants a large audience, Kiwi is invitation-only, Hotellook closed, and India has no legal fare API. The honest real sources are **cached flight prices** (Travelpayouts), **live tour prices** (Viator Basic Access, free on sign-up), **dated Wikivoyage prices**, and **World Bank price levels** for budget estimates. Everything else is a link-out (section 10).
5. **Part 1c:** day blocks can be built **only from catalogue rows** and still feel personal: code picks and orders blocks, the AI may only choose from IDs it is given, and prices, hours and photos are shown from the catalogue, never written by the AI (section 11.1). **Affiliate widgets are for websites, not the Android app**: the app uses native "Check prices on …" buttons that open the browser in a Custom Tab (section 11.2). **Recommended scope: India plus Nepal, Sri Lanka, Thailand and Vietnam, with Lisbon as the one global test city** (section 11.3). Dated entry prices are thin everywhere except Jaipur.

## 2. Method

- **Tested:** about 25 endpoints, each called 3 times in a row with `curl`. Raw responses were kept in a scratchpad outside the repo. User-Agent `VoyageHub-research/0.1 (https://github.com/AbhiDuffy07)`. Times are total request time from Windows 11 on a home connection in India. The first run is usually slower (cold cache).
- **Documented:** official docs, terms and status pages read on 2026-11-08 (links in section 12).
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

**Decision:** **USE Groq `openai/gpt-oss-120b`** with a strict JSON schema, and Pydantic validation after it anyway. **Fallbacks** (updated by Part 1b, section 9.8):
1. Groq `openai/gpt-oss-20b` (same API, separate quota).
2. **Cloudflare Workers AI, free allocation** (no training on customer content; on the free plan requests fail at the daily limit, so it can never bill).
3. Then S18's honest error.

Gemini's free tier is for development only, with test data, never real users. **NOT USING** OpenRouter's free models in production.

**Public-launch paid fallback:** the owner deferred this (2026-11-08). Section 9.8 recommends choosing **one pay-per-use, no-training tier with a hard spend cap** after Part 2's benchmark. Prices were **not checked** here (Groq's pricing page didn't load). Until then, the free chain supports development and a small closed beta.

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

**Update 2026-12-06 (owner decision, supersedes the line above for v1):** the Trip screen needs forecast **and** typical weather for dates months ahead. MET Norway has no history, so v1 uses **Open-Meteo only** (forecast within 16 days, 10-year average beyond), through `GET /v1/weather` (`api-contract.md`). This is allowed because the app is free, with no ads and no revenue. **If the app ever earns money:** switch to MET Norway for forecasts, or buy a commercial Open-Meteo plan, before the first paid user. Attribution "Weather data by Open-Meteo.com" (CC BY 4.0) is shown on the Trip screen.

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
- **Deprecation risk:** no announced removal of `page/summary` itself, but RESTBase is being retired, the endpoint takes one title per request, and a response field (`api_urls`) is being removed. So B4 uses the Action API.
- **Decision (changed 2026-11-12, owner):** **USE the Action API `extracts`**, batched: `prop=extracts|revisions|pageprops`, `exintro`, `explaintext`, 20 titles per request (up to 3 requests at once), at import time. Store the lead, its first paragraph, the article link, a permalink to the revision read, the page-history link (where the authors are listed), the revision and the licence. A page reached through a redirect is held back (it often describes something broader), and missing, disambiguation, empty, very short and gap-bearing leads are flagged, not fixed. Refresh monthly; the app never calls Wikipedia directly. First real runs: India 4,110 rows (2.9 s per request); world 77,963 rows, 75,403 with text, 47.9 min with 3 requests at once.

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

**Attractions: Jaipur** (Wikivoyage "See", all with coordinates; 10 of 22 rows that have a Wikidata ID and a description). The price column applies the owner's rule: shown only when the listing was edited in the last 2 years, with the year.

| Name | Lat, long | Wikidata | Entry price as the app would show it | Description (start) |
|---|---|---|---|---|
| Amber Fort | 26.985486, 75.851345 | Q456817 | **Not available** (listing last edited Oct 2018) | "This massive fort-palace complex built in hybrid Hindu-Muslim style…" |
| Jaigarh Fort | 26.986654, 75.845654 | Q2722759 | ₹35 Indian / ₹100 foreigner · Wikivoyage, 2026 | "Never conquered in battle… world's largest cannon…" |
| Nahargarh Fort | 26.939946, 75.816768 | Q2723401 | **Not available** (last edited Aug 2017) | "…excellent views over Man Sagar lake…" |
| Hawa Mahal | 26.924000, 75.826720 | Q836531 | ₹10 Indian / ₹200 foreigner · Wikivoyage, 2026 | "Built in 1799 by Maharaja Sawai Singh as part of City Palace…" |
| Jal Mahal | 26.953333, 75.846111 | Q2757538 | Free to view · Wikivoyage, 2026 | "…water palace… in the middle of the Man Sagar Lake…" |
| Jantar Mantar | 26.924722, 75.825000 | Q508634 | ₹40 Indian / ₹200 foreigner · Wikivoyage, 2026 | UNESCO World Heritage site |
| Albert Hall Museum | 26.911800, 75.819500 | Q4710411 | ₹40 Indian / ₹300 foreigner · Wikivoyage, 2026 | "A fine example of Indo-Saracenic architecture… opened… in 1887" |
| Galtaji | 26.916920, 75.858120 | Q3635211 | ₹100 foreigner · Wikivoyage, 2026 | "An ancient Hindu pilgrimage site…" |
| Birla Mandir | 26.892161, 75.815530 | Q4916529 | Free · Wikivoyage, 2026 | "…white marble with beautiful carvings…" |
| Sisodia Rani Palace and Garden | 26.899269, 75.858629 | Q7530898 | ₹50 Indian / ₹200 foreigner · Wikivoyage, 2026 | "…tiered multi-level gardens…" |

Across all 35 Jaipur "See" listings, 14 carry a price and **11 of those 14 pass the 2-year rule**. One caveat: `lastedit` is the date someone last edited the listing, not proof the price was re-checked that day. That's the best date Wikivoyage offers, so the app shows it as "Wikivoyage, {year}", never "verified".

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
  - Wikivoyage prices can be old (`lastedit` back to 2017). **Owner rule (2026-11-08):** show a price only when its listing was edited 2 years ago or less, always with the year ("Entry ₹200 · Wikivoyage, 2026"). Otherwise show "Not available".

## 6. Attribution and caching rules (also feeds S37 Privacy & legal)

| Source | Show where | Credit text | Licence | How long we may keep it |
|---|---|---|---|---|
| Commons photo | On each photo (S12 credit line; info button elsewhere) | "Photo: {Author} · {Licence} · Wikimedia Commons" (links to the file page + licence), "cropped" when cropped | CC0 / PD / CC BY / BY-SA / FAL | Indefinitely, while the licence holds (check monthly) |
| Wikipedia summary | Under the Overview text | "From Wikipedia · CC BY-SA 4.0" (links to the article, the page history where the authors are listed, and the licence); the stored attribution says it is an excerpt | CC BY-SA 4.0 | Indefinitely; refresh monthly |
| Time zone | Wherever a time zone is published | "Time zones: timezone-boundary-builder, © OpenStreetMap contributors, ODbL" | ODbL 1.0 (only zone names are stored, no boundary data) | Indefinitely |
| Wikivoyage text / prices / hours | Under the attraction text | "From Wikivoyage · CC BY-SA 4.0" (links to the article). A price or opening hours appear **only if `lastedit` ≤ 2 years ago, with the year** | CC BY-SA 4.0 | Indefinitely; refresh monthly (re-apply the 2-year rule each time) |
| World Bank (WDI price level, ICP 2021) | Under any budget estimate + S37 | "Estimate based on World Bank price levels ({year})" | CC BY 4.0 per the World Bank catalogue default (the ICP page itself states no licence; confirm) | Indefinitely; refresh yearly |
| Eurostat price levels (EU cities only) | Same as above | "Source: Eurostat ({dataset DOI}), {access date}" | CC BY 4.0, but **not for non-EU countries' data commercially** | Indefinitely; refresh yearly |
| Viator (later) | On each tour card | Viator name and link as the programme requires (exact display rules not readable, section 9.2) | Affiliate terms | **Search and product results ≤ 1 hour**; destinations and attractions weekly |
| FCDO / Canada advisories (later) | Advisory card | "Contains public sector information licensed under the Open Government Licence v3.0" / "Contains information licensed under the Open Government Licence – Canada" | OGL v3 / OGL-Canada | Refresh daily; show the "updated" date |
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
8. **Affiliate programmes change terms and close without much notice** (Part 1b): Hotellook closed (Oct 2025), Kiwi went invitation-only (May 2024), Tripadvisor's Content API is deprecated, GitHub Models retired (Jul 2026). → Every partner feature is optional: if a partner disappears, the card hides and a plain link-out remains. Nothing in the trip plan depends on a partner.
9. **Scraped "open" datasets** (Passport Index visa data) look free but copy another site. → Not used for facts a traveller acts on (section 9.7).

## 8. What Part 2 (backend) must handle

**Caching times**

| Data | Where | Refresh |
|---|---|---|
| Catalogue (Wikidata/Wikivoyage), Wikipedia summary, photo metadata | Our database (import job) | Monthly job + owner review; photo file/licence check monthly |
| Photo files | **Commons hotlinks** at 500 / 960 / 1280 px (revised 2026-11-10; was "our storage") | Automatic score; monthly file and licence check |
| Weather | Backend cache per destination (coordinates rounded to ≤ 4 decimals) | Honour MET `Expires`; no repeats within 3 h outside the Nordic region. Open-Meteo fallback: 1 h |
| FX rates | Table (date, base, quote, rate, provider) | Once a day (after ~16:30 CET); never overwrite history |
| AI plans / suggestions / packing | Database; the cache key holds **every input** (destination, days or dates, travellers, budget minor units + currency, sorted interests, category, prompt version, model ID) | Only schema-valid output is cached |
| Flight prices (later) | Cache per origin, destination and month | 24 h, and never past the source's `expires_at` |
| Pre-built day plans (section 9.8) | Database, per destination × theme × budget band × prompt version | Rebuilt when the catalogue or prompt version changes; owner spot-checks |
| Budget anchors (Wikivoyage prices, World Bank / Eurostat price levels) | Database, with source and year | Wikivoyage monthly; World Bank and Eurostat yearly |
| Tours (Viator, later) | Backend cache per destination search | **≤ 1 hour** (Viator's rule); destinations/attractions weekly, locations monthly |
| Travel advisories (later) | Backend cache per country | Daily |

**Rate limiting and protection**
- Per user: a daily plan limit (start at ~5/day; S18 shows "today's plan limit"), **one generation in flight per user**, and a general per-user request limit.
- Per provider, a budget guard: count tokens per day and minute against Groq's 200,000 TPD / 8,000 TPM. Near the limit, route to the fallback or queue, never a retry storm. Honour `retry-after`.
- Wikimedia: ≤ 3 concurrent requests, ≤ 200 req/min, back off on 429. Use only the standard thumbnail widths.
- MET Norway: total < 20 req/s (automatic with caching).

**Fallback order** (each step logged server-side; clients never see raw errors)
- AI: pre-built day plans where they fit (no live call) → Groq gpt-oss-120b → Groq gpt-oss-20b → Cloudflare Workers AI (free) → [paid tier chosen in Part 2] → "We couldn't build this plan". Real users **never** go to Gemini's free tier.
- Weather: MET Norway → Open-Meteo (non-commercial period only) → "Weather not available".
- FX: Frankfurter v2 → ExchangeRate-API open → last stored rate with its date → "Conversion not available".
- Wikipedia: stored copy (live REST, then Action API, only in the refresh job).
- Photos (revised 2026-11-10): Commons hotlink at a standard width → placeholder. (Our own copies may come later.)
- **Circuit breaker:** after ~5 failures or timeouts in a row, skip that source for a few minutes, then try again.

**Timeouts:** AI ≈ 45 s (S18's limit is 60 s); weather, FX and Wikipedia ≈ 5–8 s. No blocking sleeps (backend rules).

**User-Agent (required by Wikimedia and MET):** `VoyageHub/<version> (<website URL>; <contact email>)` for the backend. Never okhttp or Dalvik defaults; the app never calls these services directly.

**Keys and sign-ups for the owner (action list)**

| # | What | When | Why |
|---|---|---|---|
| 1 | **Groq** account + API key (free) | Before Part 2's AI benchmark | Primary AI; also confirms the free-plan limits on the console's Limits page |
| 2 | **Google AI Studio** Gemini key (free, dev and test data only) | Part 2 | Fallback testing |
| 3 | **Decision: a billing account** for one paid, no-training AI fallback (Groq Developer, Cloudflare Workers Paid or Gemini paid), with a hard spend cap | Before public launch, after Part 2's benchmark | The free tiers can't serve a public launch (sections 4.3, 9.8) |
| 3b | **Cloudflare** account (free) + Workers AI API token | Part 2 | Free, no-training AI fallback |
| 4 | A **project contact email** (e.g. a VoyageHub mailbox) | Part 2 | Goes in the User-Agent required by Wikimedia and MET Norway (your personal email shouldn't be used) |
| 5 | **Travelpayouts** affiliate account + Data API token | Flight stage | Confirm INR, India routes and mobile-app eligibility |
| 6 | Unsplash developer app (+ production application) | Only if Commons leaves gaps | Photo fallback |
| 7 | **Viator** affiliate account (self-serve, gives a Basic Access API key at once) | Activities stage | Live tour prices; confirm India coverage and the display rules we couldn't read |
| 8 | Affiliate programmes for links: **Booking.com** (via CJ), **Hostelworld** (via Partnerize), Travelpayouts (also carries other brands) | After the Play Store listing or a website exists | Earn commission on link-outs. Travelpayouts asks for "a public channel", and others review applications, so apply once there is something public to show |
| — | **No key needed:** Wikimedia Commons, Wikipedia, Wikidata, Wikivoyage, MET Norway, Open-Meteo, Frankfurter, ExchangeRate-API open, OpenFreeMap, World Bank API, Eurostat API, GOV.UK Content API, Canada advisories JSON, Mobility Database catalogue | — | — |
| ✗ | **Not needed:** a Google Cloud billing account (Places is not used, section 9.6) | — | — |

**Owner answers (2026-11-08)** are applied above: no Gemini paid tier yet; Wikivoyage prices ≤ 2 years old with the year; launch list after this research.

**How to choose the launch city list (proposal):** Part 2's import job prints a **readiness report** for every candidate city. A city is ready when it has a Wikivoyage article at usable/guide/star level, ≥ 10 attractions with coordinates, ≥ 3 approved hero-quality Commons photos, a currency Frankfurter covers, and ideally ≥ 3 Wikivoyage prices that pass the 2-year rule. The owner picks the launch list from that report, Indian cities first, plus Lisbon.

**Open questions from Part 1b: all three answered "yes" on 2026-11-09** (see the header). The new Part 1c questions are at the end of section 11.
1. **Daily cost as a labelled estimate?** PRODUCT.md says "prices only with a named source and date". A figure scaled from World Bank price levels has a source and year, but it is an *estimate*, not a price. Allow it with an "Estimate" label, or show daily cost only where real Wikivoyage prices exist?
2. **Third-party ratings on tour cards?** Viator Basic Access gives review ratings and counts. They are real, but PRODUCT.md currently shows no ratings until VoyageHub has its own reviews. Show "4.6 ★ on Viator (1,203 reviews)" with the source, or hide them?
3. **Pre-built day plans** (section 9.8): agree that plans are assembled mainly from AI-drafted, catalogue-checked day blocks made offline, with live AI only for the personal touches?

## 9. Part 1b: every way to get real data

Same rules as Part 1: official pages with links (section 12), real keyless calls (3 runs each, same User-Agent), no sign-ups, no installs. Many partner portals are JavaScript-only or block automated readers (HTTP 403); each one is named as **could not reach**.

### 9.1 Hotels and hostels: real prices

| | Booking.com | Agoda | Hostelworld | Travelpayouts (hotels) |
|---|---|---|---|---|
| Price API | **Demand API**: needs "Managed Affiliate Partner" status; Partner Centre access "provided by your Booking.com Account Manager after signing the agreed contract" | Affiliate Search API returns price and availability; access only after a commercial agreement ("Agoda does not provide demo accounts"); IP whitelist; rate limits "provided during onboarding" | API "offered on a case by case basis"; the affiliate terms say Hostelworld offers its Partner API "at its sole discretion" | **Hotellook API closed 20 Oct 2025** (Travelpayouts FAQ, via search summary; the FAQ itself returned 403) |
| Plain affiliate links | Yes, via CJ. The page states no website, app or traffic minimum | Not checked (affiliate pages JavaScript-only in Part 1) | Yes, free, via Partnerize; applications reviewed. App-to-app tracking into the Hostelworld app exists | Home page names Booking.com, Viator and GetYourGuide among "90+ trusted brands"; Hostelworld and Klook have Travelpayouts offer pages (seen in search results only); the brand list page returned 403 |
| Price display / caching rules | Not on the readable pages | "Do not compare the price/inventory you receive in the API with our website"; cache by `blockId` | **No bots or AI tools to gather prices** without written permission; links may not be used on price-comparison or metasearch sites without agreement | — |
| Fit for VoyageHub now | **No.** Contract and account manager | **No.** Commercial agreement | **No API**; links yes | **No** |

**Decision:** no free live hotel prices exist for a new app, so **NOT USING any hotel price API**. Stay suggestions stay as the product already defines them: **areas plus a price band plus a booking-site search link**. The price band comes from **Wikivoyage "Sleep" listings**. Jaipur has 48, 43 with a price, and **11 edited since 2024**: for example a budget room at ₹750 (2025) or a mid-range chain hotel at ₹4,038–4,560 per night (2026). Bands are aggregated, and no business is named as a fact. Wikivoyage's own city price key (Jaipur "Eat": budget under ₹200, mid-range up to ₹800, splurge above) gives the band edges. **Honest gap:** Lisbon's city page has no Sleep listings (they live on district pages), and many cities will have fewer than 3 recent prices. Then the band is "Not available".

### 9.2 Tours and activities

| | Viator | GetYourGuide | Klook |
|---|---|---|---|
| Access | **Basic Access: free and self-serve.** "By creating an affiliate account, you'll immediately get Basic Access to our API." "No prior approval or minimum requirements are needed" | Partner API spec is public (Apache-2.0 repo, token auth). Who qualifies: **could not reach** (partner portal JavaScript-only). Secondary sources say a commercial agreement is needed | Affiliate programme exists (via networks such as Travelpayouts). An affiliate API: **not confirmed** (portal JavaScript-only) |
| Data | Basic: search summaries, single-product content and availability, **review ratings and counts**. Full reviews, photos, bulk data and real-time availability need **Full Access** ("Requires approval and certification") | Tours and activities marketplace; real-time calls, no caching (secondary source) | — |
| Money | Commission on bookings made within **30 days** (cookie-based) | Commission | Commission |
| Caching rules | Search and single-product results "may be cached for up to 1 hour"; search "must not be used for ingestion"; at most 50 products per call; destinations, attractions and tags cached and refreshed weekly; locations monthly. Going past the guidelines "may result in your integration being shut off" (summary) | — | — |
| Display rules | **Could not reach** (`docs.viator.com` returned 403) | — | — |

**Decision:** **Viator Basic Access, provisional, at the activities stage.** It's the only real, free, self-serve source of live tour prices found. It fits "plan here, book there": the user books on viator.com. Shown as clearly labelled partner content ("Tours on Viator · prices from Viator, live"), never mixed into the AI plan as fact. **Before use, confirm:** India coverage and the display rules. **Ratings (owner, 2026-11-09):** show them credited to Viator ("4.6 on Viator · 1,203 reviews") **only if Viator's display rules allow it: verify at sign-up**. Part 1c read Viator's affiliate, widget and access pages and found no rule either way (section 11.2). **Cookie caveat:** attribution relies on a browser cookie, so link-outs should open the system browser, not an in-app web view (worth checking at that stage).

### 9.3 Flights

| | Travelpayouts (Aviasales Data API) | Skyscanner Travel API | Kiwi Tequila | Duffel | Amadeus Self-Service |
|---|---|---|---|---|---|
| Access | Free affiliate sign-up: "Anyone with a public channel, such as a blog, website, or social media platform". Mobile apps not mentioned | "If you're an established business with a large audience, you can apply"; reviewed in 2 weeks; account manager | "Any new partnerships on the Tequila platform will be on an invitation only basis" (30 May 2024) | Self-serve sign-up | **Shut down 17 Jul 2026** |
| Data and freshness | **Cached** prices found by users' searches; `/v2/prices/latest` = last 48 hours; each price has `expires_at` ("not recommended to use expired prices"); "recommended to use them to generate static pages" | "A blend of realtime and cached data" | — | Live airline offers, but it's a **booking** API: $3 per order; searches above a 1,500:1 search-to-book ratio cost $0.005 each | — |
| Currency | `currency` parameter, default RUB. **INR not confirmed** | — | — | — | — |
| Tested | `prices_for_dates` DEL→JAI without a token: **HTTP 401** ×3 (0.32–0.76 s), so a token is required | — | — | — | — |

**Decision:** unchanged. **Travelpayouts is the only free, real flight-price source** open to us, and it's cached, not live. Show it as "From ₹X · found {n} hours ago on Aviasales", or hide the card. **NOT USING** Skyscanner, Kiwi or Amadeus (closed to us), nor Duffel (we never sell tickets, so every search would count against the booking ratio). **Honest gap:** live fares aren't free.

### 9.4 India trains and buses

- **data.gov.in:** **could not reach**. Every page, including the "Indian Railways Train Time Table" catalogue entry, the API docs and the Government Open Data License page, returned **HTTP 403**, both to the page reader and to `curl` from this machine in India (3 runs, 0.03–0.19 s). I did not try to get around the block. Secondary sources say the API needs a free key and that the timetable dataset has no fares. **Unverified.**
- **Indian Railways / IRCTC:** the Ministry home page (updated 08-Nov-2026) links "Trains at a Glance – 2026" (a document) and IRCTC booking. No public API or data licence. `enquiry.indianrail.gov.in` failed to load. Secondary sources: no free official fare or availability API; the unofficial eRail API is "suspended".
- **City transit (GTFS)**, from the Mobility Database catalogue (CC0, tested: 6,687 feeds, 1.4–4.7 s):
  - **20 Indian feeds, 10 marked active** (corrected in Part 1c; Ahmedabad's Janmarg + AMTS is one feed): Hyderabad Metro, Hyderabad TGSRTC buses, BMTC Bengaluru, Mumbai BEST, PMPML Pune, Ahmedabad (Janmarg + AMTS), Chennai, Hubli–Dharwad BRTS, Rajkot, Vapi.
  - The Indian Railways feed is inactive.
  - **No Jaipur feed.**
  - Each feed has its own licence (for example Hyderabad Metro's open-data page, Kochi Metro's terms PDF).
- **Delhi Open Transit Data** (`otd.delhi.gov.in`, Delhi Transport Dept + IIIT-Delhi): static GTFS (3,464 stops, 543 routes) **last updated 20 Jun 2024**. The download asks for a stated purpose and "Commercial / Non-Commercial"; real-time data needs an access-request form. Terms PDF: text not extracted (unverified).
- **Decision:** **link-out only for trains and long-distance buses** (unchanged), with no fares and no scraping. **Later (v1.1+):** local transit help from active GTFS feeds for the cities that have them, after checking each feed's licence. **Honest gap:** no legal free source of Indian train or bus fares or seat availability.

### 9.5 Realistic budgets: official price data

| Source | What it gives | Tested | Licence |
|---|---|---|---|
| **World Bank WDI "Price level index (GDP)"** (`PA.NUS.GDP.PLI`; the old code `PA.NUS.PPPC.RF` now returns "indicator not found") | Country price level vs the US (= 100), yearly to **2025** | 0.08–0.50 s ×3. 2025: **India 23.0**, Vietnam 28.0, Indonesia 28.7, Thailand 30.7, Portugal 60.4, Japan 64.9, France 76.6 | CC BY 4.0 (World Bank catalogue default, commercial use allowed; check each dataset's label) |
| **World Bank ICP 2021** (source 90) | Price levels **by spending category** (World = 100): restaurants and hotels, transport services, food, household consumption | 0.10–1.19 s ×3. Table below | ICP pages state no licence; CC BY 4.0 assumed from the catalogue default, **to confirm** |
| **Eurostat price levels** (`prc_ppp_ind`, EU27 = 100) | Same idea for EU countries, newer (2024) | 0.53–1.35 s ×3. Portugal 2024: restaurants and hotels **75.5**, transport 89.2, overall consumption 85.0; France 110.0 / 108.9 / 107.9 | CC BY 4.0, but **"data for countries outside the EU" may not be reused commercially** |
| Wikivoyage prices | Real local prices (rooms, meals, entry fees) with an edit date | See 9.1 and section 5 | CC BY-SA 4.0 |
| Numbeo | City cost-of-living prices | — | **Paid**: API from $260/month; "free for personal use"; scraping "strictly prohibited". **NOT USING** |
| BudgetYourTrip | — | **Could not reach** (403) | — |

**ICP 2021 price level index (World = 100)**

| Country | Household consumption | Restaurants and hotels | Transport services | Food |
|---|---|---|---|---|
| India | 43.2 | **39.1** | 61.6 | 58.2 |
| Vietnam | 53.4 | 36.0 | 77.9 | 79.5 |
| Indonesia | 62.5 | 44.8 | 71.8 | 89.5 |
| Thailand | 64.9 | 41.6 | 66.7 | 84.2 |
| Portugal | 112.8 | **93.9** | 173.3 | 117.8 |
| France | 134.6 | 157.6 | 239.1 | 132.1 |
| United States | 141.4 | 142.0 | 151.9 | 117.5 |
| Japan | 150.0 | 147.9 | 338.2 | 199.5 |

Read it as: restaurants and hotels cost about **2.4× more in Portugal than in India** (93.9 ÷ 39.1) at market exchange rates in 2021.

**How to ground daily budgets (recommendation for Part 2/3):**
1. **Anchor** each city on real Wikivoyage prices that pass the 2-year rule: a budget room, a cheap meal, typical entry fees.
2. Where a city has too few anchors, **scale** a well-covered reference city in the same price zone with the ICP category ratio: restaurants and hotels for stay and food, transport services for transport. Prefer Eurostat (2024) inside the EU.
3. Show the result as an **estimate with its sources and years** ("Estimate · Wikivoyage 2026 prices, World Bank 2021 price levels"). Never show it as a quoted price. Whether that is allowed is owner question 1 in section 8.

**Honest gaps:** country price levels hide city differences (Mumbai vs a small town). ICP data is from 2021 (the next cycle's date wasn't found). There is no free, licensed source of current hotel rates.

### 9.6 Place details: opening hours, ratings, photos

| | Google Places (New) | Foursquare Places API | Tripadvisor Content API | Overture Places / FSQ OS Places (open data) |
|---|---|---|---|---|
| Free | Per SKU per month: Essentials 10,000, Pro 5,000, **Enterprise 1,000**, Photos 1,000. **`rating`, `userRatingCount` and `regularOpeningHours` are Enterprise fields** ($20 per 1,000 after the free 1,000); reviews are Enterprise + Atmosphere ($25). A call is "billed at the highest SKU rate among the fields requested" | Pro endpoints: "up to 10,000 free calls" in the marketing text, but the price table says **0–500 free** (conflict). **Rating, hours, photos and tips are Premium**, with no free band ($18.75 per 1,000) | **5,000 free calls/month**; a credit card is required; you set a daily budget (429 above it). **Deprecated:** "The legacy Tripadvisor Content API is no longer being updated. Please migrate to Terra" | Free download. Overture: **~88 million places**, monthly, CDLA-Permissive-2.0 + Apache-2.0, no OSM data. FSQ OS Places: Apache-2.0, 100M+ rows (Hugging Face, gated with automatic approval; last modified 15 Oct 2026) |
| Storing | Only **place IDs** forever; latitude/longitude ≤ 30 days; don't "copy and save business names, addresses, or user reviews" | Pay-as-you-go: **"no caching permitted"** except place and photo IDs | **"No caching, storing or indexing is permitted"** except `location_id`; logos and rating images must be served from Tripadvisor URLs; displays "non-indexable by search engines" | Yes (permissive licences) |
| Display | "Google Maps" attribution; credit photo and review authors with a link | Credit Foursquare | Tripadvisor bubble ratings and logo required | Attribution per source |
| What it lacks | — | — | — | **No ratings, hours or photos.** Overture warns of "duplicates, a high junk rate, and low property completeness" |
| Tested | — (needs a key) | — | — | Overture STAC catalogue 0.18–0.28 s ×3 (release 2026-10-21.0, ~5.5 M rows per file); FSQ metadata 0.57–0.78 s ×3 |

**Can hard limits guarantee $0 on Google?** Mostly yes. Google documents that if you "lower its per-day quota… requests to that API fail for the rest of the day", while budgets "do *not* automatically cap… spending". Capping each SKU at its free amount ÷ 31 (Google's own example: 1,000 ÷ 31 = **32 Enterprise calls a day**) keeps usage inside the free tier. The risks: it still needs a billing account; every SKU (including Photos) must be capped; billing data can lag 48 hours; and one stray Enterprise field upgrades a whole call. **32 detail calls a day can't serve users, and the results can't be stored.**

**Decision:** **NOT USING** Google Places, Foursquare's API or Tripadvisor for v1. The free amounts are tiny, storage is forbidden, and they demand third-party branding. **Opening hours come from Wikivoyage's `hours` field under the same 2-year rule.** Jaipur: 11 of 35 "See" listings have hours, 8 edited since 2024 (Hawa Mahal "9AM-5PM", 2026). Everywhere else the app shows "Check opening times before you go". **Ratings:** none in v1 (PRODUCT.md), with VoyageHub community reviews in v1.1 as planned. Overture / FSQ OS Places are kept in mind for a future "cafés nearby" feature, not for attractions. **Honest gap:** reliable opening hours and ratings for most attractions can't be had free and storable.

### 9.7 Extras: events, visas, advisories, public transport, more photos

| Need | Source checked | Finding | Decision |
|---|---|---|---|
| **Events** | Ticketmaster Discovery API | 5,000 calls/day, 5 req/s, key required. India not named in the coverage list. Terms: you shall not "derive revenues from the use or provision of the Ticketmaster API". The International Discovery API is "no longer accepting new API key requests" | **NOT USING.** Instead: **festivals by month** (Diwali, Jaipur Literature Festival, Santo António in Lisbon…) from Wikidata/Wikipedia, owner-reviewed, with dates checked each year. **Gap:** no free live event listings for India |
| **Visa rules** | Passport Index dataset (`ilyankou`, MIT, **archived 12 Jan 2025**; successor `imorte`, MIT, updated 17 Feb 2026; both "scraped from passportindex.org") | Tested (0.27–0.67 s ×3, 39,601 pairs). Indian passport: Portugal and France "visa required", Japan "e-visa", Thailand "60" (visa-free days), Nepal "visa free", Sri Lanka "visa on arrival" | **NOT USING for facts.** A scraped, unofficial source can be out of date, and a wrong visa answer can ruin a trip. Show a **"Check visa rules" link to the destination's official government page** instead |
| **Travel advisories** | UK FCDO via GOV.UK Content API · Canada `data.international.gc.ca` JSON · US `cadataapi.state.gov` · Australia Smartraveller | **FCDO:** keyless, "Anyone can use this API for any purpose", 10 req/s, beta; OGL v3 allows commercial reuse. Tested 0.07–1.07 s: India advice updated 2026-10-07, status "avoid all travel to parts". **Canada:** keyless, tested 2.2–3.9 s, 230 countries: India "Exercise a high degree of caution (with regional advisories)" (6 Nov 2026), Portugal "normal security precautions"; OGL-Canada allows commercial use (that it covers this feed is assumed, confirm). **US:** keyless, tested 2.5–3.7 s, 218 entries (India Level 2, published 15 Jun 2025); **no licence statement found**. **Australia:** could not reach (403) | **USE later (v1.1), FCDO + Canada**: level + "updated" date + link, labelled whose advice it is ("UK government advice"). They are written for UK and Canadian citizens, which the card must say. India's own MEA advisories: not checked |
| **Public transport** | Transitland · Mobility Database | Transitland: free Explorer plan (5,000 queries/month) **excludes commercial use**; Pay-as-you-go includes 10,000 free/month with commercial use, then $1.50 per 1,000; attribution required. Mobility Database: CC0 catalogue, free GTFS downloads, feeds under their own licences; Lisbon has 8 feeds (Metro de Lisboa, Transportes Metropolitanos de Lisboa incl. real-time, Rodoviária de Lisboa) | **Later.** Use Mobility Database feeds directly (download, own licence check) for travel times (feature 23, v1.1); Transitland only if its API saves real work |
| **More photos** | Openverse API · Flickr API · Unsplash API | **Openverse:** worked **without a key** (first call 504, then 7.7 s and 0.08 s); "Hawa Mahal" with commercial + modification licences gave 240 results from Flickr (CC BY 2.0, ~1024 px) and Commons. Terms: no scraping, and they "reserve the right to charge fees for commercial uses". **Flickr:** commercial API keys need manual approval and maybe fees; ≤ 30 photos per page; a non-endorsement notice is required (terms dated 2018). **Unsplash:** must hotlink and attribute; "compiling images… to replicate a similar or competing service" is banned | **Openverse as an owner-run search tool in the import job** to find CC BY / BY-SA Flickr photos where Commons has gaps. Files are stored under their CC licence, with the same quality rules. Commons stays primary; Unsplash stays the last resort |

### 9.8 More AI capacity, and how caching cuts AI calls

| Provider | Free limits (documented) | Production / real users | Trains on prompts? | Strict JSON schema |
|---|---|---|---|---|
| **Groq** (Part 1) | 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD per model | Unclear wording ("not for consumer use") | No | Yes (gpt-oss) |
| **Cloudflare Workers AI** | **10,000 Neurons/day** (resets 00:00 UTC); text generation 300 RPM. On the free plan "further operations will fail with an error", so **no surprise bill** | No restriction found on the pages read (terms not read) | **No**: "Cloudflare does not use Customer Content processed by Workers AI to train AI models" | `json_schema` supported, but "can't guarantee that the model responds according to the requested JSON Schema"; no streaming |
| **Cerebras** | **No permanent free tier**: a one-time $5 credit after adding a card, expires in 30 days; 5 RPM, 1M tokens/day | Free tier "not intended for production use" | Not stated | Yes (`strict: true` on gpt-oss-120b) |
| **Mistral** | Free mode limits shown only in the console (not read) | "intended for evaluation and prototyping" | **Opt-out toggle**: inputs and outputs "may be included in Mistral's model training programs" | Docs page 404 (not checked) |
| **OpenRouter `:free`** (Part 1) | 20 RPM; 50/day (1,000/day after buying 10 credits) | "Usually not suitable for production" | Depends on provider | Some models |
| **SambaNova** | **20 RPM, 20 requests/day**, 200K tokens/day | Free tier: not described as production | Not stated | Not stated |
| **GitHub Models** | — | **Retired 30 Jul 2026** | — | — |
| **Hugging Face Inference Providers** | **No free credits** for free users ($2/month for PRO) | — | — | — |
| **NVIDIA build.nvidia.com** | "Free inference"; limits not stated | Framed as "build prototype applications" (terms not read) | Not checked | Not checked |

**Neurons vs tokens:** Cloudflare bills per model in "Neurons", and the conversion wasn't checked. Part 2 measures how many plans 10,000 Neurons buys.

**Caching identical plans: how much it really saves**
- **Exact-match cache** (key = every input, as in section 8): safe, but few hits. Exact budgets, dates and interest mixes rarely repeat. Even after normalising (budget into 3 bands, groups into solo / pair / group, interests sorted and capped at 3, month → season), the 20 most popular cities × 4 trip lengths × 3 bands × 3 group types × ~20 interest sets × 4 seasons is **~57,600 keys**. Early on, most requests miss. *Estimate, not measured.*
- **Better: pre-built day plans (recommended).** Generate a library of **themed day blocks** per destination *offline*: "old city and bazaars", "forts day", "food walk" × budget band. Each block uses only catalogue attractions, is checked against real coordinates and carries the "AI suggestion" label. A user's plan is then **assembled by the backend** (no AI call): choose blocks by interests, order them by days, apply real money figures (section 9.5) and dates. An optional small AI call adds personal touches.
  - **Rough cost:** 110 cities × ~10 themes × 3 bands = **~3,300 blocks** × ~1,500 tokens ≈ **5 M tokens**. That's about **13 nights** of Groq's free 400K tokens/day (two models), run once, then refreshed only when the catalogue changes. *Estimate, revised in section 11.1: budget bands are applied when a plan is assembled, not baked into blocks, so ~2,000 blocks and ~3 M tokens.*
  - **Effect:** browsing and most plan generation need no live AI, so the free tier serves far more than ~30 planners a day. Live AI covers only the personal touches (~1,500 tokens: ~130/day per Groq model) and odd requests.
  - **Trade-off:** plans are less unique, and quality depends on the block library. The owner can't review 3,300 blocks by hand, so spot checks plus automatic catalogue validation.
- **Also:** cache packing lists per destination × season × trip-length band, and cache suggestions per destination. Both repeat a lot.

**Public-launch fallback: recommendation (the owner decides after Part 2)**
- **Beta (free):** day blocks → Groq 120b → Groq 20b → Cloudflare Workers AI free → honest error. Total cost $0, guaranteed by Cloudflare failing at the limit and by Groq's hard limits.
- **Public launch:** add **one paid, pay-per-use, no-training tier with a hard spend cap**. Candidates:
  - **Groq Developer:** same API and models as the primary, so the least code.
  - **Cloudflare Workers Paid:** a different company, so better resilience.
  - **Gemini paid:** allowed for EEA users.
- Part 2's benchmark (JSON validity, latency, cost per plan with real keys) picks one. My lean: **Groq Developer as the paid tier, with Cloudflare kept as the independent free backup**. Prices were not checked here.

## 10. Real data matrix

Every data type the app shows (from the feature inventory) → the best **real** source → whether it's free and legal for a commercial app → what it needs → the honest gaps.

| # | Data type (feature #) | Best real source | Free + legal (commercial)? | Needs | Honest gaps that can't be filled for free |
|---|---|---|---|---|---|
| 1 | Destination photos (7, 14) | Wikimedia Commons, stored copies; Openverse/Flickr CC as gap-filler | Yes | User-Agent; owner approval | Small towns may lack hero-quality photos → placeholder |
| 2 | Attraction photos (17) | Wikidata P18 → Commons | Yes | — | Some attractions have none → placeholder |
| 3 | Overview text (16) | Wikipedia REST summary | Yes (CC BY-SA) | Credit line | — |
| 4 | Attractions + map pins (17, 22) | Wikivoyage "See" + Wikidata | Yes | Import job | Thin district pages (Lisbon); no pin without real coordinates |
| 5 | Attraction descriptions | Wikivoyage text; Wikidata | Yes | Credit line | Wikidata text is dry; some listings have none |
| 6 | Opening hours | Wikivoyage `hours` (≤ 2 years old) | Yes | — | **Most attractions** (Jaipur: 8 of 35 recent) → "Check opening times" |
| 7 | Entry prices | Wikivoyage `price` (≤ 2 years, with year) | Yes | — | Old or missing → "Not available" (Jaipur: 11 of 35 pass) |
| 8 | Ratings and reviews (9, 15, 18) | None free and storable → VoyageHub community reviews (v1.1) | — | — | Google/Foursquare/Tripadvisor: paid, no storage, or branding |
| 9 | Best season (15) | Owner-written months (Wikivoyage climate text as input) | Yes | Owner time | Free commercial climate normals **not researched** |
| 10 | Weather now + trip forecast (15, 28) | MET Norway | Yes | User-Agent | No observed "current" weather; 9-day horizon |
| 11 | Typical daily cost (15, 34) | Wikivoyage anchors + World Bank ICP / Eurostat scaling | Yes (CC BY-SA / CC BY 4.0; ICP licence to confirm) | Owner decision on estimates | City-level differences; ICP is 2021; no live hotel rates |
| 12 | Stay suggestions + price band (25) | Areas + Wikivoyage Sleep prices aggregated + booking search link | Yes | Affiliate sign-up for commission (optional) | **No free live hotel prices** (Booking/Agoda need contracts; Hostelworld discretionary; Hotellook closed) |
| 13 | Food suggestions + price band (25) | Dish types + Wikivoyage Eat prices / price key + ICP restaurants level | Yes | — | Few recent Eat prices (Jaipur: 3 since 2024) |
| 14 | Tours and activities + live prices (25) | Viator Basic Access | Free (commission) | Viator affiliate sign-up (self-serve) | India coverage and display rules unconfirmed; reviews and photos need Full Access |
| 15 | Flight prices "from ₹X" (26) | Travelpayouts Data API (cached ≤ 48 h) | Free (affiliate) | Sign-up + token; a "public channel" | **No free live fares**; INR and mobile-app eligibility unconfirmed |
| 16 | Train and bus options (India) | Link-out (IRCTC, redBus, ixigo) | Yes (links) | Hand-tested URL patterns | **No legal free fares, schedules API or availability**; data.gov.in unreachable |
| 17 | Local transit / travel time (23) | Mobility Database GTFS feeds | Catalogue CC0; feeds own licences | Per-feed licence check | **No Jaipur feed**; Delhi data from 2024; routing engine not researched |
| 18 | Map tiles (10, 22) | OpenFreeMap | Yes | — | No SLA |
| 19 | Currency conversion (37) | Frankfurter v2 | Yes | — | — |
| 20 | AI plan, packing list, stories (13, 21, 30) | Day-block library + Groq → Cloudflare Workers AI | Yes (no training) | Groq + Cloudflare keys | Free capacity; a paid tier is needed for a public launch |
| 21 | Visa rules | Link to official government pages | Yes | Owner-curated link table | No free, official, structured visa dataset |
| 22 | Travel advisories | FCDO (OGL v3) + Canada (OGL-Canada) | Yes | — | Written for UK/Canadian citizens; India MEA not checked; US licence unclear |
| 23 | Events and festivals | Wikidata/Wikipedia festivals by month, owner-reviewed | Yes | Yearly date check | **No free live event listings for India** |
| 24 | Category chips / collections (6, 12) | Wikidata types + Wikivoyage + owner tags | Yes | Owner curation | — |
| 25 | Booking links (25, 26) | Fixed URL patterns (+ affiliate IDs later), opened in a **Custom Tab**; no embedded widgets in the app (section 11.2) | Yes | Booking.com (CJ, needs an active website), Hostelworld (Partnerize), Viator, Travelpayouts (Agoda, Klook, 12Go, Aviasales) sign-ups | Patterns are observed, not documented → hand-tested; no programme documents app or WebView rules |
| 26 | Scratch map / country shapes (43) | Not researched | — | — | Part 2/3 |

**What can't be filled for free, in one line:** live hotel prices, live flight fares, Indian train or bus fares and availability, ratings and reviews, reliable opening hours for most places, and live events in India. Each of these shows "Not available" or a link-out, never a guess.

## 11. Part 1c: day-block planner, live prices without a contract, country scope

Checked **2026-11-09**. Same rules: official pages with links (section 12), keyless read-only calls (3 runs each unless stated), no sign-ups, no installs, no project code. The small counting scripts ran in the scratchpad only.

### 11.1 Day-block planner

**The idea in one line:** a city's catalogue is grouped, once and offline, into checked **day blocks** (a morning, an afternoon or an evening in one area). When a user asks for a plan, **code** chooses and orders blocks for their dates, interests, budget and pace. The AI may only add short personal notes and swaps, picking from IDs it is given. **Every place in a plan is a catalogue row**, so nothing can be invented.

**Published methods and apps that do something similar**

| Example | What it shows | What we take from it |
|---|---|---|
| **TravelPlanner** benchmark (Xie et al., ICML 2024) | LLM agents asked to plan trips alone: GPT-4 managed a **0.6%** success rate; agents "struggle to stay on task… or keep track of multiple constraints" | Don't let the AI do the planning. Let code enforce the rules |
| **TRIP-PAL** (J.P. Morgan AI Research, 2024) | "LLMs get and translate travel information… into data structures"; "automated planners generate travel plans that guarantee constraint satisfaction" | Same split: the AI interprets and describes, code schedules |
| **ItiNera** (EMNLP 2024 Industry Track, a deployed system) | Selects candidate places, orders them with "cluster-aware spatial optimization", then writes the itinerary; LLM-only routes were roundabout | Group places by **area** first, then order inside the area |
| **Google Trips "day plans"** (Google blog, 19 Sep 2016) | "For the top 200 cities… a variety of day plans featuring the most popular daily itineraries", available offline, with a "magic wand" that rebuilds a plan from nearby places | Pre-made day plans per city, offline, and adjustable, are a proven product pattern. The post doesn't say whether the app still exists (not checked) |
| **Tourist trip design / orienteering with time windows** (Gavalas et al. 2014 survey; Gunawan et al. 2016) | The research name for "choose the best places that fit the time, with opening hours" | Our version is small (a few blocks a day), so simple rules plus a short search are enough. No solver needed |

**Block structure (one row per block, stored in the database)**

| Field | Example | Where it comes from |
|---|---|---|
| `block_id`, `destination_id`, `version`, `status` | `jai-oldcity-am-01`, v1, `owner_approved` | Generator; status moves `draft → auto_checked → claude_reviewed → owner_approved` (or `needs_recheck`) |
| `slot` | `morning` / `afternoon` / `evening` / `full_day` | Generator rule from stop hours and the type of place |
| `area_id` | `jaipur-old-city` | **Clustering by real walking distance** (stops in one block ≤ ~1.2 km apart) |
| `stops[]` | catalogue `place_id`, order, suggested minutes (min–max) | Catalogue only. **Duration** is an estimate per place type (palace 90–120 min, museum 60–90, temple 30–45), owner-adjustable |
| `walk_m`, `inner_travel_min` | 877 m, 11 min | Routing table (below) |
| `interests[]` | history, architecture, spiritual, food, nature, markets, photography, family, nightlife | From Wikidata types + Wikivoyage section, owner-adjustable |
| `pace` and effort notes | easy / moderate / active; "steep climb" | Generator + owner |
| `season` | good months; `avoid_midday_heat`; `indoor_share` | Owner's best-season months per city + place type (indoor or outdoor) |
| Opening days and hours | *not stored in the block* | **Read from each stop's catalogue row at plan time** (Wikivoyage `hours`, 2-year rule) |
| Cost | *not stored in the block* | **Summed from the stops' catalogue prices at plan time**, each with its year |
| `text` | title (≤ 8 words), intro (≤ 60 words), one tip per stop (≤ 30 words) | AI draft from the stops' **source text only**, labelled "AI suggestion" |
| `provenance` | each stop's source, page revision ID, `lastedit`; model ID, prompt version; reviewer and date | Import job + generator |

**Key design choice:** prices, opening hours, photos and credits are **never written into AI text**. They are shown from the catalogue when the plan is displayed. So a price change needs no new AI text, and the AI can't state a wrong price.

**How many blocks a city needs** *(estimate)*
- About **1–3 blocks per area cluster** (different times of day or interest focus), plus **day trips** (for Jaipur, the Amber–Jaigarh fort hill is a full-day block).
- A small city with 25–30 mappable sights (Pokhara, Hoi An): **~10–14 blocks**, enough for 4–5 different days. A large one with 60–80 (Kathmandu, Chiang Mai, Lisbon): **~25–35 blocks**.
- Average ~18, so **~2,000 blocks for 110 cities**. Budget bands are **not** separate blocks; the assembler filters on the real stop prices. This revises Part 1b's 3,300.
- Trips longer than the block library allows (up to 14 days) get honest **free time** slots ("Free afternoon: no more checked plans for this city"), not invented stops.

**How blocks chain into a day (the assembler, plain code)**
1. **Filter** the city's approved blocks: interests overlap, the trip's month is in `season`, the stops are open on that weekday (where hours are known), and entry prices fit the day's activity budget.
2. **Fill slots:** morning → lunch → rest (optional) → afternoon → evening. Pace sets how many: relaxed = 2 blocks, standard = 2–3, packed = 3.
3. **Travel between blocks** comes from a stored area-to-area **routing table** (walking and road). Rule *(estimate, Part 2 calibrates)*: walk when ≤ ~1.2 km (routing time + 5 min buffer). Otherwise take an auto-rickshaw or taxi: the free-flow road time × 3 + 10 min, because routing data has no traffic.
4. **Meal and rest slots:** lunch about 12:30–14:30 and dinner after 19:30 (country defaults the owner sets). A **rest break** after lunch when `avoid_midday_heat` applies in hot months. Meal slots name an **area, a dish type and a price band** (product rule), never a restaurant as fact.
5. **Check the result:** every stop is inside its known hours, no day is over the pace limit, and no single hop is over ~30 min. If a check fails, the assembler tries the next candidate block. These are small searches (a few blocks a day), the "orienteering with time windows" problem at toy size.
6. **Weather swap (real data):** if MET Norway forecasts rain or high heat for a trip day, an outdoor afternoon block can be swapped for an indoor one from the same area.

**How the AI personalises without inventing places**
- **Input:** the user's free-text wish ("we love street food and hate early mornings") + the assembled plan (block and place IDs with names) + a list of **allowed alternative block IDs**.
- **Output (strict JSON schema):** `swaps[]` (day, slot, `block_id` from an **enum of allowed IDs**), `notes[]` (`place_id` from an enum, text ≤ 25 words), and day titles. If the provider's strict JSON mode enforces `enum` values (to confirm in Part 2's benchmark; not checked here), an unknown ID can't even be generated. Either way, the backend rejects any ID that isn't on the list.
- **Text checks (code):** any number in AI text must appear in that stop's source text (so "built in 1799" passes, "entry ₹50" is rejected). Capitalised names must match a catalogue name or the city (otherwise the note is dropped). Word limits. No "best", "must", "cheapest" or similar claims.
- If the AI call fails, the plan still works without notes. Live AI is an extra, not a dependency.

**Generated once, then checked twice (by Claude, then by the owner)**
1. **Import** (monthly job): catalogue rows from Wikivoyage, Wikidata and Commons, each with source, revision ID and date.
2. **Cluster and draft (code):** areas from walking distance; candidate blocks from areas × slot rules.
3. **Write text (AI, offline batch):** title, intro and tips from the stops' source text only.
4. **Automatic checks (code):** every `place_id` exists and has real coordinates; a photo with an allowed licence or the placeholder; slot within known hours; walking within limits; text rules (above). A failure keeps the block in `draft` with the reason.
5. **Claude review (in a Claude Code session, using the owner's Pro plan, no API cost):** per city, read every block against its source rows. Flag invented claims, odd orders, wrong areas and tone problems. Write a short review file per city.
6. **Owner review:** the owner reads the flagged blocks plus a sample in a simple review list (spreadsheet export or a dashboard view, decided in Part 2/3) and approves. **Only `owner_approved` blocks are served.**

**Refreshing when prices or hours change**
- **Prices, hours, photos:** nothing to regenerate; they're read live from the catalogue. The 2-year rule is re-applied on every monthly import.
- **A stop's hours or closing days change:** the assembler re-validates automatically.
- **A stop is removed, or its coordinates move more than ~200 m:** the block becomes `needs_recheck` and is **hidden** until it's regenerated and approved.
- **The source text changes a lot**, or the prompt version is bumped: re-run the text step for that block and send it back through review.

**Token cost and storage** *(estimates)*
- Text generation: ~900 input + ~350 output tokens per block ≈ 1,250. With ~20% retries, **~2,000 blocks ≈ 3 M tokens**, about **8 days** of Groq's free 400K tokens/day (two models). That's a one-off, then only changed blocks.
- Per user: **no AI call is needed** for a plan. The optional personal-touch call is ~1,500 tokens.
- Storage: ~3 KB per block × 2,000 ≈ **6 MB**, ~18 MB with 3 versions kept. Small next to a free-tier database (the limit is checked in Part 3).
- **Routing table:** one "table" request per city (all its places at once) gives every walking and road time. 110 cities ≈ 110 requests a month.
  - Tested on the FOSSGIS routing service (`routing.openstreetmap.de`, profiles car, bike and foot): 3 runs per profile, 0.9–9.0 s.
  - Its page sets "One request per second max" and "No scraping, no heavy usage", with attribution. The full German terms were blocked by bot protection, so whether a commercial app may use it is **unknown**.
  - **Part 2 decides:** self-host OSRM (open source, needs a small server) or that service if its terms allow. Times come from OpenStreetMap data, so the credit is "© OpenStreetMap contributors".

**Sample day: Jaipur, Old City (a weekday in November), built only from catalogue rows**

All places, coordinates, prices and hours are real Wikivoyage listings (price and hours shown only when the listing was edited ≤ 2 years ago, with the year). Photos come from Wikidata P18 → Commons, with licences read from Commons. Travel times are from the routing test above.

| Time | Item | Real data shown (source, year) | Photo (Commons) |
|---|---|---|---|
| 09:00–09:45 | **Hawa Mahal** (26.924000, 75.826720 · Q836531) | Open 9AM–5PM · Entry ₹10 Indian / ₹200 foreigner · Wikivoyage, 2026 | East façade, 3345×2509 · CC BY-SA 4.0 · Chainwit. |
| 09:45–10:00 | Walk 622 m (routing: 8 min + buffer) | — | — |
| 10:00–11:00 | **Jantar Mantar** (26.924722, 75.825000 · Q508634) | Open 9AM–5PM · ₹40 / ₹200 · Wikivoyage, 2026 · UNESCO (from the listing text) | 1984×1248 · Public domain · Knowledge Seeker |
| 11:00–11:10 | Walk 255 m (3 min + buffer) | — | — |
| 11:10–12:45 | **City Palace** (26.925500, 75.823600 · Q2723395) | ₹400 Indian / ₹1,200 foreigner · Wikivoyage, 2026 · **Hours: "Check opening times before you go"** (none in the listing) | 5300×2650 · FAL · A.Savin |
| 12:45–13:10 | Auto-rickshaw or taxi, 2.6 km (4.3 min free-flow → plan ~23 min) | Fare: **Not available** (no dated source) | — |
| 13:10–14:00 | **Lunch: MI Road area, lassi and snacks** (a dish type and area, no business named) | Price band ₹50–150 · from 1 Wikivoyage price, 2025. **Thin:** Jaipur has only 3 Eat prices edited since Nov 2024 | — |
| 14:00–15:15 | Rest: back at your stay, or the shade of **Ram Niwas Garden** (26.915300, 75.818700 · Q2770471), which Wikivoyage says contains the museum | No price or hours in the listing (edited 2026) → "Check opening times before you go". It can be suggested **because it is a catalogue row**; a park that isn't in the catalogue couldn't be | — |
| 15:15–15:40 | Walk 1.6 km (22 min) or auto (~16 min) | — | — |
| 15:40–17:15 | **Albert Hall Museum** (26.911800, 75.819500 · Q4710411) | Open 9AM–5:30PM (the plan ends 15 min before closing) · ₹40 / ₹300 · Wikivoyage, 2026 | 4128×3096 · CC BY-SA 4.0 · Anjaliup79 |
| 17:15–17:35 | Auto or taxi, 2.5 km (~18 min planned) | Fare: Not available | — |
| 17:35–18:30 | **Birla Mandir** (26.892161, 75.815530 · Q4916529) | Free · Wikivoyage, 2026 · Hours: "Check opening times before you go" | 4672×3104 · CC BY-SA 2.0 · Jean-Marc Astesana |

- **Blocks used:** `jai-oldcity-am` (Hawa Mahal → Jantar Mantar → City Palace; 877 m on foot), a lunch slot (MI Road area), `jai-ramniwas-pm` (Ram Niwas Garden + Albert Hall Museum: the museum is indoor, good in hot months), `jai-south-eve` (Birla Mandir).
- **Day's entry total, shown with the year:** ₹490 for an Indian adult, ₹1,900 for a foreign adult (Wikivoyage, 2026). Plus food ₹50–150, an estimate from 1 price point. **Local transport: Not available.**
- **Sample AI intro**, written only from the listing text: "Three old-city landmarks a short walk apart: the 1799 Hawa Mahal façade, the UNESCO-listed Jantar Mantar observatory and the City Palace complex." *AI suggestion.* The "1799" passes the number check because it's in the Hawa Mahal source text.
- **What the sample shows honestly:** 3 of 6 places have no hours, transport fares are missing, and the food band rests on one price. The plan says so instead of guessing.

### 11.2 Live prices without a contract: widgets, search boxes and deep links

**Two rules that apply to every partner below**
- **Google Play spam policy:** "We don't allow apps whose primary purpose is to drive affiliate traffic to a website or provide a webview of a website without permission from the website owner or administrator." VoyageHub's primary purpose is planning, so affiliate **links** are fine. But a screen that is mostly a partner's web widget sits close to that line.
- **Attribution needs the browser:** Chrome Custom Tabs share the browser's state, a "shared cookie jar", so a booking made later in the same browser can still count. A WebView doesn't "share state with the browser". Booking.com's CJ programme is "**session based**": commission is earned only if the booking finishes in the same browser after the click. **So the app opens partner links in a Custom Tab, not a WebView.**

| Partner | Way in without a contract | Tools (documented) | Mobile app placement | Live prices in the tool? | Commission (documented) | Approval and limits |
|---|---|---|---|---|---|---|
| **Booking.com** | CJ affiliate programme | "customizable banners, text links, and search box widgets", deep links | Not stated. CJ: "Booking.com has the capability to track mobile app purchases" | Not stated | "starts at 4% for completed accommodation stays"; session-based | "you need an active website, blog or social media profile"; **no social-media-only publishers**; no discount-voucher listings |
| **Agoda** | Travelpayouts (Agoda's own partner pages are JavaScript-only) | Links only on the Travelpayouts page ("suitable for any type of traffic") | Not stated | No widget listed | **6%** of booking value before taxes (accommodation only) | **Cookie 1 day**, last click. Test: `agoda.com/search?textToSearch=Jaipur…` **redirected to the home page** ×3, so text search links don't work; links need Agoda's city IDs |
| **Hostelworld** | Travelpayouts or Partnerize (Part 1b) | Links, search form | Not stated (Part 1b: app-to-app tracking exists) | Not stated | 40% "of the deposit" (stat box 5–7%); cookie 30 days | Terms ban bots or AI tools gathering prices (Part 1b). Test: `/st/hostels/asia/india/jaipur/` → 200 ×3, redirected to `/hostels/asia/india/jaipur/` (title "Best Hostels in Jaipur from €0.48", their own claim) |
| **Klook** | Travelpayouts (Klook's own portal is JavaScript-only) | "Dynamic Widget" | Not stated. Accepts "Content Sites" and "Travel related websites" | Not stated | 5% (2% "Special Activities"); cookie 30 days | No PPC, no brand bidding, no unofficial discount codes. Test: search URL → **403** ×3 (bot block) |
| **Viator** | Own programme, self-serve | Widgets: "up to 30 unique Viator experiences on your website"; links; Basic API | Not stated ("Embed a widget on your website") | Not stated for widgets. **Real-time availability and pricing is Full access only** | "a standard commission rate" (no % given); 30-day cookie | Basic Access instant. **No rule on showing ratings found** → verify at sign-up. Test: search URL → **403** ×3 |
| **Aviasales** (flights) | Travelpayouts | Search form, calendar, schedule and popular-routes widgets; White Label; Data API | Not stated. Partners can promote the Aviasales app (secondary) | Not stated for widgets; the Data API is cached (Part 1b) | 40% of Aviasales' commission, "on average… 1.1% of the ticket price"; 30 days | No ad hijacking or direct linking; only network-provided materials. Test: `aviasales.com/search/DEL1012JAI1` → 200 ×3 |
| **12Go** (trains, buses, ferries in Asia) | Travelpayouts (12Go's own agent site returned 405) | Links, search form | Not stated | No widget listed | 50% (stat box 4–5.5%); "about $2.9 per booking"; 30 days | Covers "Thailand, Sri Lanka, India, Vietnam, Laos, Cambodia" and more; **Nepal not named**. Test: route URL → 202 with an empty body ×3 (bot check) |
| **IRCTC** | **None found.** Booking is only through IRCTC and its licensed partners | — | — | — | — | Test: `irctc.co.in/nget/train-search` **timed out** (25 s) ×3. Link to the home page only |
| **ixigo** (trains) | Affiliate campaigns listed as **paused or closed** on Cuelinks and Admitad (secondary) | — | — | — | — | Test: `/search/result/train/NDLS/JP/10122026//` → **404** ×3; `…//1/0/0/0/ALL` → 200 ×3 (an app shell; whether it shows results wasn't verified). Observed, undocumented pattern |
| **redBus** (buses) | Via the EarnKaro network (secondary: "up to ₹150 per conversion", 2024) | — | — | Route pages show offers, not a fare API | — | Test: `redbus.in/bus-tickets/delhi-to-jaipur` → 200 ×3, title "Delhi to Jaipur Bus - Book from 391 Buses…" |

**Read the tests carefully:** a 403, 202 or bot page for our script doesn't mean the link fails in a real browser, and a 200 doesn't prove the page shows results. Every pattern stays **hand-tested on a phone** before release (as in section 8).

**Decision**
- **Android app: no embedded affiliate widgets.** None of the programmes read says apps or WebViews are an allowed placement. WebViews break session and cookie attribution. And widget prices can't carry our "source + date" label or our design tokens.
- **Instead:** native buttons ("Check stays on Booking.com", "See tours on Viator", "Find trains on ixigo") that open **Custom Tabs**, with affiliate deep links added once each programme approves us. Buttons are built from fixed patterns, never from AI-made URLs.
- **Live prices in the app** come only from APIs we can label: **Viator Basic Access** (tours) and **Travelpayouts Data API** (cached flights, "found n hours ago").
- **Website (later):** search-box widgets fit naturally there, and most programmes ask for a website. The website is also the "active website" Booking.com's CJ programme requires.
- **Honest gap:** no programme read documents mobile-app or WebView rules. Ask each programme at sign-up.

### 11.3 Country scope

**Real counts from 8 sample cities** (Wikivoyage "See" + "Do" listings, plus Wikidata and Commons; tested 2026-11-09). Kathmandu and Lisbon are counted across their district pages (3 and 6).

| City (country) | Wikivoyage status | See + Do listings | Mappable (WV or Wikidata coordinates) | Linked photo (Wikidata P18) | Entry price ≤ 2 years | Hours ≤ 2 years | Sleep / Eat prices ≤ 2 years |
|---|---|---|---|---|---|---|---|
| **Jaipur** (India) | guide | 43 | 42 | 23 | **12** | 8 | 11 / 3 |
| **Varanasi** (India) | usable | 28 | 24 | 12 | 2 | 2 | 0 / 0 |
| **Kathmandu** (Nepal) | guide | 79 | 59 | 10 | 4 | 3 | 1 / 0 |
| **Pokhara** (Nepal) | usable | 25 | 18 | 2 | 0 | 1 | 1 / 0 |
| **Kandy** (Sri Lanka) | usable | 30 | 29 | 10 | 0 | 0 | 1 / 0 |
| **Chiang Mai** (Thailand) | guide | 75 | 60 | 21 | 5 | 4 | 1 / 1 |
| **Hoi An** (Vietnam) | guide | 27 | 25 | 2 | 1 | 1 | 0 / 0 |
| **Lisbon** (Portugal) | guide | 76 | 68 | 58 | 4 | 5 | 0 / 0 |

- **Photos beyond Wikidata** (single runs, 4 of 70 calls got "search too busy", not retried): many mappable sights without a Wikidata photo still have a geotagged Commons file within 150 m. Hoi An 18 of 20, Varanasi 11 of 12, Pokhara 10 of 16, Kandy 9 of 18. These need the owner to check that the photo shows the right place.
- **Readiness check** (section 8 criteria):
  - All 8 cities pass the Wikivoyage status test and the "≥ 10 mappable" test.
  - Only **Jaipur, Chiang Mai, Kathmandu and Lisbon** pass "≥ 3 recent prices". Varanasi, Pokhara, Kandy and Hoi An would launch with prices shown as "Not available".

**Country-level data (tested 2026-11-09)**

| | India | Nepal | Sri Lanka | Thailand | Vietnam | Portugal |
|---|---|---|---|---|---|---|
| Price level, 2025 (US = 100, WDI) | 23.0 | 24.9 | 29.3 | 30.7 | 28.0 | 60.4 |
| Restaurants and hotels, 2021 (World = 100, ICP) | 39.1 | 36.6 | 34.6 | 41.6 | 36.0 | 93.9 |
| Household consumption, 2021 (ICP) | 43.2 | 46.9 | 50.6 | 64.9 | 53.4 | 112.8 |
| Currency in Frankfurter v2 | INR ✓ | NPR ✓ | LKR ✓ | THB ✓ | VND ✓ | EUR ✓ |
| Active GTFS transit feeds (Mobility Database) | 10 static | **0** | 1 static + 3 real-time (Colombo) | 2 static (none for Chiang Mai) | **0** | 26 static + 7 real-time |
| Ground transport links | Link-out (IRCTC, ixigo, redBus) | **No partner found** | 12Go | 12Go | 12Go | Link-out |
| Indian passport (scraped dataset, not for facts; section 9.7) | — | visa free | visa on arrival | 60 days | e-visa | visa required |
| Advisories (FCDO, Canada) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Viator tours | Not testable without a key | same | same | same | same | same |
| Cities in the old dataset (22 countries × 5) | Delhi, Mumbai, Jaipur, Agra, Goa | — | — | Bangkok, Phuket, Chiang Mai, Pattaya, Krabi | Hanoi, Ho Chi Minh City, Hoi An, Da Nang, Halong Bay | — (no Lisbon) |

**The three scopes compared**

| | A. India only | **B. India + Nepal, Sri Lanka, Thailand, Vietnam (+ Lisbon as the one global test city)** | C. Global |
|---|---|---|---|
| Attractions with coordinates | Good in tourist cities; smaller towns not measured | Good: every sample has 18–68 mappable sights | Good in big cities; Lisbon strongest |
| Dated entry prices | Uneven (Jaipur 12, Varanasi 2) | Thin outside Jaipur (0–5 per city) | Thin (Lisbon 4) |
| Photos | Good (Jaipur 23 linked) | Fewer linked; Commons geotags fill many gaps with owner checks | Best in Europe |
| Budget estimates | One price zone | **One price zone:** restaurant and hotel levels 34.6–41.6, so Indian price anchors scale with small, documented factors | Price levels vary up to ~3×, so many more anchors are needed |
| Transport | Link-outs, no fares | Link-outs + 12Go for 3 countries; Nepal has none | Uneven; strong GTFS in Europe |
| Fit with PRODUCT.md users | Strong for "first market India" | **Strong:** budget students from India; easy visas for Indians in all four countries; same budget style | Matches "global product", but much of the effort serves non-core trips |
| Owner review workload | Lowest | Medium (~5 countries) | Highest (old dataset: 22 countries) |
| Main risk | Doesn't test multi-currency or a non-Indian city | Nepal and Sri Lanka have thin data; no Nepal transport partner | Thin, unchecked blocks in many countries; trust suffers |

> **Owner decision, 2026-11-09:** India first, global later. The first release has only the Indian cities that pass the readiness report (section 11.4). The scope B analysis below is kept as the plan for later batches.

**Recommendation: scope B.** India first, then Nepal, Sri Lanka, Thailand and Vietnam, plus **Lisbon** as the single global test city (owner's choice in Part 1).
- **Why:** these are the trips the core users actually take. The countries share one price zone, so budget estimates stay honest. Every currency is covered. It also exercises multi-currency, non-Indian content and a European city.
- **Trade-offs:** fewer famous global cities at launch, and Nepal and Sri Lanka start with many "Not available" prices.
- **One product decision this affects:** PRODUCT.md fixes **110 cities at launch**. With scope B, I suggest letting the **readiness report** set the number (likely ~40–60 ready cities). Unready cities can be requested, as the product already allows. That's the owner's call.

**Part 1c open questions: answered 2026-11-09** (section 11.4)
1. Scope → **India first, global later.** Scope B was not chosen for the first release. Nepal, Sri Lanka, Thailand, Vietnam and Lisbon come later through the import pipeline.
2. City count → the **Indian cities that pass the readiness report**, not a fixed 110.
3. Embedded widgets → **agreed: none in the app.** "Check on …" buttons open a Custom Tab.

### 11.4 Owner decisions (2026-11-09) and the Part 2 handoff

**Decisions**
- **Scope: India first, global later.**
  - The app and the database stay **global**: any currency, any country code, no India-only fields.
  - **First release:** only the Indian cities that pass the readiness report (section 8 criteria, with the counts in section 11.3).
  - **After that:** more cities, in India and then abroad, are added through the import pipeline, in owner-approved batches.
- **No embedded affiliate widgets in the Android app** (reasons in section 11.2). Native "Check on …" buttons open a **Custom Tab**. Their URLs come from fixed patterns, never from the AI. Affiliate IDs are added once each programme approves us.

**Part 2 handoff, in this order**
1. **Build the catalogue import pipeline first.** Everything else (day blocks, budgets, the readiness report) reads from it.
   - Steps: fetch (Wikivoyage, Wikidata, Commons, official fee lists) → normalise → validate → write to **staging** → readiness report per city → owner approves → publish.
   - Every stored field keeps its **source URL and the date it was read**. Re-running an import must update rows in place, not duplicate them.
   - The readiness report counts, for each city: mappable sights, approved photos, prices ≤ 2 years old, hours ≤ 2 years old, and missing fares. That report decides which cities go into the first release.
2. **Pick a routing source that allows commercial use.** The FOSSGIS service's terms couldn't be read (section 11.1), so it is **not** cleared.
   - Routing is a **batch job** (about one table request per city a month), not a live call. So running an open-source router ourselves only during imports (for example OSRM, Valhalla or GraphHopper with an India OpenStreetMap extract) avoids depending on anyone's hosted terms.
   - **Part 2 checks:** each router's licence on its own page; whether a stored travel-time table counts as a "derivative database" under OpenStreetMap's ODbL (share-alike) or as a "produced work" (attribution only); and the memory needed for an India extract. *These licence facts are not verified in this research.*
3. **Strategy for missing opening hours and transport fares.** The rule stays: never guess a value the user sees.
   - **Hours, in order of trust:**
     1. An official site or notice, entered by the owner with its link and date.
     2. Wikivoyage, if edited ≤ 2 years ago.
     3. Wikidata or OpenStreetMap opening-hours tags. OSM is subject to the same share-alike check as in section 4.2.
     4. Otherwise the app shows **"Check opening times before you go"**.
   - **Scheduling a stop with unknown hours:** the assembler may assume a cautious daytime window only to place it. It never shows that window. It also never puts such a stop first or last in the day, so a closed gate costs the least.
   - **Weekly closing days** (for example, a monument closed one day a week) are their own field with a source. Without one, the day is treated as unknown.
   - **Fares:** no per-trip fare is ever shown without a dated source. Each leg shows the travel mode and time, plus **"Fare: Not available"**.
     - The budget's local-transport line uses the **labelled daily-cost estimate** (owner answer 1, 2026-11-09), not per-trip fares.
     - Official fare tables (metro fares, published auto or taxi tariffs) can be added per city by the owner, with their link and date.
4. **Official monument entry fees: ASI first.**
   - **Tested 2026-11-09:**
     - `asi.nic.in` loads (HTTP 200, 9–13 s, an 8.4 MB page ×3).
     - A guessed `/entry-fee/` path just returned the same home page.
     - The home page links only to ticket booking at `asi.paygov.org.in`.
     - So the **official fee list's location is not found yet**. Part 2 finds the official notice or page and records its date.
   - **Not every monument is ASI's.** In Jaipur, Wikidata marks Jantar Mantar and Albert Hall Museum as **"State Protected Monument"** (tested in Part 1c), and City Palace is not a state site. So fees need a field for **which body set them**, and each state's archaeology department is a separate source.
   - **Per-country equivalents for later** (candidate bodies only; *not checked in this research*):

     | Country | Candidate official source to check |
     |---|---|
     | Nepal | Department of Archaeology; some heritage zones set their own fees |
     | Sri Lanka | Central Cultural Fund (Cultural Triangle sites); Department of Archaeology |
     | Thailand | Fine Arts Department (historical parks and national museums) |
     | Vietnam | Provincial authorities and site management boards (for example Hue and Hoi An) |
     | Portugal | The national body for museums and monuments |

5. **v1.1 idea: "Report a price"**, written down now so the Part 3 schema leaves room for it.
   - **How it works:** a signed-in user taps a price, opening hours or a fare and reports "changed", "closed" or "wrong". They can add the amount and currency they saw (stored as typed) and the date they saw it.
   - **Review:** reports go to an **owner review queue**. Nothing is published automatically.
   - **Once approved,** the value is shown as *"Reported by a traveller, <month year>, checked by VoyageHub"*. The original source stays in the history.
   - **Abuse guard:** one report per user, per item, per day. Part 2 sets the rate limits; Part 3 adds RLS.
   - **Why it helps:** the cities in section 11.3 with 0–2 dated prices are exactly where travellers' reports would fill gaps.

**Proposed PRODUCT.md wording (for the owner's approval; PRODUCT.md is not edited)**

| Where | Now | Proposed |
|---|---|---|
| Capabilities, first bullet | "Planner accepts only destinations in the VoyageHub catalogue (110 cities at launch); a missing city can be requested." | "Planner accepts only destinations in the VoyageHub catalogue. The first release covers the Indian cities that pass the catalogue readiness report; more cities, in India and then other countries, are added through the import pipeline. A missing city can be requested." |
| Users, "First market" | "…Indian cities must work perfectly; India is also where the app is first tested." | Add: "The launch catalogue is India only; the app and data model stay global from day one." |
| Capabilities, "AI content is labelled" | "…a booking-site search link…" | "…a **'Check on …' button** that opens the booking site in an in-app browser tab (Custom Tab). No embedded partner widgets in the app." |
| Capabilities, "Real data only" | (no rule on how plans are built) | Add: "Day plans are assembled from owner-checked day blocks made only of catalogue places. The AI may order, fit and describe them, but never adds a place." |
| Operating Context, v1.1 line | "Group trips … arrive in v1.1…" | Add: "'Report a price' (travellers flag a changed price, hours or fare for owner review) also arrives in v1.1." |

## 12. Sources (all read 2026-11-08 unless noted; Part 1c read 2026-11-09)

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

**Part 1b (section 9):**
- Hotels and hostels: [Booking.com Demand API prerequisites](https://developers.booking.com/demand/docs/getting-started/prerequisites), [Booking.com affiliate programme](https://www.booking.com/affiliate-program/v2/index.html), [Agoda affiliate API FAQ](https://developer.pps.agoda.com/docs/faq) (updated 4 Jun 2026), [Hostelworld partner solutions](https://partners.hostelworld.com/solutions), [Hostelworld affiliate terms PDF](https://partners.hostelworld.com/wp-content/uploads/2026/05/new-affiliate-tcs-1.pdf) (file dated 19 May 2026), [Travelpayouts: closure of Hotellook](https://support.travelpayouts.com/hc/en-us/articles/29534131568530-FAQ-on-the-closure-of-Hotellook) (could not reach, 403; date from search summary).
- Activities: [Viator affiliate programme](https://partnerresources.viator.com/travel-commerce/affiliate/), [Viator levels of access](https://partnerresources.viator.com/travel-commerce/levels-of-access/), [Viator technical guide](https://partnerresources.viator.com/travel-commerce/technical-guide/), [Viator attribution](https://partnerresources.viator.com/blog/attribution/), [Viator API docs](https://docs.viator.com/partner-api/affiliate/technical) (could not reach, 403), [GetYourGuide partner API spec](https://github.com/getyourguide/partner-api-spec), [GetYourGuide partner portal](https://partner.getyourguide.com/) and [Klook affiliate](https://affiliate.klook.com/) (both JavaScript-only).
- Flights: [Travelpayouts API docs](https://travelpayouts.github.io/slate/), [Travelpayouts home and FAQ](https://www.travelpayouts.com/en/), [Kiwi.com partnerships (30 May 2024)](https://media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/), [Skyscanner Travel API](https://www.partners.skyscanner.net/product/travel-api), [Duffel pricing](https://duffel.com/pricing).
- India transport: [data.gov.in timetable catalogue](https://www.data.gov.in/catalog/indian-railways-train-time-table), [data.gov.in APIs](https://www.data.gov.in/apis) and [GODL](https://www.data.gov.in/government-open-data-license-india) (all could not reach, 403), [Indian Railways](https://indianrailways.gov.in/), [Delhi Open Transit Data](https://otd.delhi.gov.in/) ([static data](https://otd.delhi.gov.in/data/static); [terms PDF](https://otd.delhi.gov.in/terms) not extracted), [Mobility Database](https://mobilitydatabase.org/) ([terms](https://mobilitydatabase.org/terms-and-conditions), [feeds CSV](https://files.mobilitydatabase.org/feeds_v2.csv), tested).
- Budgets: [World Bank ICP](https://www.worldbank.org/en/programs/icp), [ICP data](https://www.worldbank.org/en/programs/icp/data), [World Bank data licences](https://datacatalog.worldbank.org/public-licenses), [World Bank terms](https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets), [WDI price level API](https://api.worldbank.org/v2/country/IND/indicator/PA.NUS.GDP.PLI?format=json) and [ICP 2021 API](https://api.worldbank.org/v2/sources/90/series?format=json) (tested), [Eurostat PPPs](https://ec.europa.eu/eurostat/web/purchasing-power-parities), [Eurostat copyright](https://ec.europa.eu/eurostat/help/copyright-notice), [Numbeo API](https://www.numbeo.com/common/api.jsp), [Numbeo terms](https://www.numbeo.com/common/terms_of_use.jsp), [BudgetYourTrip](https://www.budgetyourtrip.com/) (could not reach, 403).
- Place details: [Google Maps pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [billing FAQ](https://developers.google.com/maps/billing-and-pricing/faq), [Places SKU details](https://developers.google.com/maps/billing-and-pricing/sku-details/places), [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies), [manage costs](https://developers.google.com/maps/billing-and-pricing/manage-costs); [Foursquare pricing](https://foursquare.com/pricing/), [Foursquare response fields](https://docs.foursquare.com/fsq-developers-places/reference/response-fields), [Foursquare usage guidelines](https://docs.foursquare.com/fsq-developers-places/reference/usage-guidelines) (12 Feb 2026), [FSQ OS Places access](https://docs.foursquare.com/data-products/docs/access-fsq-os-places) (31 Mar 2026); [Tripadvisor Content API overview](https://tripadvisor-content-api.readme.io/reference/overview), [FAQ](https://tripadvisor-content-api.readme.io/reference/faq), [display requirements](https://tripadvisor-content-api.readme.io/reference/display-requirements), [caching policy](https://tripadvisor-content-api.readme.io/reference/caching-policy); [Overture attribution](https://docs.overturemaps.org/attribution/), [Overture places guide](https://docs.overturemaps.org/guides/places/) (21 Oct 2026), [Overture STAC catalogue](https://stac.overturemaps.org/catalog.json) (tested).
- Extras: [Ticketmaster getting started](https://developer.ticketmaster.com/products-and-docs/apis/getting-started/), [Ticketmaster terms](https://developer.ticketmaster.com/support/terms-of-use/) (27 Jun 2023), [Ticketmaster International Discovery](https://developer.ticketmaster.com/products-and-docs/apis/international-discovery/v2/); [Passport Index dataset](https://github.com/ilyankou/passport-index-dataset) (tested), [successor dataset](https://github.com/imorte/passport-index-data); [GOV.UK reuse](https://www.gov.uk/help/reuse-govuk-content), [OGL v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), [GOV.UK Content API](https://content-api.publishing.service.gov.uk/) (tested); [Canada advisories](https://travel.gc.ca/travelling/advisories), [Canada advisories JSON](https://data.international.gc.ca/travel-voyage/index-alpha-eng.json) (tested), [OGL-Canada](https://open.canada.ca/en/open-government-licence-canada); [US advisories API](https://cadataapi.state.gov/) (tested); [US advisories page](https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html) and [Smartraveller](https://www.smartraveller.gov.au/) (both could not reach, 403); [Transitland pricing](https://www.transit.land/plans-pricing/), [Transitland terms](https://www.transit.land/terms) (9 May 2025); [Openverse terms](https://docs.openverse.org/terms_of_service.html), [Openverse throttling](https://docs.openverse.org/api/reference/authentication_and_throttling.html), [Openverse API](https://api.openverse.org/v1/images/) (tested); [Flickr API terms](https://www.flickr.com/services/api/tos/) (9 May 2018); [Unsplash licence](https://unsplash.com/license), [Unsplash API terms](https://unsplash.com/api-terms).
- AI: [Cerebras rate limits](https://inference-docs.cerebras.ai/support/rate-limits), [Cerebras pricing](https://www.cerebras.ai/pricing), [Cerebras structured outputs](https://inference-docs.cerebras.ai/capabilities/structured-outputs), [Cerebras privacy policy](https://www.cerebras.ai/privacy-policy); [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (20 Oct 2026), [limits](https://developers.cloudflare.com/workers-ai/platform/limits/), [data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/) (16 Oct 2026), [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/); [Mistral rate limits help](https://help.mistral.ai/en/articles/698531-why-am-i-hitting-api-rate-limits-and-how-do-i-increase-them) (12 Aug 2026), [Mistral training opt-out](https://help.mistral.ai/en/articles/455207-can-i-opt-out-of-my-input-or-output-data-being-used-for-training) (3 Sep 2026); [GitHub Models](https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models) (retired); [SambaNova rate limits](https://docs.sambanova.ai/docs/en/models/rate-limits); [Hugging Face Inference Providers pricing](https://huggingface.co/docs/inference-providers/pricing); [NVIDIA build](https://build.nvidia.com/), [NVIDIA API docs](https://docs.api.nvidia.com/); [OpenRouter limits](https://openrouter.ai/docs/api-reference/limits).

**Part 1c (section 11, read 2026-11-09):**
- Day-block methods: [TravelPlanner (ICML 2024)](https://proceedings.mlr.press/v235/xie24j.html), [TRIP-PAL (arXiv 2406.10196)](https://arxiv.org/abs/2406.10196), [ItiNera (arXiv 2402.07204)](https://arxiv.org/abs/2402.07204) ([EMNLP 2024 Industry](https://preview.aclanthology.org/fix-8040/2024.emnlp-industry.104), [code](https://github.com/YihongT/ITINERA)), [Google Trips announcement (19 Sep 2016)](https://blog.google/products/travel/see-more-plan-less-try-google-trips/), Gavalas et al. 2014 survey (DOI 10.1007/s10732-014-9242-5; abstract only, via search), Gunawan, Lau and Vansteenwegen 2016 (EJOR 255(2); via search).
- Routing: [FOSSGIS routing service](https://routing.openstreetmap.de/about.html) (tested, foot and car tables); [FOSSGIS terms](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) (could not reach, bot protection); [OSRM API usage policy](https://github.com/Project-OSRM/osrm-backend/wiki/API%20Usage%20Policy) (via search).
- Play and Android: [Google Play spam policy: Webviews and Affiliate Spam](https://support.google.com/googleplay/android-developer/answer/9899034?hl=en), [Chrome Custom Tabs](https://developer.chrome.com/docs/android/custom-tabs), [Android WebView guide](https://developer.android.com/develop/ui/views/layout/webapps/webview).
- Affiliates: [Booking.com on CJ](https://www.cj.com/en-gb/publisher/partners/booking.com), [Booking.com affiliate programme](https://www.booking.com/affiliate-program/v2/index.html) (no specifics); Travelpayouts offers for [Aviasales](https://www.travelpayouts.com/en/offers/aviasales-affiliate-program), [12Go](https://www.travelpayouts.com/en/offers/12go-affiliate-program), [Klook](https://travelpayouts.com/en/offers/klook-affiliate-program), [Hostelworld](https://travelpayouts.com/en/offers/hostelworld-affiliate-program), [Agoda](https://www.travelpayouts.com/en/offers/agoda-affiliate-program); Viator [affiliate](https://partnerresources.viator.com/travel-commerce/affiliate/), [widgets](https://partnerresources.viator.com/travel-content/widgets/), [levels of access](https://partnerresources.viator.com/travel-commerce/levels-of-access/) (dated 27 Sep 2021). Could not reach: [Agoda partners](https://partners.agoda.com/) and [FAQ](https://partners.agoda.com/en-us/faq.html) (JavaScript-only), [Klook affiliate](https://affiliate.klook.com/) (JavaScript-only), [12Go agent site](https://agent.12go.asia/) (HTTP 405). Secondary (search results only): [redBus via EarnKaro](https://earnkaro.com/blog/redbus-affiliate-program/), [ixigo on Cuelinks](https://www.cuelinks.com/campaigns/ixigo-affiliate-program), [ixigo on affi.io](https://affi.io/m/ixigo-cps-in).
- Link-pattern tests (3 runs each): booking.com, agoda.com, hostelworld.com, klook.com, viator.com, 12go.asia, aviasales.com, irctc.co.in, ixigo.com, redbus.in (results in section 11.2).
- Country scope (tested): Wikivoyage parse API for Jaipur, Varanasi, Kathmandu (+3 districts), Pokhara, Kandy, Chiang Mai, Hoi An, Lisbon (+6 districts); Wikidata `wbgetentities` (149 items); Commons `geosearch` (single runs) and `imageinfo`; [WDI price level](https://api.worldbank.org/v2/country/IND;NPL;LKA;THA;VNM;PRT/indicator/PA.NUS.GDP.PLI?format=json&date=2025); ICP 2021 series 1111000 and 9260000; [Frankfurter v2 currencies](https://api.frankfurter.dev/v2/currencies); Mobility Database feeds CSV and Passport Index CSV (downloaded 2026-11-08).

**Not verified anywhere in this document:**
- Part 1c: mobile-app or WebView placement rules for any affiliate programme; whether any widget shows live prices; Viator's commission % and rating display rules; Agoda, Klook and 12Go direct terms; FOSSGIS commercial-use terms; Viator coverage per country; whether Groq's strict mode enforces `enum`; block durations, travel buffers and token counts (estimates); whether the ixigo pattern shows results in a browser.
- Section 11.4: where ASI publishes its official fee list (only [asi.nic.in](https://asi.nic.in/) and its ticket link were tested, 2026-11-09); the per-country fee bodies; router licences and the ODbL status of a stored travel-time table.
- AI: JSON reliability and latency; Groq, Gemini, Cloudflare and other paid prices; Cloudflare's Neurons-to-tokens conversion; Mistral's free limits.
- Key-only APIs: none was called.
- Partners: Travelpayouts INR and mobile-app rules; Viator display rules and India coverage; GetYourGuide and Klook access; Agoda's display rules.
- Data: data.gov.in contents and licence; the ICP licence and next-cycle date; whether OGL-Canada covers the advisories feed; the US advisories' reuse status.
- Infrastructure: free egress for photo storage; GitHub project activity for Frankfurter, Open-Meteo and OpenFreeMap.
