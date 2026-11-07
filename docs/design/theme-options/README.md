# VoyageHub theme options

- **Date:** 2026-11-07 · **Status:** **Owner picked A · Boarding Pass** (2026-11-07). [`docs/DESIGN.md`](../../DESIGN.md) is written from Option A and is now the design system; where this README and DESIGN.md differ, DESIGN.md wins. B and C stay documented as the options not taken.
- **Inputs:** [`PRODUCT.md`](../../../PRODUCT.md), [`feature-inventory.md`](../feature-inventory.md) (style direction), [`screen-plan.md`](../screen-plan.md), 14 design references viewed (#2, 8, 9, 13, 16, 17, 19, 22, 24, 30, 31, 33, 35, 41) and 4 DESIGN.md examples (airbnb, wise, uber, oura), all used for ideas only.
- **Preview:** `preview.html` in this folder, a local file that is **not committed** (it embeds fonts and photos). It now shows **Option A only**: S06 Home, S19 Trip detail (Plan tab) and S22 Budget tab, light and dark, with real Wikimedia Commons photos and sample content mixing Indian and international cities and two currencies.
- **Rebuild:** see [`tools/README.md`](tools/README.md). Photo sources, authors and licences: [`tools/photos.json`](tools/photos.json) (the image files stay local).

## How these three were chosen

All three follow the approved direction: photo-first calm base, dark as a considered variant (never luxury-glossy), map + timeline itineraries, clean budget charts, an editorial serif only for story headings. Each takes exactly four things from its world, as Impeccable's Operate rules require: **type, palette, density and one signature move**. Navigation and controls stay standard Material 3 (top app bar, 5-item navigation bar with the centre Plan button, tabs, chips, tonal and filled buttons, extended FAB).

Impeccable's direction roll assigned the 7th of my seven grounded ideas (a hostel noticeboard) and dealt six challengers. Each was judged only on audience recognition and product clarity:

| Challenger | Verdict | What happened |
|---|---|---|
| Jet-age ticket wallet | **Wins both** | Replaces the noticeboard as the lead → **Option A** |
| Airport yellow wayfinding | Competitive (recognition) | Full alternate → **Option C** |
| Orienteering course map | Competitive (clarity) | Not shown; its reserved-route-colour rule is close to Option B's |
| Warm consumer app (category standard) | Competitive (clarity) | Not shown; this is the familiar default, available on request |
| Botanical folio | Declined | Kept discipline in A: **all budget bars share one fixed scale** |
| Spectrum-line rail | Declined | Kept discipline in A: **state shown by line form** (dashed rail and ring = no location), not colour alone |

**Option B** is Impeccable's pick: my own top-ranked idea (a transit line diagram), shown so the familiar-but-strong route is on the table too.

## Shared across all options

- **Spacing:** 4 dp base: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48. Screen gutter 16 dp.
- **Touch targets:** 48 × 48 dp minimum (icon buttons, chips' hit area, nav items).
- **Type units:** sp in the app (follows the system font size); the preview uses px at 1:1.
- **Money:** tabular figures; INR in Indian grouping (₹1,20,000); typed amount first, home-currency value beneath with the rate date.
- **Chart category order:** Stay · Food · Activities · Transport · Flights, fixed (never cycled). Every palette below passed the dataviz validator (lightness band, chroma, colour-blind separation of neighbours, normal-vision floor) in both modes. Colours under 3:1 on the card are allowed only because every category also has a visible text label.
- **Fonts:** all SIL Open Font License 1.1, from github.com/google/fonts. Every chosen face has ₹ (U+20B9), €, ≈, − and Latin accents (checked in each font file's character map).
- **Icons:** Lucide (ISC License).


## Option A · Boarding Pass

*Lead option (from the winning ticket-wallet challenger)*

**Mood:** A trip kept like a wallet of tickets: crisp coupon stock, ruled fare boxes, every rupee printed where you can check it.

**Signature move:** Perforated coupons, used in three places only: trip header, flight card and budget summary (navy head band, ruled fare boxes, a perforated tear line before the money stub, a stamped over-budget state; tickets keep a crisper 10 dp radius). Everything else is photo-first and soft (from B): full-bleed heroes, tall photo cards with text on a scrim, borderless 20 dp cards, pill chips and buttons, a per-day route colour (dayLine) with the day number always shown, and a highlighted next stop (from C).

### Colour tokens

| Role | Used for | Light | Dark |
|---|---|---|---|
| `surface` | Screen background | `#F3F3EF` | `#0E1120` |
| `surfaceContainerLowest` | Cards, sheets, nav bar | `#FFFFFF` | `#171B2B` |
| `surfaceContainerLow` | Tags, bar tracks, icon tiles | `#ECECE7` | `#1E2233` |
| `surfaceContainerHigh` | Search field, inputs | `#E4E4DE` | `#262B3D` |
| `onSurface` | Main text and icons | `#161A26` | `#ECEDF3` |
| `onSurfaceVariant` | Secondary text | `#545968` | `#A7ABBC` |
| `outline` | Control borders, dashed states | `#7D8291` | `#7A7F91` |
| `outlineVariant` | Hairlines, dividers | `#D6D7D0` | `#2F3447` |
| `primary` | Main action | `#4B33C7` | `#B9ACFF` |
| `onPrimary` | Text on main action | `#FFFFFF` | `#23137A` |
| `primaryContainer` | Tonal buttons, active nav pill | `#E6E1FF` | `#362690` |
| `onPrimaryContainer` | Text on primaryContainer | `#2A1690` | `#E6E1FF` |
| `error` | Errors, over budget | `#B8182F` | `#FF8B9A` |
| `onError` | Text on error | `#FFFFFF` | `#4A0410` |
| `errorContainer` | Error banner fill | `#FFE1E4` | `#5C1020` |
| `onErrorContainer` | Text on error banner | `#7A0A1C` | `#FFD9DE` |
| `success (app)` | Available offline, saved | `#1B7347` | `#6CD39C` |
| `warning (app)` | Low-budget warning | `#8F5B00` | `#F2B54A` |
| `moneyFigure (app)` | Money amounts | `#3D27B0` | `#C9BEFF` |
| `headerBand (app)` | Coupon head (A) / wayfinding band (C) | `#1A2140` | `#25305C` |
| `onHeaderBand (app)` | Text on header band | `#FFFFFF` | `#FFFFFF` |
| `onHeaderBandVariant (app)` | Secondary text on header band | `#B9BFD9` | `#C3C9E3` |
| `photoPlaceholder (app)` | Missing / loading photo | `#C9CAC4` | `#3A3D47` |
| `onPhotoPlaceholder (app)` | Label on photo placeholder | `#4A4D55` | `#B4B7C2` |
| `photoScrim (app)` | Gradient under text on photos | `rgba(10,12,24,0.58)` | `rgba(6,8,16,0.62)` |
| `mapGround (app)` | Map placeholder ground | `#E2E3DD` | `#22263A` |
| `mapRoute (app)` | Route line | `#EF5D0D` | `#EF5D0D` |
| `mapRouteCasing (app)` | What the route sits on | `#FFFFFF` | `#171B2B` |
| `mapPin (app)` | Numbered stop pin | `#FFFFFF` | `#171B2B` |
| `onMapPin (app)` | Number on pin | `#161A26` | `#ECEDF3` |
| `category.stay` | Chart + legend swatch | `#2F62D6` | `#3F78E0` |
| `category.food` | Chart + legend swatch | `#E06A2C` | `#D4652B` |
| `category.activities` | Chart + legend swatch | `#1897B5` | `#1E9CBA` |
| `category.transport` | Chart + legend swatch | `#E0A100` | `#B8820A` |
| `category.flights` | Chart + legend swatch | `#12A27A` | `#189E73` |
| `dayLine.1` | Day 1 (and 8) route + rail | `#2454B3` | `#3E6DC8` |
| `dayLine.2` | Day 2 (and 9) route + rail | `#EF5D0D` | `#EF5D0D` |
| `dayLine.3` | Day 3 (and 10) route + rail | `#0FA757` | `#0FA757` |
| `dayLine.4` | Day 4 (and 11) route + rail | `#972767` | `#AF467E` |
| `dayLine.5` | Day 5 (and 12) route + rail | `#A98904` | `#AD9002` |
| `dayLine.6` | Day 6 (and 13) route + rail | `#068FA7` | `#0CA3BE` |
| `dayLine.7` | Day 7 (and 14) route + rail | `#596103` | `#66700B` |

### Type

UI: **Archivo** · Story headings only: **Source Serif 4** · both SIL OFL 1.1. labelSmall is 12 sp (not Material's 11): Archivo at 90% width in caps with 0.07em tracking, used only for fare-box labels (DATES, LOWEST FARE) and day tabs, never above a heading. Key numbers are big for outdoor legibility (from C): the spent total uses displayMedium 44 sp / 750, day numerals use headlineSmall 22 sp / 700. All money uses tabular figures.

| Material 3 role | Size / line (sp) | Weight | Tracking |
|---|---|---|---|
| displayMedium | 44 / 48 | 750 | -0.020 em |
| displaySmall | 34 / 40 | 650 | -0.010 em |
| headlineSmall | 22 / 28 | 700 | -0.005 em |
| titleLarge | 20 / 26 | 600 | +0.000 em |
| titleMedium | 16 / 22 | 600 | +0.000 em |
| titleSmall | 14 / 20 | 600 | +0.000 em |
| bodyLarge | 16 / 24 | 400 | +0.000 em |
| bodyMedium | 14 / 20 | 400 | +0.000 em |
| bodySmall | 12 / 16 | 400 | +0.005 em |
| labelLarge | 14 / 20 | 600 | +0.010 em |
| labelMedium | 12 / 16 | 600 | +0.020 em |
| labelSmall | 12 / 16 | 650 | +0.070 em |
| storyHeading (Source Serif 4) | 22 / 28 | 600 | -0.005 em |

### Shape, density, elevation

- **Radius (dp):** xs 2 · sm 6 · md 12 · lg 20 · xl 28 · full (pill)
- **Density:** gutter 16 · card padding 16 · row gap 12 dp
- **Elevation:** Photo-first and light: cards have no border; light level 1 = 0 1px 2px + 0 6px 16px at 6–7% ink, level 2 (tickets over photos, sheets, FAB) = 0 2px 4px + 0 10px 24px at 8–14% ink. Dark: tonal surfaces, shadow only on level 2.

### Contrast (WCAG 2.2 AA)

| Pair | Light | Dark | Needs | Result |
|---|---|---|---|---|
| Body text on page | 15.60:1 | 16.05:1 | 4.5:1 | Pass |
| Body text on card | 17.36:1 | 14.64:1 | 4.5:1 | Pass |
| Secondary text on page | 6.28:1 | 8.21:1 | 4.5:1 | Pass |
| Secondary text on card | 6.99:1 | 7.49:1 | 4.5:1 | Pass |
| Secondary text on chip / input | 5.47:1 | 6.15:1 | 4.5:1 | Pass |
| Text on primary button | 8.08:1 | 7.20:1 | 4.5:1 | Pass |
| Text on primary container | 10.26:1 | 9.03:1 | 4.5:1 | Pass |
| Text on header band | 15.72:1 | 12.68:1 | 4.5:1 | Pass |
| Secondary text on header band | 8.62:1 | 7.72:1 | 4.5:1 | Pass |
| Money figures on card | 9.93:1 | 10.01:1 | 4.5:1 | Pass |
| Error / over-budget text on card | 6.54:1 | 7.66:1 | 4.5:1 | Pass |
| Text on error fill | 6.54:1 | 7.15:1 | 4.5:1 | Pass |
| Text on error container | 9.08:1 | 10.47:1 | 4.5:1 | Pass |
| Success text on card | 5.85:1 | 9.31:1 | 4.5:1 | Pass |
| Warning text on card | 5.73:1 | 9.35:1 | 4.5:1 | Pass |
| Label on photo placeholder | 5.12:1 | 5.41:1 | 4.5:1 | Pass |
| White text on photo scrim (worst case: white photo) | 4.79:1 | 5.74:1 | 4.5:1 | Pass |
| Input / control outline | 3.84:1 | 4.29:1 | 3.0:1 | Pass |
| Map route on what it sits on (map, or the casing in B) | 3.36:1 | 5.08:1 | 3.0:1 | Pass |
| Number on map pin | 17.36:1 | 14.64:1 | 4.5:1 | Pass |
| Link / text button on card | 8.08:1 | 8.47:1 | 4.5:1 | Pass |
| Wordmark + greeting on Home hero scrim (worst case: white photo) | 7.43:1 | 8.41:1 | 4.5:1 | Pass |
| Text in the next-stop highlight | 13.70:1 | 9.79:1 | 4.5:1 | Pass |
| Secondary text in the next-stop highlight | 5.52:1 | 5.01:1 | 4.5:1 | Pass |
| Next-stop marker number | 8.08:1 | 7.20:1 | 4.5:1 | Pass |
| Category 'Stay' on card (labelled) | 5.47:1 | 4.05:1 | 3.0:1 | Pass |
| Category 'Food' on card (labelled) | 3.35:1 | 4.64:1 | 3.0:1 | Pass |
| Category 'Activities' on card (labelled) | 3.42:1 | 5.31:1 | 3.0:1 | Pass |
| Category 'Transport' on card (labelled) | 2.27:1 | 5.08:1 | 3.0:1 | Pass |
| Category 'Flights' on card (labelled) | 3.24:1 | 5.03:1 | 3.0:1 | Pass |
| Day line 1 on card / route casing | 7.01:1 | 3.44:1 | 3.0:1 | Pass |
| Day line 2 on card / route casing | 3.36:1 | 5.08:1 | 3.0:1 | Pass |
| Day line 3 on card / route casing | 3.14:1 | 5.44:1 | 3.0:1 | Pass |
| Day line 4 on card / route casing | 7.49:1 | 3.26:1 | 3.0:1 | Pass |
| Day line 5 on card / route casing | 3.35:1 | 5.51:1 | 3.0:1 | Pass |
| Day line 6 on card / route casing | 3.82:1 | 5.70:1 | 3.0:1 | Pass |
| Day line 7 on card / route casing | 6.70:1 | 3.17:1 | 3.0:1 | Pass |

### Borrowed ideas (not copied)

- Ticket-wallet challenger: coupons, ruled fare boxes, a stamped state for 'over' (translated, no airline colours).
- Refs 17 / 19 / 33 / 9: full-bleed photo hero, detail photo with the content sheet over it, tall portrait cards with text on a scrim, soft borderless cards.
- Ref 31: one big 'spent' figure, typed amount with the home-currency value beneath.
- Ref 22: soft category bars, here kept on one fixed scale.
- Ref 16: budget categories visible from the plan.

### Honest risks

- Condensed caps labels turn bureaucratic if they spread beyond fare boxes and day tabs (rule: only there).
- The perforated edge needs an SVG or mask in React Native, and is used on three cards only (trip header, flight, budget summary).
- Fixed after the pick: 'Activities' moved from violet to cyan (far from the violet primary); caps labels raised from 11 to 12 sp.
- Text on photos relies on the scrim; real photos vary, so the scrim stays at the token strength even on dark photos.

## Option B · Metro Line

*Impeccable's pick (my top-ranked grounded direction)*

**Mood:** Your days drawn like a metro map: each day is a coloured line, each stop a station, on calm white platforms.

**Signature move:** The itinerary is a metro line. Each day owns a line colour: the day chip, the route on the map and the timeline rail all share it, and stops are station rings.

### Colour tokens

| Role | Used for | Light | Dark |
|---|---|---|---|
| `surface` | Screen background | `#F5F6F8` | `#0E1014` |
| `surfaceContainerLowest` | Cards, sheets, nav bar | `#FFFFFF` | `#171A20` |
| `surfaceContainerLow` | Tags, bar tracks, icon tiles | `#EEF0F3` | `#1D2027` |
| `surfaceContainerHigh` | Search field, inputs | `#E6E9ED` | `#252931` |
| `onSurface` | Main text and icons | `#101318` | `#EEF0F3` |
| `onSurfaceVariant` | Secondary text | `#4D5460` | `#A9AFB9` |
| `outline` | Control borders, dashed states | `#7E8591` | `#767C86` |
| `outlineVariant` | Hairlines, dividers | `#DCE0E5` | `#2D3139` |
| `primary` | Main action | `#A3155F` | `#FF8CBF` |
| `onPrimary` | Text on main action | `#FFFFFF` | `#5E0636` |
| `primaryContainer` | Tonal buttons, active nav pill | `#FFD9E7` | `#80124B` |
| `onPrimaryContainer` | Text on primaryContainer | `#5E0636` | `#FFD9E7` |
| `error` | Errors, over budget | `#B3261E` | `#FFB4AB` |
| `onError` | Text on error | `#FFFFFF` | `#690005` |
| `errorContainer` | Error banner fill | `#FFDAD6` | `#93000A` |
| `onErrorContainer` | Text on error banner | `#690005` | `#FFDAD6` |
| `success (app)` | Available offline, saved | `#17703F` | `#6FD49A` |
| `warning (app)` | Low-budget warning | `#8A5A00` | `#F1B850` |
| `moneyFigure (app)` | Money amounts | `#101318` | `#EEF0F3` |
| `headerBand (app)` | Coupon head (A) / wayfinding band (C) | `#FFFFFF` | `#171A20` |
| `onHeaderBand (app)` | Text on header band | `#101318` | `#EEF0F3` |
| `onHeaderBandVariant (app)` | Secondary text on header band | `#4D5460` | `#A9AFB9` |
| `photoPlaceholder (app)` | Missing / loading photo | `#CDD1D7` | `#353A43` |
| `onPhotoPlaceholder (app)` | Label on photo placeholder | `#4D5460` | `#B3B9C3` |
| `photoScrim (app)` | Gradient under text on photos | `rgba(8,10,14,0.56)` | `rgba(4,5,8,0.6)` |
| `mapGround (app)` | Map placeholder ground | `#E4E7EB` | `#1F232A` |
| `mapRoute (app)` | Route line | `#E5662B` | `#D86A30` |
| `mapRouteCasing (app)` | What the route sits on | `#FFFFFF` | `#171A20` |
| `mapPin (app)` | Numbered stop pin | `#FFFFFF` | `#171A20` |
| `onMapPin (app)` | Number on pin | `#101318` | `#EEF0F3` |
| `category.stay` | Chart + day line 1 | `#6A3FB5` | `#8C69E0` |
| `category.food` | Chart + day line 2 | `#E5662B` | `#D86A30` |
| `category.activities` | Chart + day line 3 | `#0E78C9` | `#2F86D6` |
| `category.transport` | Chart + day line 4 | `#13915C` | `#1C9A66` |
| `category.flights` | Chart + day line 5 | `#D4A20C` | `#B98A10` |

### Type

UI: **Public Sans** · Story headings only: **Literata** · both SIL OFL 1.1. Sentence case everywhere, like transit signage. Tabular figures for money and times.

| Material 3 role | Size / line (sp) | Weight | Tracking |
|---|---|---|---|
| displaySmall | 36 / 44 | 700 | -0.015 em |
| headlineSmall | 24 / 32 | 700 | -0.010 em |
| titleLarge | 22 / 28 | 650 | -0.005 em |
| titleMedium | 16 / 24 | 600 | +0.000 em |
| titleSmall | 14 / 20 | 600 | +0.000 em |
| bodyLarge | 16 / 24 | 400 | +0.000 em |
| bodyMedium | 14 / 20 | 400 | +0.000 em |
| bodySmall | 12 / 16 | 400 | +0.010 em |
| labelLarge | 14 / 20 | 600 | +0.000 em |
| labelMedium | 12 / 16 | 600 | +0.010 em |
| labelSmall | 11 / 16 | 600 | +0.020 em |
| storyHeading (Literata) | 22 / 28 | 600 | -0.010 em |

### Shape, density, elevation

- **Radius (dp):** xs 4 · sm 8 · md 16 · lg 20 · xl 28 · full (pill)
- **Density:** gutter 16 · card padding 16 · row gap 12 dp
- **Elevation:** Tonal: white cards on a cool-grey page; level 1 = 0 1px 3px rgba(16,19,24,.10) on cards; level 2 (sheets, FAB) = 0 4px 12px rgba(16,19,24,.16). Dark: tonal steps only.

### Contrast (WCAG 2.2 AA)

| Pair | Light | Dark | Needs | Result |
|---|---|---|---|---|
| Body text on page | 17.21:1 | 16.68:1 | 4.5:1 | Pass |
| Body text on card | 18.61:1 | 15.26:1 | 4.5:1 | Pass |
| Secondary text on page | 7.06:1 | 8.63:1 | 4.5:1 | Pass |
| Secondary text on card | 7.63:1 | 7.90:1 | 4.5:1 | Pass |
| Secondary text on chip / input | 6.26:1 | 6.61:1 | 4.5:1 | Pass |
| Text on primary button | 7.42:1 | 6.27:1 | 4.5:1 | Pass |
| Text on primary container | 10.50:1 | 7.75:1 | 4.5:1 | Pass |
| Text on header band | 18.61:1 | 15.26:1 | 4.5:1 | Pass |
| Secondary text on header band | 7.63:1 | 7.90:1 | 4.5:1 | Pass |
| Money figures on card | 18.61:1 | 15.26:1 | 4.5:1 | Pass |
| Error / over-budget text on card | 6.54:1 | 10.26:1 | 4.5:1 | Pass |
| Text on error fill | 6.54:1 | 7.72:1 | 4.5:1 | Pass |
| Text on error container | 10.14:1 | 7.24:1 | 4.5:1 | Pass |
| Success text on card | 6.13:1 | 9.59:1 | 4.5:1 | Pass |
| Warning text on card | 5.93:1 | 9.72:1 | 4.5:1 | Pass |
| Label on photo placeholder | 4.98:1 | 5.79:1 | 4.5:1 | Pass |
| White text on photo scrim (worst case: white photo) | 4.56:1 | 5.49:1 | 4.5:1 | Pass |
| Input / control outline | 3.72:1 | 4.15:1 | 3.0:1 | Pass |
| Map route on what it sits on (map, or the casing in B) | 3.35:1 | 5.00:1 | 3.0:1 | Pass |
| Number on map pin | 18.61:1 | 15.26:1 | 4.5:1 | Pass |
| Link / text button on card | 7.42:1 | 8.10:1 | 4.5:1 | Pass |
| Category 'Stay' on card (labelled) | 7.02:1 | 4.33:1 | 3.0:1 | Pass |
| Category 'Food' on card (labelled) | 3.35:1 | 5.00:1 | 3.0:1 | Pass |
| Category 'Activities' on card (labelled) | 4.62:1 | 4.57:1 | 3.0:1 | Pass |
| Category 'Transport' on card (labelled) | 4.01:1 | 4.87:1 | 3.0:1 | Pass |
| Category 'Flights' on card (labelled) | 2.34:1 | 5.56:1 | 3.0:1 | Pass |

### Borrowed ideas (not copied)

- Ref 24: one route colour per day.
- Ref 30: numbered stops shared by the timeline and the map.
- Ref 16: day selector as connected stops.

### Honest risks

- Only 5 validated line colours: trips go up to 14 days, so days 6–14 would repeat colours. Needs a 7-colour validated set, plus the day number on every line.
- The magenta primary sits close to the error red, so over-budget relies on icon + text, not colour.
- The most familiar of the three; the metro move must be built well or it reads as a generic travel app.

## Option C · Wayfinder

*Alternate (from the competitive airport-signage challenger)*

**Mood:** Airport signs for your own trip: one yellow band always shows where you are going next, everything else is calm black and white.

**Signature move:** Yellow is reserved for wayfinding: the search band, the selected day, the next stop and the main action. Activity types are white pictograms on black tiles, like terminal signs.

### Colour tokens

| Role | Used for | Light | Dark |
|---|---|---|---|
| `surface` | Screen background | `#F4F4F0` | `#111110` |
| `surfaceContainerLowest` | Cards, sheets, nav bar | `#FFFFFF` | `#1B1B19` |
| `surfaceContainerLow` | Tags, bar tracks, icon tiles | `#EDEDE8` | `#222220` |
| `surfaceContainerHigh` | Search field, inputs | `#E5E5DF` | `#2A2A27` |
| `onSurface` | Main text and icons | `#121211` | `#F2F2EE` |
| `onSurfaceVariant` | Secondary text | `#4A4A46` | `#B2B2AB` |
| `outline` | Control borders, dashed states | `#81817A` | `#7A7A73` |
| `outlineVariant` | Hairlines, dividers | `#DAD9D2` | `#353531` |
| `primary` | Main action | `#FFC629` | `#FFC629` |
| `onPrimary` | Text on main action | `#121211` | `#121211` |
| `primaryContainer` | Tonal buttons, active nav pill | `#FFF0C2` | `#4A3A00` |
| `onPrimaryContainer` | Text on primaryContainer | `#3D2E00` | `#FFE08A` |
| `error` | Errors, over budget | `#B3261E` | `#F2B8B5` |
| `onError` | Text on error | `#FFFFFF` | `#601410` |
| `errorContainer` | Error banner fill | `#F9DEDC` | `#8C1D18` |
| `onErrorContainer` | Text on error banner | `#601410` | `#F9DEDC` |
| `success (app)` | Available offline, saved | `#1E6B3F` | `#7DD3A0` |
| `warning (app)` | Low-budget warning | `#7A5600` | `#F0A35E` |
| `moneyFigure (app)` | Money amounts | `#121211` | `#F2F2EE` |
| `headerBand (app)` | Coupon head (A) / wayfinding band (C) | `#FFC629` | `#FFC629` |
| `onHeaderBand (app)` | Text on header band | `#121211` | `#121211` |
| `onHeaderBandVariant (app)` | Secondary text on header band | `#3D2E00` | `#3D2E00` |
| `pictogramTile (app)` | Black activity tiles (C) | `#121211` | `#050505` |
| `onPictogramTile (app)` | Pictogram on tile (C) | `#FFFFFF` | `#FFFFFF` |
| `photoPlaceholder (app)` | Missing / loading photo | `#CFCFC9` | `#3A3A36` |
| `onPhotoPlaceholder (app)` | Label on photo placeholder | `#4A4A46` | `#B2B2AB` |
| `photoScrim (app)` | Gradient under text on photos | `rgba(0,0,0,0.56)` | `rgba(0,0,0,0.6)` |
| `mapGround (app)` | Map placeholder ground | `#E3E3DD` | `#232321` |
| `mapRoute (app)` | Route line | `#121211` | `#FFC629` |
| `mapRouteCasing (app)` | What the route sits on | `#E3E3DD` | `#232321` |
| `mapPin (app)` | Numbered stop pin | `#FFC629` | `#FFC629` |
| `onMapPin (app)` | Number on pin | `#121211` | `#121211` |
| `category.stay` | Chart + legend swatch | `#2B5BD7` | `#4F7FE6` |
| `category.food` | Chart + legend swatch | `#D45A2A` | `#D4662F` |
| `category.activities` | Chart + legend swatch | `#2F9BB5` | `#2C9FB8` |
| `category.transport` | Chart + legend swatch | `#7B52D3` | `#9273E3` |
| `category.flights` | Chart + legend swatch | `#178A57` | `#1F9A63` |

### Type

UI: **Atkinson Hyperlegible Next** · Story headings only: **Spectral** · both SIL OFL 1.1. One size step larger than Material defaults (built for legibility in bright light). Day numbers and the spent total are set at monumental size.

| Material 3 role | Size / line (sp) | Weight | Tracking |
|---|---|---|---|
| displaySmall | 44 / 48 | 750 | -0.020 em |
| headlineSmall | 26 / 32 | 700 | -0.010 em |
| titleLarge | 22 / 28 | 700 | -0.005 em |
| titleMedium | 17 / 24 | 700 | +0.000 em |
| titleSmall | 15 / 20 | 700 | +0.000 em |
| bodyLarge | 17 / 26 | 400 | +0.000 em |
| bodyMedium | 15 / 22 | 400 | +0.000 em |
| bodySmall | 13 / 18 | 400 | +0.005 em |
| labelLarge | 15 / 20 | 700 | +0.000 em |
| labelMedium | 13 / 18 | 700 | +0.005 em |
| labelSmall | 12 / 16 | 700 | +0.010 em |
| storyHeading (Spectral) | 22 / 28 | 600 | -0.005 em |

### Shape, density, elevation

- **Radius (dp):** xs 2 · sm 4 · md 8 · lg 12 · xl 16 · full (pill)
- **Density:** gutter 16 · card padding 16 · row gap 12 dp
- **Elevation:** No shadows. Hierarchy comes from the yellow band, black pictogram tiles and 1px outlineVariant borders. Sheets use the level-2 surface tone plus a scrim.

### Contrast (WCAG 2.2 AA)

| Pair | Light | Dark | Needs | Result |
|---|---|---|---|---|
| Body text on page | 17.00:1 | 16.83:1 | 4.5:1 | Pass |
| Body text on card | 18.74:1 | 15.37:1 | 4.5:1 | Pass |
| Secondary text on page | 8.07:1 | 8.86:1 | 4.5:1 | Pass |
| Secondary text on card | 8.90:1 | 8.09:1 | 4.5:1 | Pass |
| Secondary text on chip / input | 7.04:1 | 6.75:1 | 4.5:1 | Pass |
| Text on primary button | 11.93:1 | 11.93:1 | 4.5:1 | Pass |
| Text on primary container | 11.64:1 | 8.59:1 | 4.5:1 | Pass |
| Text on header band | 11.93:1 | 11.93:1 | 4.5:1 | Pass |
| Secondary text on header band | 8.41:1 | 8.41:1 | 4.5:1 | Pass |
| Money figures on card | 18.74:1 | 15.37:1 | 4.5:1 | Pass |
| Error / over-budget text on card | 6.54:1 | 10.10:1 | 4.5:1 | Pass |
| Text on error fill | 6.54:1 | 7.66:1 | 4.5:1 | Pass |
| Text on error container | 10.29:1 | 7.17:1 | 4.5:1 | Pass |
| Success text on card | 6.50:1 | 9.61:1 | 4.5:1 | Pass |
| Warning text on card | 6.65:1 | 8.30:1 | 4.5:1 | Pass |
| Label on photo placeholder | 5.69:1 | 5.36:1 | 4.5:1 | Pass |
| White text on photo scrim (worst case: white photo) | 4.94:1 | 5.74:1 | 4.5:1 | Pass |
| Input / control outline | 3.92:1 | 3.99:1 | 3.0:1 | Pass |
| Map route on what it sits on (map, or the casing in B) | 14.55:1 | 10.02:1 | 3.0:1 | Pass |
| Number on map pin | 11.93:1 | 11.93:1 | 4.5:1 | Pass |
| Pictogram on black tile | 18.74:1 | 20.38:1 | 4.5:1 | Pass |
| Black tile on card | 18.74:1 | n/a | 3.0:1 | Pass |
| Pin's 2px ink border on map | 14.55:1 | n/a | 3.0:1 | Pass |
| Yellow pin on map | n/a | 10.02:1 | 3.0:1 | Pass |
| Category 'Stay' on card (labelled) | 5.87:1 | 4.53:1 | 3.0:1 | Pass |
| Category 'Food' on card (labelled) | 3.97:1 | 4.72:1 | 3.0:1 | Pass |
| Category 'Activities' on card (labelled) | 3.24:1 | 5.55:1 | 3.0:1 | Pass |
| Category 'Transport' on card (labelled) | 5.26:1 | 4.75:1 | 3.0:1 | Pass |
| Category 'Flights' on card (labelled) | 4.37:1 | 4.81:1 | 3.0:1 | Pass |

### Borrowed ideas (not copied)

- Airport-wayfinding challenger: yellow reserved for 'where next', black pictogram tiles.
- Ref 2 / 41: photo-first hero and category chips under a search band.
- Refs 13 / 31: dark scheme built from tonal steps, not pure black.

### Honest risks

- Yellow only works if the 'wayfinding only' rule holds everywhere; one decorative yellow use weakens it.
- The bold sign band can read as a transport or utility app rather than inspiration.
- Atkinson Hyperlegible Next has ₹ and Latin accents, but not Vietnamese stacked accents (Hà Nội would fall back).
- Atkinson draws a slashed zero on purpose (for legibility). In money figures (₹1,20,000) it looks unusual; check this on the preview before choosing C.

## Decision

**The owner picked Option A · Boarding Pass** (2026-11-07), which was also the recommendation. Changes made after the pick, all reflected in Option A's tables above:

- **Photo-first:** full-bleed hero on Home and on the Trip cover, tall portrait destination cards with text on a scrim, softer borderless cards with light shadows, tonal chips. The ticket identity (navy head band, ruled fare boxes, perforated edge, stamped over-budget) is kept **only** on the trip header, the flight card and the budget summary.
- **Caps labels only in fare boxes and day tabs.** The over-budget stamp keeps its outlined box but is set in sentence case.
- **Activities chart colour** moved from violet to cyan, away from the violet primary. The new order (blue, orange, cyan, yellow, green) passed the dataviz validator in both modes.
- **labelSmall raised from 11 to 12 sp** (condensed caps at 11 sp were too tight, and "Planned per person per day" wrapped).
- No ratings, discount badges or booking buttons. "Check flights" stays, because it is the screen plan's link-out (#26).

Final preview round (borrowing specific strengths from B and C, A stays the base):

- **From B:** softer shapes outside the tickets (pill chips, buttons, search and FAB; 20 dp cards; tickets keep a crisper 10 dp), airy spacing (16 dp card padding, 12 dp row gaps), and a **per-day route colour** on the map and the timeline rail from a separate `dayLine` set of 7 colours. The set passed the dataviz validator in light and dark with the wrap pair included (day 7 next to day 8 = colour 1), and every colour reaches 3:1 on the card, because route lines carry no label. No violet (primary) and no red (error). Days 8–14 reuse colours 1–7; the **day number is always shown**, on the day tab and on each stop.
- **From C:** a clear **next stop** (filled violet marker, tinted row, "Next stop" tag) and bigger key numbers (spent total 44 sp / 750, day numerals 22 sp / 700).
- **Stops and pins** are station rings (white disc, day-colour ring, dark number), so the number stays readable on every day colour.
- **Home hero** text sits on a stronger `heroScrim` (7.4:1 for white text even over a white photo) with a soft text shadow.
- **Photos:** Lisbon replaced (Praça do Comércio, cropped so no tram or advert shows), Istanbul replaced (bright Karaköy waterfront with Galata Tower), Kyoto added.

Fixes made while writing DESIGN.md:

- **Day 2 colour:** the old day 2 (`#8E4208`) read as brown on the map. It is now a clear orange (`#EF5D0D`, same in both modes); day 3's green, day 5's amber and dark day 7's olive were nudged so the set still passes. Besides the validator's neighbour checks (both modes, wrap included, colour-blind ΔE ≥ 8, 3:1 on the card), day 2 now stays at normal-vision ΔE ≥ 15 from **every** other day; in light mode every pair of days does.
- **Map route** has no colour of its own any more: it is the shown day's dayLine colour.
- **Dates** show the year only when it is not the current year ("12–15 Mar"). The preview's "today" is day 2 of the trip (13 Mar 2027), which is also why it shows a next stop.
- **FAB clearance:** every scrolling screen with a FAB ends with bottom space of the FAB's inset + its height + 16 dp.

## How Home behaves (real app)

- **Featured hero:** rotates from an **owner-curated set** of destinations (no usage data at launch); the preview shows Goa.
- **Category chips:** one chip is selected; tapping a chip **changes the rows below it** (the preview shows "Cities" selected, so the row is Popular cities).
- **No repeats:** **no destination appears twice on one screen**. On Home the hero, the rows, the collections and the stories never show the same place (the preview: Goa hero; Jaipur, Istanbul, Kyoto; Snow & Sun and Foodie Paradise; a Hanoi story).
- **Next stop** on the trip timeline appears only on **today's plan during the trip**; before or after the trip no stop is highlighted.

### Why A (the original recommendation)

**Option A · Boarding Pass.** It answers the two things PRODUCT.md cares about most at once: it feels like travel (every traveller knows a ticket), and it makes money feel checkable (ruled fare boxes, carbon-violet figures, an over-budget state that is stamped, not hidden). It is also the least like the reference set, which is mostly the category default (white, blue or teal accent, glass pills).

Trade-offs: A asks for the most discipline in the build (caps labels only in fare boxes, perforation only on trip, flight and budget coupons). **B** is the safest and clearest for itineraries, but the most familiar, and needs a 7-colour day set for 14-day trips. **C** is the most legible outdoors and very distinctive, but its yellow rule is strict and it can read as a utility app.

## Next step

The logo step, then the shared components, built from [`docs/DESIGN.md`](../../DESIGN.md).
