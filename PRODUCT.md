# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

University students and young travellers on a tight budget, travelling solo or with friends. They want a realistic trip plan for the money they actually have, not an aspirational one.

- **First market:** India. INR as the home currency and Indian cities must work perfectly; India is also where the app is first tested.
- **Global product:** any traveller anywhere can use it. Defaults (home currency, formats) follow the device region, not India.
- Typical situation: deciding where to go and whether it's affordable, then using the plan and budget on the phone during the trip.

## Product Purpose

VoyageHub turns a destination, dates (or just a number of days), a traveller count, a budget and interests into an AI-generated day-by-day plan, then helps people keep to it: a map and timeline per day, a planned budget by category, an expense tracker, and a packing list.

Success: a traveller trusts the plan enough to follow it, and trusts the money numbers enough to plan around them.

## Positioning

Realistic plans for the money you actually have. Budget is an input to the plan, not an afterthought, and every money figure is honest: typed currency kept, conversions dated, nothing invented.

VoyageHub **links out** to booking sites. It **never takes bookings or payments**, and never presents itself as a booking or travel agency.

## Operating Context

- Android phone first (React Native CLI); iOS later with the same design; a small website later.
- Used at home while planning, and on the move during the trip: outdoors, one-handed, sometimes offline. Saved trips are readable offline in v1 (read-only).
- Group trips (shared plans, splitting costs) arrive in v1.1; the data model prepares for them in v1.

## Capabilities and Constraints

- Planner accepts only destinations in the VoyageHub catalogue (110 cities at launch); a missing city can be requested.
- Trips are 1–14 days. "Days" count the first and last day. Undated plans live in Trips › Saved.
- Every generated plan is saved automatically; "just generated" and "saved trip" are the same screen.
- **Money:** stored as integer minor units plus an ISO currency code, exactly as typed. Conversion to the home currency happens on the backend with dated rates, and the rate date is shown where it matters. One definition each of "trip budget", "per person" and "per day".
- **Real data only:** a missing value is shown as "Not available", never guessed. Map pins only for real coordinates. Prices only with a named source and date.
- **AI content is labelled** ("AI suggestion"). Stay and Food suggestions are areas, dish types and price bands with a booking-site search link, never named businesses stated as fact. Stories are AI-drafted and owner-reviewed.
- Browsing works without an account; generating, saving, expenses and packing need sign-in (email code or Google). Account deletion is in the app.
- Undecided: map provider, flight-price source and photo source (chosen in later stages); logo (designed after the theme is chosen).

## Brand Commitments

- Name: **VoyageHub**. One brand and one logo in every theme; light and dark change only colours.
- Logo: not designed yet. The old app's logo is not carried forward. Until the logo step, a plain "VoyageHub" wordmark is the placeholder.
- **Voice:** a calm, knowing friend. Warm and a little playful in happy moments (plan ready, trip saved, all packed, trip countdown, first trip), so the app feels nice to come back to. Never playful in errors, money or account deletion. No exclamation-mark spam.
- Feel: trustworthy about money. Never luxury-travel glossy.

## Evidence on Hand

None yet. There are no users, reviews, testimonials, ratings, prices or partnerships. Nothing of that kind may be shown or implied until it exists. Old-dataset ratings are hidden; community reviews arrive in v1.1.

## Product Principles

1. **Honest over impressive.** Show what we know, say what we don't, never fill gaps with plausible fakes.
2. **The budget is the plan's backbone.** Money is always in the right currency, clearly labelled, and over-budget is shown, not hidden.
3. **One trip, one view.** The same trip screen serves planning, saving and travelling.
4. **Plan here, book there.** We help decide and organise; booking happens on the provider's site, clearly signposted.
5. **Works on the road.** Readable offline, usable one-handed, clear in bright light.

## Accessibility & Inclusion

- WCAG 2.2 AA: 4.5:1 for body text, 3:1 for large text, icons and UI parts, in both light and dark.
- 48×48 dp minimum touch targets. Type in sp so it follows the system font size.
- Colour is never the only signal (charts, budget states, tags).
- Fonts must render the ₹ sign and common Latin-script accents correctly.
