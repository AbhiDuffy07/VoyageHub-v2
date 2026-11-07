# VoyageHub v2 — feature inventory (v2 draft, 2026-11-07, after owner feedback)

Sources: the old app (audit 2026-11-05), the owner's new requirements, and the 50 design references in `VH_Design_Ref.zip`.
Reference images live OUTSIDE the repo at `C:\Projects\AI_Travel_Pro\_design-references\` (unzipped). `#n` = the n-th file when sorted by name (`#1` = `Screenshot 2026-11-01 175052.png` … `#50` = `Screenshot 2026-11-01 225155.png`).
Near-duplicates (re-crops of the same shot): #5≈#4, #46≈#4, #44≈#2, #45≈#3, #47≈#6, #48≈#7, #49≈#8, #50≈#9, #36≈#22, #14≈#13, #37≈#16, #34≈#20, #42≈#35 → about 38 distinct designs.

Release labels (owner feedback applied 2026-11-07):
The whole list is the FINAL app. All features are designed now (screens + database), so later releases add code, not rework. v1.1 is built straight after v1 ships.
**v1** = first Play Store release · **v1.1** = built straight after v1 · **Later** = needs more data/infra.
Rule: features come from ALL references; the LOOK is one design system (see "Style direction").

## 1. Onboarding & account
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 1 | 3-slide photo onboarding (what VoyageHub does) | 1, 2, 17, 18, 32, 41 | splash video only | v1 |
| 2 | Sign in: email code + native Google | — | yes (Google broken) | v1 |
| 3 | Browse without account; sign in only to save/generate | — | partly | v1 |
| 4 | Account deletion in app (Google Play requirement) | — | no | v1 |

## 2. Home & discover
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 5 | Greeting + search bar | 2, 9, 13, 19, 33, 41 | yes | v1 |
| 6 | Category chips (beaches, mountains, cities, islands…) | 2, 9, 13, 19, 20, 41 | continents only | v1 |
| 7 | Featured hero destination card | 8, 13, 17 | yes | v1 |
| 8 | Trending / popular carousels (real data, real prices) | 13, 20, 33 | yes ("from ₹0" bug) | v1 |
| 9 | Search results list with filters and ratings | 20, 9 | basic | v1 |
| 10 | Explore nearby on a map with pins | 9, 11, 19, 21 | no | v1.1 |
| 11 | "Inspired by you" personal recommendations | 17, 28 | fake ML label | v1.1 |
| 12 | Themed collections (Snow & Sun, Foodie Paradise…) | 26 | no | v1 |
| 13 | Editorial destination stories (Things to do, Food chapters) — AI-drafted, owner-reviewed text | 35 | no | v1 |

## 3. Destination detail
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 14 | Immersive photo header + gallery (correct photos) | 2, 8, 9, 17, 19, 41 | wrong/blank photos | v1 |
| 15 | Key facts: best season, weather now, rating, typical daily cost | 8, 16 | partly | v1 |
| 16 | Tabs: Overview · Attractions · Stay · Food · Map | 9, 19, 25 | separate screens | v1 |
| 17 | Attractions list + map with real coordinates only | 25, 21 | random pins | v1 |
| 18 | Real reviews: VoyageHub community reviews (signed-in users, report button, moderation); no licensed free review API exists | 9, 17 | fake reviews | v1.1 |
| 19 | Favourite / save destination | most | yes | v1 |

## 4. Trip planning (AI)
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 20 | Planner: destination, from, dates, travellers, budget + currency, interests | — | yes (buggy) | v1 |
| 21 | AI itinerary as a day-by-day timeline with time slots | 3, 10, 12, 15, 16, 30 | yes (repeats) | v1 |
| 22 | Day selector + map with numbered stops and route per day | 16, 21, 23, 24, 29, 30 | basic map | v1 |
| 23 | Travel time between stops (walk/drive) | 16, 24 | no | v1.1 |
| 24 | Edit itinerary: add custom activity, remove, reorder | 12, 23, 29 | no | v1 |
| 25 | Stay / food / activities / transport suggestions with booking links (link out) | 2, 9, 12, 16, 19 | yes | v1 |
| 26 | Flight prices (cached, "from ₹X") with link to book | 3, 11, 31 | no | v1 |
| 27 | Hotel check-in/out card in the plan | 16 | no | v1.1 |
| 28 | Weather forecast for trip days | 16 | no | v1.1 |
| 29 | Share trip (link / text / image) | 11, 23 | text only | v1 |
| 30 | Packing list (AI-suggested from destination, season and activities; editable) | 31 | no | v1 |
| 31 | Offline access to saved trips: read-only in v1; offline editing + sync later | 23 | no | v1 (read-only) |
| 32 | Import places from TikTok / Instagram links | 30, 38 | no | Later |
| 33 | Group trips with collaborators (invites, roles, shared editing) — data model prepared in v1 | 11, 31 | no | v1.1 |

## 5. Budget & money
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 34 | Planned budget breakdown (stay, food, activities, transport, flights) — correct currency | 16, 22, 27 | yes (wrong) | v1 |
| 35 | Expense tracker: add what you spent, by category | 27, 31 | no | v1 |
| 36 | Spent vs budget progress + insights chart | 22, 31 | no | v1 |
| 37 | Multi-currency: original + home currency side by side | 31 | no | v1 |
| 38 | Split costs / who owes whom (with group trips) | 27, 31 | no | v1.1 |

## 6. My trips & profile
| # | Feature | Refs | Old app? | Release |
|---|---|---|---|---|
| 39 | My Trips with Upcoming / Past / Saved tabs | 3, 11, 38 | yes | v1 |
| 40 | Trip detail = same view as the generated plan (one design) | — | two different views | v1 |
| 41 | Favourites list | 26 | yes | v1 |
| 42 | Travel stats (trips, countries, days travelled) | 4, 13 | no | v1.1 |
| 43 | Visited-countries map ("scratch map") | 4, 26, 28 | no | v1.1 |
| 44 | Profile & settings: currency, theme (system/light/dark), notifications, privacy, delete account | 40 | partly | v1 |
| 45 | Badges / levels | 13 | no | Later |

## Style direction (proposal, decided in the theme step)
One design system that borrows the best of each reference family instead of mixing them screen by screen:
- **Base look — photo-first and calm** (2, 8, 17, 19, 41): big real photos, white space, rounded cards, one strong accent colour.
- **Dark mode = the premium variant** (13, 31): the same layout and tokens, dark surfaces.
- **Map + timeline pattern for itineraries** (16, 21, 24, 30).
- **Budget visuals** (16, 22, 31): clean category bars and a progress bar.
- **Illustrations only for onboarding and empty states** (7, 39, 43), never mixed into content screens.
- **Editorial serif only for destination story headings, if used** (35).
Impeccable will produce 2–3 concrete theme options from this direction for the owner to pick.
