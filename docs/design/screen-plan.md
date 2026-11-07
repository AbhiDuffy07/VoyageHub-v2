# VoyageHub v2 — screen plan

- **Date:** 2026-11-07 · **Status:** Approved by the owner, open questions answered 2026-11-07.
- **Inputs:** [`feature-inventory.md`](feature-inventory.md) (feature numbers `#n`), `CLAUDE.md`, the old-app audit (`VoyageHub_audit/audit-2026-11-05.md`, outside this repo), and the design references in `C:\Projects\AI_Travel_Pro\_design-references\` (ref `n` = the n-th file sorted by name).
- **Scope:** structure, flows, states and data needs. **Not** visual style (colours, type, the logo): that comes from the Impeccable theme step and `docs/DESIGN.md`. Refs below point at *layout and content patterns*, never at a look to copy.
- Only 9 reference images were checked by eye while writing this (9, 16, 17, 23, 26, 27, 31, 35, 38). The other ref numbers come from the feature inventory.

## 0. Decisions and definitions

**Owner decisions (2026-11-07)**

1. Bottom tabs: **Home · Explore · (+) Plan · Trips · Profile**.
2. The Planner accepts **only destinations in our catalogue** (110 cities at launch). A missing city shows "Not in VoyageHub yet: request it".
3. Planner dates are optional ("not sure yet: N days"). **Undated plans live in Trips › Saved**; dated ones in Upcoming, then Past.

**Proposals in this plan (approved with the plan, easy to change)**

- Every generated plan is **auto-saved** to Trips. A plan is never lost, and "just generated" and "saved trip" are the same screen (S19, feature #40).
- Detail screens open **full screen above the tab bar**; Back returns to where you came from. After sign-in, the app **resumes the action** you started (the old app jumped to Home and broke the back stack).
- Itinerary, budget, packing and (v1.1) people are **tabs inside one Trip detail screen**, not separate screens.

**Definitions used everywhere** (CLAUDE.md: one definition of "per day" and "per person")

- **Trip budget** = the total for all travellers for the whole trip.
- **Per person** = trip budget ÷ number of travellers. **Per day** = trip budget ÷ number of days.
- **Days** = calendar days including first and last (1st → 3rd = 3 days). The old app counted nights.
- **Money** = integer minor units + ISO currency code, exactly as the user typed it. Conversions to the home currency come from the backend with a dated rate, and the rate date is shown where it matters.
- **Real data only.** A value we don't have is shown as "Not available", never guessed. Map pins only for real coordinates. AI-written content always carries an "AI suggestion" tag.

**Source labels**

- **SB** = Supabase (database, auth, storage), read by the app directly under RLS.
- **BE** = our FastAPI backend (AI, caching, anything needing a secret key).
- **EXT** = an external API. Always called **through BE**, never from the app.

## 1. Navigation map

```text
Root stack
├─ S01 Onboarding (first launch only)
├─ Auth flow (modal): S02 Sign in → S03 Enter code
├─ Main tabs
│   ├─ Home      → S06 Home
│   ├─ Explore   → S07 Explore            (map mode v1.1)
│   ├─ (+) Plan  → opens S15 Planner full screen (the tab itself has no page)
│   ├─ Trips     → S32 My Trips
│   └─ Profile   → S33 Profile & settings
├─ Full-screen pushes (above the tabs, Back returns)
│   S11 Destination detail · S12 Photo gallery · S09 Collection · S10 Story
│   S18 Generating · S19 Trip detail · S21 Suggestions · S24 Spending insights
│   S34 Favourites · S05 Delete account · S37 Privacy & legal
│   v1.1: S14 Reviews · S29 Settle up · S30 Join trip · S38 Travel stats · S39 Visited map
│   Later: S31 Import · S40 Badges
├─ Bottom sheets
│   S04 Sign-in prompt · S08 Filters · S16 Destination picker · S17 Origin picker
│   S35 Currency picker · S13 Attraction · S20 Activity editor · S23 Expense editor
│   S26 Packing item · S27 Share · S36 Edit name · v1.1: S30 Invite, S14 Write/Report review
└─ S41 App error fallback (wraps everything)
```

**Typical flows**

- *Discover → plan:* Home → Destination detail → "Plan a trip here" → Planner (destination filled in) → Generating → Trip detail.
- *Plan from anywhere:* (+) → Planner → Generating → Trip detail.
- *During the trip:* Trips → Trip detail → Budget tab → add expense.

**What a signed-out user can reach:** Onboarding, Home, Explore, Destination detail, Photo gallery, Collection, Story, Attraction sheet, the Planner form (fill in only), Profile (sign-in card, theme, currency, Privacy & legal).

**What needs sign-in:** generating a plan, favouriting, My Trips content, Trip detail, expenses, packing, sharing a trip, "Add to a trip", reviews (v1.1), deleting the account. Tapping one opens **S04 Sign-in prompt**, which keeps the pending action (the filled Planner form, the heart you tapped) and finishes it after sign-in.

## 2. Screens

**Default states**, used unless a screen says otherwise:

- **Loading:** Skeleton in the final layout, never a lone full-screen spinner. Content already cached shows at once and refreshes quietly.
- **Error:** ErrorState with a plain message and Retry. Never raw error text (the old app showed `str(e)`).
- **Offline:** OfflineBanner. Cached data is shown read-only; actions that need the network are disabled with a reason ("You're offline").
- **Empty:** EmptyState with one helpful action.
- **Signed out:** see section 1.

Release tags: **v1** = first Play Store release · **v1.1** = built straight after · **Later** = needs more data or infra. A v1 screen can hold v1.1 sections; they're marked.

---

### Onboarding & account

#### S01 Onboarding · v1

- **Purpose:** explain in 3 swipes what VoyageHub does, then let people browse without an account.
- **Features:** 1, 3
- **Refs:** 17, 41, 1
- **Sections:** 3 full-photo slides (Discover places · AI day-by-day plans · Budget and packing in one place) with page dots and Skip → final slide buttons "Start exploring" (goes to Home signed out) and "Sign in" (goes to S02).
- **States:** shown on first launch only (flag kept on device). Photos are bundled in the app, so no loading, error or offline state. No 5-second forced splash (the old app had one).
- **Data:** device storage (seen flag). Bundled images.

#### S02 Sign in · v1

- **Purpose:** sign in or create an account in one place.
- **Features:** 2
- **Refs:** none in the set; follow DESIGN.md.
- **Sections:** brand mark → short line on why ("Save trips and generate plans") → email field + "Send code" → divider → "Continue with Google" (native account picker) → links to Privacy and Terms.
- **States:** sending (button loading) · invalid email (inline) · Google cancelled ("Sign-in cancelled", no silent failure) · Google or network error (message + retry) · offline (buttons disabled with a reason).
- **Data:** SB Auth: email OTP; native Google via `signInWithIdToken`.

#### S03 Enter code · v1

- **Purpose:** finish email sign-in.
- **Features:** 2
- **Refs:** none in the set.
- **Sections:** "We sent a code to {email}" + change email → 6-digit code input (paste supported) → Verify → "Resend code" with countdown.
- **States:** verifying · wrong code · expired code (offer resend) · too many attempts (wait time) · offline.
- **Data:** SB Auth `verifyOtp`. On success, return to the screen and action that asked for sign-in.

#### S04 Sign-in prompt (sheet) · v1

- **Purpose:** gate an action without losing the user's place.
- **Features:** 3
- **Refs:** none in the set.
- **Sections:** one-line reason tied to the action ("Sign in to save this plan") → "Sign in" (opens S02) → "Not now".
- **States:** none of its own.
- **Data:** holds the pending action in memory until sign-in finishes.

#### S05 Delete account · v1

- **Purpose:** in-app account deletion (Google Play requirement).
- **Features:** 4
- **Refs:** 40
- **Sections:** what gets deleted (trips, expenses, packing, favourites, profile; v1.1: trips you share are handed to another member or deleted) → what is kept and why (if anything) → confirm control (type DELETE, or re-verify with an email code) → "Delete my account" (destructive).
- **States:** deleting (progress, can't double-tap) · error (nothing deleted, retry) · offline (disabled) · success → signed-out Home with a confirmation toast.
- **Data:** BE endpoint (verifies the user's JWT, deletes data and the auth user with the service role key, which never reaches the app).

### Discover

#### S06 Home · v1

- **Purpose:** inspire and give a fast route to searching or planning.
- **Features:** 5, 6, 7, 8, 12, 13 · v1.1: 11
- **Refs:** 2, 13, 41
- **Sections:**
  1. Greeting (name if signed in, plain greeting if not) + search bar (tapping it opens Explore with the keyboard up).
  2. Category chips (beaches, mountains, cities, islands…), which open Explore filtered.
  3. Featured hero destination (owner-chosen).
  4. "Popular picks" carousel, curated by the owner (no usage data at launch). Prices are shown only with a named source and date.
  5. Themed collections row (#12).
  6. Destination stories row (#13).
  7. v1.1: "Inspired by you" (#11), based on favourites and past trips, hidden when there's not enough history.
- **States:** loading = skeleton rows · empty section = section hidden (no empty carousels) · error = whole-screen ErrorState only if the catalogue fails; one failed row hides that row · offline = last cached catalogue + banner · signed out = works; greeting without a name.
- **Data:** SB catalogue (destinations, collections, stories, featured flag). Photos via BE (source decided in data research).

#### S07 Explore · v1

- **Purpose:** find a destination by name, category or filter.
- **Features:** 9, 6 · v1.1: 10
- **Refs:** 20, 9, 19
- **Sections:** search field (debounced, searches our catalogue) → category chips → result count + sort + Filters button → results list (DestinationCard row: photo, city, country, best season, rating only if real, heart) → v1.1: List / Map toggle with pins for destinations (real coordinates only).
- **States:** loading = skeleton rows · no results = "No match for '{query}'" + "Request this destination" · error · offline = search cached catalogue locally, banner · signed out = works; heart opens S04.
- **Data:** SB catalogue (search over city, country, tags). v1.1 map: map provider (decided at the map stage).

#### S08 Filters (sheet) · v1

- **Purpose:** narrow Explore results.
- **Features:** 9
- **Refs:** 20
- **Sections:** category (multi) · continent · best season (month) · sort (A–Z, best season now, popular) → Reset · Show N results.
- **States:** live result count; zero results disables "Show" and says so.
- **Data:** same query as S07.

#### S09 Collection · v1

- **Purpose:** an owner-curated themed set ("Snow & Sun", "Foodie Paradise").
- **Features:** 12
- **Refs:** 26
- **Sections:** cover photo + title + short intro → destination grid (DestinationCard grid) → "Plan a trip" on each card through its detail page.
- **States:** default. A collection that was unpublished shows "This collection is no longer available".
- **Data:** SB `collections` (published only) + catalogue.

#### S10 Story · v1

- **Purpose:** an editorial read about one destination (Things to do, Food).
- **Features:** 13
- **Refs:** 35
- **Sections:** photo header + title (editorial serif allowed here only) → chapters (Things to do, Food, …) with photos and text → linked attractions (open S13) → sticky "Plan a trip here".
- **States:** default. Only owner-reviewed, published stories are shown. Text is AI-drafted and owner-reviewed in the Supabase dashboard (the "reviewed" status is required before publishing). Each story carries a small line: "Drafted with AI, reviewed by VoyageHub".
- **Data:** SB `stories` + catalogue.

#### S11 Destination detail · v1

- **Purpose:** everything about one destination, leading to "Plan a trip here".
- **Features:** 14, 15, 16, 17, 19 · v1.1: 18
- **Refs:** 8, 9, 17
- **Sections:**
  1. Immersive photo header (back, heart, share destination) → tap opens S12.
  2. Title: city, country.
  3. Key facts: best season · weather now · typical daily cost (only with a named source and date, otherwise not shown) · rating (hidden in v1; real community ratings arrive in v1.1).
  4. Tabs: **Overview** (description, Wikipedia summary with credit, story link if one exists) · **Attractions** (list; tap opens S13) · **Stay** and **Food** (areas, dish types and price bands, never named businesses stated as fact; each tagged "AI suggestion" with a booking-site search link) · **Map** (attractions with real coordinates; "N places have no location yet" when some are missing).
  5. v1.1: Reviews summary → S14.
  6. Sticky "Plan a trip here" → S15 with the destination filled in.
- **States:** loading = header skeleton + tab skeleton · weather failure = "Weather not available" only in that fact · Stay/Food error = message in that tab only · offline = cached catalogue data; Stay/Food/weather say "Needs internet" · signed out = heart opens S04.
- **Data:** SB catalogue · BE weather (EXT weather API) · BE photos (EXT, source decided in data research; credits always shown) · BE Wikipedia summary (EXT, keyless, cached) · BE AI suggestions (cached per destination + currency).

#### S12 Photo gallery · v1

- **Purpose:** look at the destination's photos full screen.
- **Features:** 14
- **Refs:** 17
- **Sections:** swipeable full-screen photos, counter "3 / 12", photographer credit + source link on each photo, close.
- **States:** a photo that fails to load shows a plain placeholder with "Photo unavailable" (no broken image, no stand-in photo of another place).
- **Data:** same photo list as S11.

#### S13 Attraction (sheet) · v1

- **Purpose:** details for one attraction, and adding it to a trip.
- **Features:** 17, 24
- **Refs:** 25, 21
- **Sections:** name + type + UNESCO tag → description → small map with its pin (only if it has coordinates; otherwise "Location not available") → "Add to a trip" (pick trip → pick day) → "Open in maps" (only with coordinates).
- **States:** signed out = "Add to a trip" opens S04 · no trips yet = "Plan a trip first" → S15.
- **Data:** SB catalogue; adding writes an `activity` (SB).

#### S14 Reviews · v1.1

- **Purpose:** community reviews from signed-in VoyageHub users (there's no licensed free review API).
- **Features:** 18
- **Refs:** 9, 17
- **Sections:** average + count (only from our own reviews) → list (name, date, rating, text, "Report") → "Write a review" sheet (rating, text, rules link) → "Report" sheet (reason).
- **States:** no reviews = "No reviews yet. Be the first." · hidden by moderation = removed from the list; the author sees "Under review" · signed out = can read, writing opens S04 · offline = cached, writing disabled.
- **Data:** SB `reviews`, `review_reports`. Moderation by the owner in the Supabase dashboard (no admin screen in the app). Play user-generated-content rules: report + block needed.

### Plan

#### S15 Planner · v1

- **Purpose:** collect what the AI needs to plan a trip.
- **Features:** 20
- **Refs:** none in the set; follow DESIGN.md.
- **Sections:**
  1. Destination: field opens S16 (our catalogue only); filled in when coming from S11 or S10.
  2. From (origin): field opens S17; used for flights (#26). Optional.
  3. Dates: date range, or "Not sure yet" + number of days (→ Trips › Saved).
  4. Travellers: one count (stepper, no adults/children split).
  5. Budget: amount + currency (S35), defaulting to the home currency; a live "≈ {per person per day}" line using the definitions in section 0.
  6. Interests: chips (culture, food, nature, nightlife, shopping, adventure, relaxing…).
  7. "Generate plan".
- **States:** validation inline before Generate (destination required; 1–14 days; budget > 0); a low budget gives a warning, not a block, and never skips the other checks (old bug) · signed out = Generate opens S04 and keeps the form · offline = Generate disabled with a reason · form kept if the user leaves and comes back.
- **Data:** SB catalogue (destination), static origin list, profile home currency (SB).

#### S16 Destination picker (sheet) · v1

- **Purpose:** choose a destination from our catalogue.
- **Features:** 20
- **Refs:** 20
- **Sections:** search field (debounced) → recent and favourite destinations → results → no match: "Not in VoyageHub yet" + "Request it".
- **States:** default. Request sends a row to SB (`destination_requests`) or, if signed out, asks for sign-in.
- **Data:** SB catalogue.

#### S17 Origin picker (sheet) · v1

- **Purpose:** choose where the trip starts, for flight prices.
- **Features:** 20, 26
- **Refs:** none in the set.
- **Sections:** search field → "Use my home city" (if set) → results (city + main airport code).
- **States:** default. No per-keystroke Nominatim calls (the old app broke its usage policy).
- **Data:** static city/airport list (bundled or from SB). No device location needed in v1.

#### S18 Generating · v1

- **Purpose:** wait for the AI plan honestly, then open it.
- **Features:** 21
- **Refs:** 39, 43
- **Sections:** destination photo + "Planning {N} days in {city}" → real progress stages from BE where available (otherwise one honest indeterminate indicator; no fake step ticks) → Cancel.
- **States:** success → S19 (plan already saved) · timeout (clear limit, for example 60 s) → "This is taking too long" + Try again · AI or validation failure → "We couldn't build this plan" + Try again (one request per tap, no retry storm) · daily limit reached → "You've reached today's plan limit" (rate limit per user) · offline mid-way → message; the plan is not lost if BE finished.
- **Data:** BE `generate itinerary` (LLM via the provider module; validated JSON; budget per category). The backend validates and saves the plan; the app only opens the saved trip.

### Trip

#### S19 Trip detail · v1

- **Purpose:** the one view of a trip, used right after generation and every time after (#40).
- **Features:** 21, 22, 24, 25, 26, 29, 31, 40 · v1.1: 23, 27, 28
- **Refs:** 16, 30, 24
- **Sections:**
  1. Header: cover photo, title, dates or "{N} days · dates not set", travellers, "Available offline" tick, Share (S27), menu (rename, set or change dates, delete with undo).
  2. Tabs: **Plan · Budget (S22) · Packing (S25)** · v1.1 **People (S28)**.
  3. **Plan tab:**
     - map of the selected day: numbered stops in order + route line; only stops with real coordinates (#22); "2 stops have no location" note when needed;
     - day selector (Day 1, Day 2… with date if set);
     - v1.1: weather strip for trip days (#28), only when dates are set and within the forecast range;
     - v1.1: hotel check-in / check-out card (#27);
     - timeline: time slot, title, type icon, short note, estimated cost (MoneyText), AI or user tag; tap opens S20 or S13;
     - v1.1: travel time between stops, walk / drive (#23);
     - "Getting there" flight card: "from ₹X" with fetch date + "Check flights" link out (#26); hidden when there's no real price (source decided in data research);
     - suggestions row: Stay · Food · Activities · Transport → S21 (#25);
     - **Edit mode** (#24): drag to reorder within or across days, remove with undo, "Add activity" (S20).
- **States:** loading = header + timeline skeleton · error = ErrorState · offline (#31) = whole trip readable from the device cache, edit, share-link and regenerate disabled with a reason · trip deleted elsewhere = "This trip no longer exists" → back to Trips · signed out = not reachable (S04) · v1.1 viewer role = no edit controls.
- **Data:** SB trip, days, activities (+ device cache for offline) · BE flight price (EXT, cached) · map provider (decided at the map stage) · v1.1 BE weather, BE travel times.

#### S20 Activity editor (sheet) · v1

- **Purpose:** add or change one stop in the plan.
- **Features:** 24
- **Refs:** 12, 23, 29
- **Sections:** title → place (search this destination's attractions, which gives a pin, or free text, which gives no pin) → day + time → note → estimated cost (amount + currency, optional) → Save · Delete (when editing).
- **States:** validation (title required) · saving · error (keeps what you typed) · offline = disabled (v1 is read-only offline).
- **Data:** SB `activities`; catalogue for the place search.

#### S21 Suggestions · v1

- **Purpose:** places to stay, eat, do and ways to get around, each linking out to a booking site. One screen replaces the old app's 4 copy-paste screens.
- **Features:** 25
- **Refs:** 2, 12, 19
- **Sections:** segmented Stay · Food · Activities · Transport → price-band filter (budget / mid / premium, values matching the AI schema exactly; the old filters never matched) → cards: name or area, short why, price band in the trip's currency, "AI suggestion" tag, ExternalLinkButton ("Search on Booking.com", shows the site) → footer: "Prices are estimates. Check on the booking site."
- **States:** loading = card skeletons · error per segment · offline = cached suggestions if fetched before, links disabled · empty = "No suggestions for this budget" + change filter.
- **Data:** BE AI suggestions (cache key: destination, dates or days, travellers, budget, currency, interests, category). Links built from known site URL patterns; never open AI-made URLs (old bug).

#### S22 Budget tab · v1

- **Purpose:** planned vs spent, in the right currency.
- **Features:** 34, 35, 36, 37 · v1.1: 38
- **Refs:** 31, 27, 22
- **Sections:**
  1. Spent vs budget: big "spent" number, progress bar, "of {budget}" (#36). Over budget is shown clearly, not hidden.
  2. Planned breakdown by category: stay, food, activities, transport, flights (#34), from the plan, in the trip currency.
  3. Expense list grouped by category or by date (toggle); each row: title, category, date, amount as typed + home-currency value beneath when different (#37); v1.1 avatar of who paid.
  4. "Insights" → S24.
  5. v1.1: "Who owes whom" → S29 (#38).
  6. Add expense button → S23.
- **States:** no expenses = EmptyState "Track what you spend" + Add · conversion unavailable = shows the typed amount only + "Conversion not available" · offline = read-only, add disabled.
- **Data:** SB trip budget, planned categories, expenses · BE FX rates (dated; EXT source via BE).

#### S23 Expense editor (sheet) · v1

- **Purpose:** add or edit one expense.
- **Features:** 35, 37
- **Refs:** 27, 31
- **Sections:** amount + currency (default: the destination's currency, one tap to change) → title → category → date (defaults to today, limited to trip dates if set) → note → v1.1: paid by + split between → Save · Delete.
- **States:** validation (amount > 0, currency set) · saving · error keeps input · offline disabled.
- **Data:** SB `expenses` (minor units + typed currency).

#### S24 Spending insights · v1

- **Purpose:** see where the money went.
- **Features:** 36
- **Refs:** 27, 22
- **Sections:** toggle By category / By day → bar chart → totals list → "Converted to {home currency} with rates from {date}".
- **States:** fewer than 1 expense = EmptyState · mixed currencies without rates = chart in typed currencies per group + note.
- **Data:** SB expenses · BE FX rates.

#### S25 Packing tab · v1

- **Purpose:** an AI-suggested packing list you can edit and tick off.
- **Features:** 30
- **Refs:** 31
- **Sections:** progress "12 / 30 packed" → groups (Documents, Clothes, Toiletries, Gear…) with checkbox rows → add item (S26) → "Refresh suggestions" (adds new AI items, never removes your own or ticked ones).
- **States:** first open with no list = generates suggestions (skeleton) · AI failure = empty list + "Add your own" + Retry · offline = list readable; ticking and adding disabled with a reason, because v1 is read-only offline (#31).
- **Data:** SB `packing_items` · BE AI packing suggestions (inputs: destination, season or dates, days, activities, travellers).

#### S26 Packing item (sheet) · v1

- **Purpose:** add or edit one packing item.
- **Features:** 30
- **Refs:** 31
- **Sections:** label → group → quantity → Save · Delete.
- **States:** validation (label required) · offline disabled.
- **Data:** SB `packing_items`.

#### S27 Share (sheet) · v1

- **Purpose:** share a trip outside the app.
- **Features:** 29
- **Refs:** 11, 23
- **Sections:** preview of the share image (cover, title, days, top stops) → "Share as image" · "Share as text" (amounts in the trip currency, not a hard-coded `$`) · no share link in v1 (links come when the website has share pages).
- **States:** image rendering · system share sheet cancelled = nothing happens (fine).
- **Data:** trip data already loaded; image rendered on device.

#### S28 People tab · v1.1

- **Purpose:** see and manage who's on a group trip.
- **Features:** 33
- **Refs:** 11, 31
- **Sections:** member list (avatar, name, role, "you") → Invite (S30) → owner can change roles or remove → "Leave trip" (non-owners).
- **States:** only you = "Plan together: invite friends" · pending invites listed with "Cancel" · offline read-only.
- **Data:** SB `trip_members`, `trip_invites`.

#### S29 Settle up · v1.1

- **Purpose:** who owes whom on a group trip.
- **Features:** 38
- **Refs:** 27, 31
- **Sections:** your balance → simplified "A pays B ₹X" list → "Mark as settled" → history.
- **States:** all settled = "Everyone's even" · mixed currencies = balances in the trip currency with the rate date.
- **Data:** SB expenses, expense shares, settlements · BE FX rates.

#### S30 Invite (sheet) + Join trip · v1.1

- **Purpose:** bring people into a trip.
- **Features:** 33
- **Refs:** 11
- **Sections:** *Invite sheet:* role picker → "Copy invite link" / share. *Join trip screen* (from the link): trip cover, title, who invited you, role → Join / Decline.
- **States:** expired or used link = "This invite has expired" · signed out = S04 first, then back here · already a member = opens the trip.
- **Data:** SB `trip_invites` (token, role, expiry), BE to accept safely (token check).

#### S31 Import from TikTok / Instagram · Later

- **Purpose:** turn a saved video's places into trip stops.
- **Features:** 32
- **Refs:** 30, 38
- **Sections:** paste link (or share into VoyageHub) → found places with matches to our catalogue → pick day → add.
- **States:** no places found · place not in catalogue (added as a custom stop, no pin).
- **Data:** BE (needs research into allowed APIs before planning further).

### Trips & profile

#### S32 My Trips · v1

- **Purpose:** all your trips in one place.
- **Features:** 39, 31
- **Refs:** 3, 11, 38
- **Sections:** title + (+) new plan → tabs **Upcoming · Past · Saved** (Saved = no dates) → TripCard list (cover, title, dates or "{N} days", travellers, budget in its typed currency, "Available offline" tick; v1.1 member avatars) → swipe or menu: delete with undo.
- **States:** loading = card skeletons · empty per tab ("No upcoming trips" + Plan a trip; Past: "Trips you've finished show here") · error = ErrorState (never shown as "no trips", old bug) · offline = cached trips · signed out = EmptyState "Sign in to see your trips" + Sign in.
- **Data:** SB trips (user's memberships) + device cache.

#### S33 Profile & settings · v1

- **Purpose:** your account, preferences and legal in one screen.
- **Features:** 44, 41 · v1.1: 42 · Later: 45
- **Refs:** 40, 4, 13
- **Sections:**
  1. Account card: name (edit → S36), email. Signed out: "Sign in" card instead.
  2. v1.1: travel stats strip → S38; visited map → S39. Later: badges → S40.
  3. Favourites → S34.
  4. Preferences: home currency (S35) · theme: System / Light / Dark. (No notifications toggle in v1: nothing sends notifications until v1.1.)
  5. Privacy & legal → S37.
  6. Sign out · Delete account → S05.
- **States:** signed out = account rows hidden; theme, currency and legal still work (kept on device) · offline = changes that need SB disabled.
- **Data:** SB `profiles` · device storage for theme (applied before first paint, no light flash).

#### S34 Favourites · v1

- **Purpose:** destinations you hearted.
- **Features:** 41, 19
- **Refs:** 26
- **Sections:** grid of DestinationCards → tap opens S11 → heart removes with Undo toast.
- **States:** empty = "Tap the heart on any destination to keep it here" + Explore · offline = cached, removing disabled.
- **Data:** SB `favourites` + catalogue.

#### S35 Currency picker (sheet) · v1

- **Purpose:** the one currency picker used everywhere (the old app had 2 copies).
- **Features:** 44, 20, 35
- **Refs:** 31
- **Sections:** search → suggested (home currency, destination currency) → full list (code, name, symbol).
- **States:** none.
- **Data:** static ISO 4217 list.

#### S36 Edit name (sheet) · v1

- **Purpose:** change your display name.
- **Features:** 44
- **Refs:** 40
- **Sections:** name field → Save.
- **States:** validation (1–50 characters) · saving · error · offline disabled.
- **Data:** SB `profiles`.

#### S37 Privacy & legal · v1

- **Purpose:** policies and credits required for the store and for data sources.
- **Features:** 44
- **Refs:** 40
- **Sections:** privacy policy (link) · terms (link) · how to delete your account (in app, plus a link to the account-deletion page) · all three links point to the VoyageHub static site on Cloudflare Pages; Google Play requires the privacy policy URL and a web deletion page, both hosted there · data sources and attributions (map tiles, photos, Wikipedia, weather, FX) · open-source licences · app version.
- **States:** links need internet (offline note).
- **Data:** static.

#### S38 Travel stats · v1.1

- **Purpose:** a personal summary of travel.
- **Features:** 42
- **Refs:** 4, 13
- **Sections:** trips taken · countries · days travelled · (counted from Past trips only, with the rule stated).
- **States:** no past trips = "Your stats start after your first trip".
- **Data:** SB trips (computed).

#### S39 Visited map · v1.1

- **Purpose:** a world map filled in with countries you've been to.
- **Features:** 43
- **Refs:** 4, 26, 28
- **Sections:** world map with visited countries filled → count → "Add a country" (manual) → list.
- **States:** empty = prompt to add · offline = cached view.
- **Data:** SB `visited_countries` (from past trips + manual) · map provider or a bundled world shape file (decided at the map stage).

#### S40 Badges / levels · Later

- **Purpose:** light rewards for travelling.
- **Features:** 45
- **Refs:** 13
- **Sections:** to plan when it's scheduled.
- **States:** —
- **Data:** —

#### S41 App error fallback · v1

- **Purpose:** catch a crash instead of a white screen.
- **Features:** — (quality)
- **Refs:** none.
- **Sections:** "Something went wrong" → Restart app. Error details go to logs, not to the screen.
- **States:** —
- **Data:** none (crash reporting choice is a later decision).

## 3. Shared components (build once, before screens)

Every screen above is assembled from these. All take values only from theme tokens.

| Group | Components | Used by (examples) |
|---|---|---|
| Layout | **Screen** (safe areas, edge-to-edge, status bar follows theme) · **Header** (standard; transparent over a photo) · **TabBar** (centre Plan button) · **SegmentedTabs** · **BottomSheet** · **Section** (title + "See all") | all |
| Actions | **Button** (primary, secondary, ghost, destructive; loading and disabled-with-reason) · **IconButton** · **ExternalLinkButton** (shows the destination site) · **ConfirmDialog** | all |
| Input | **TextField** · **SearchField** (debounced) · **Chip** (filter, category, interest) · **NumberStepper** · **DateRangeField** (+ "Not sure yet: N days") · **CurrencyPicker** · **CheckboxRow** · **CodeInput** (S03) | S02, S03, S07, S15, S20, S23, S25 |
| Content | **Card** · **DestinationCard** (hero, carousel, grid, row) · **TripCard** · **CollectionCard** · **StoryCard** · **PhotoHeader** + **Gallery** · **KeyFacts** · **TimelineItem** · **DaySelector** · **ListRow** (icon, label, value, chevron or switch) · **Avatar** (v1.1) · **Tag** (AI suggestion, UNESCO, Offline) | S06–S13, S19, S32–S34 |
| Map | **MapView** wrapper: numbered pins, route line, real coordinates only, attribution, "N places have no location" note | S11, S13, S19, v1.1 S07, S39 |
| Money and charts | **MoneyText** (the only place money is formatted; minor units + currency; optional home-currency line) · **ProgressBar** · **BreakdownBar** · **BarChart** | S15, S19, S21–S24, S29, S32 |
| Feedback and states | **Skeleton** (variants per card and row type) · **EmptyState** · **ErrorState** · **OfflineBanner** · **Toast** (with Undo) · **SignInPrompt** | all |

## 4. Data needs per entity (outline only; schema comes later as reviewed migrations)

| Entity | Fields it needs (outline) | Source | Release |
|---|---|---|---|
| **profile** | user, display name, home currency (theme also on device; notification settings are added in v1.1) | SB | v1 |
| **destination** (catalogue) | city, country, continent, **category tags** (new), description, best season, coordinates, photos with credits, typical daily cost **with source and date** (optional), featured / popular order | SB, public read-only | v1 |
| **attraction** (catalogue) | destination, name, type, description, UNESCO flag, coordinates (**may be empty → no pin**) | SB, public read-only | v1 |
| **trip** | owner, destination, origin (optional), start / end date (optional) + number of days, travellers, budget (minor units + typed currency), interests, planned budget per category, AI info (model, prompt version, generated at), cover photo, created / updated, version | SB | v1 |
| **day** | trip, day number, date (optional), title | SB | v1 |
| **activity** | trip, day, position, time slot, title, type, attraction link **or** custom place text, estimated cost (minor + currency, optional), note, source (AI / user), created_by, updated_at | SB | v1 |
| **expense** | trip, title, amount (minor) + typed currency, category, date, note, created_by, **paid_by** (defaults to creator; UI in v1.1) | SB; home-currency value from BE dated rates | v1 |
| **packing item** | trip, label, group, quantity, packed, source (AI / user), position, created_by | SB | v1 |
| **favourite** | user, destination (unique pair), created at | SB | v1 |
| **collection** (editorial) | title, intro, cover, ordered destinations, status (draft / reviewed / published) | SB | v1 |
| **story** (editorial) | destination, title, chapters (heading, text, photos), status (draft / reviewed / published), AI-drafted flag, reviewed by and when | SB | v1 |
| **member** | trip, user, role (owner / editor / viewer), status (invited / active / left), invited_by, joined_at | SB | **table in v1** (owner row only); UI v1.1 |
| destination request | user, requested city text, created at | SB | v1 |
| invite | trip, token, role, expiry, created_by, used_by | SB + BE | v1.1 |
| expense share / settlement | expense, member, share amount; settlements between members | SB | v1.1 |
| review / report | destination, user, rating, text, status; report reason, reporter | SB | v1.1 |
| visited country | user, country code, source (trip / manual) | SB | v1.1 |
| BE caches | flight quotes (origin, destination, month, price minor + currency, fetched at, source) · FX rates (date, base, quote, rate) · weather · AI results (**key includes every input**) | BE | v1 |

**What v1 must prepare so group trips (v1.1) add code, not rework**

1. The **member** table exists from day one, and creating a trip also creates the creator's "owner" member row.
2. Access rules (RLS) on trip, day, activity, expense and packing item check **"I am a member of this trip"**, not "trip.user_id = me". v1.1 then only adds member rows and role checks.
3. Every shared row records **created_by** (and updated_at), so "who added this" works later without backfilling.
4. Expenses carry **paid_by** now. Splits and settlements arrive later as new tables; old rows stay valid.
5. **updated_at / version** on trips and activities, for detecting edit conflicts (also needed for offline editing later, #31).
6. Activity **position** allows inserting between two stops without renumbering the day (safe for two editors).
7. Screens keep room for an **avatar** on expense and activity rows, and edit controls ask "can this role edit?" (in v1 the answer is always yes for the owner).

**Offline (#31, read-only in v1):** the device keeps a copy of trips, days, activities, expenses and packing items for trips the user has opened (scope: every trip opened, plus all upcoming trips). Writes always need the network in v1.

**Notes for the schema and API stages**

- **A trip never exists without an owner:** the owner `member` row is created in the same transaction as the trip.
- **The backend validates and saves generated plans (S18), not the app.** The app only reads and edits saved trips.

## 5. Owner answers (2026-11-07)

The owner answered every question. Questions 1, 2 and 3 are decided only as far as the approach; the final pick happens at the stage named in each answer.

1. **Map provider** (#10, #17, #22, #43). Decided at the map stage, after checking current pricing and terms. Target: free, and no key in the app.
2. **Flight prices** (#26). Hide the card when there is no real price. The source is picked in data research (Travelpayouts first).
3. **Photos** (#14). The source is picked in data research. Credits are always shown (S12).
4. **"Popular" (#8) and "typical daily cost" (#15).** "Popular picks", curated by the owner. A daily cost is shown only with a named source and date, otherwise not shown.
5. **Category tags** (#6). AI-drafted, owner-reviewed.
6. **Stay / Food suggestions** (#16, #25). Areas, dish types and price bands with a booking-site search link, labelled "AI suggestion". Never named businesses stated as fact.
7. **Old dataset ratings.** Hidden. Ratings come back with v1.1 community reviews.
8. **Notifications** (#44). No toggle in v1 (no Firebase Cloud Messaging).
9. **Share link** (#29). Text + image in v1; links when the website exists.
10. **Website and account deletion.** A tiny free static site on Cloudflare Pages hosts the privacy policy, the terms and the account-deletion page. It is needed before the Play Store: Google Play requires a privacy policy URL and a web way to request account deletion, both on this site.
11. **The "every table has user_id" rule.** The rule becomes "every user-owned table has `user_id`". Shared trip rows (activity, expense, packing item) use `created_by` + membership. Catalogue tables (destination, attraction, collection, story) are public read-only. The CLAUDE.md change happens at the schema stage, with the owner's approval.
12. **Editorial review.** Stories, collections, tags and review moderation are done by the owner in the Supabase dashboard for v1 (no admin screen in the app): yes.
13. **Travellers.** One count.
14. **Offline scope** (#31). Every trip opened, plus all upcoming trips.
15. **Default expense currency.** The destination's currency, with one tap to change.
16. **Trip length limit.** 14 days.

## 6. Feature coverage

Every feature in the inventory maps to at least one screen.

| # | Screen(s) | # | Screen(s) | # | Screen(s) |
|---|---|---|---|---|---|
| 1 | S01 | 16 | S11 | 31 | S19, S32 |
| 2 | S02, S03 | 17 | S11, S13 | 32 | S31 |
| 3 | S01, S04 | 18 | S14 | 33 | S28, S30 |
| 4 | S05 | 19 | S11, S34 | 34 | S22 |
| 5 | S06 | 20 | S15, S16, S17, S35 | 35 | S22, S23, S35 |
| 6 | S06, S07 | 21 | S18, S19 | 36 | S22, S24 |
| 7 | S06 | 22 | S19 | 37 | S22, S23 |
| 8 | S06 | 23 | S19 | 38 | S22, S29 |
| 9 | S07, S08 | 24 | S13, S19, S20 | 39 | S32 |
| 10 | S07 | 25 | S19, S21 | 40 | S19 |
| 11 | S06 | 26 | S17, S19 | 41 | S33, S34 |
| 12 | S06, S09 | 27 | S19 | 42 | S33, S38 |
| 13 | S06, S10 | 28 | S19 | 43 | S39 |
| 14 | S11, S12 | 29 | S19, S27 | 44 | S33, S35, S36, S37 |
| 15 | S11 | 30 | S25, S26 | 45 | S33, S40 |

## 7. Next steps (not part of this document's approval)

1. Decide the items still pending: map provider (map stage), flight and photo sources (data research), the CLAUDE.md "user-owned table" rule change (schema stage, with owner approval), and set up the Cloudflare Pages site before the Play Store.
2. Impeccable `init` → `PRODUCT.md`, then the theme step → `docs/DESIGN.md` (2–3 options to pick from).
3. Schema as migration files, based on section 4, reviewed before anything is applied.
