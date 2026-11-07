"""Build ../preview.html (self-contained, local only) and ../README.md from tokens.py.

Run from docs/design/theme-options:  python tools/build.py
Needs ../assets/{fonts,icons,photos} (gitignored; see tools/README.md to re-download).
Fails (exit 1) if any required contrast pair misses WCAG AA.
"""
import base64
import html
import sys
from datetime import date
from pathlib import Path

from contrast import rows
from screens import PHOTOS, SCREENS
from styles import css
from tokens import CHART_LABELS, OPTIONS

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE.parent
FONTS = OUT_DIR / "assets" / "fonts"
PHOTO_DIR = OUT_DIR / "assets" / "photos"
PREVIEW = ["a"]  # the owner picked A on 2026-11-07; B and C stay documented in the README
# Lisbon: anchored right so the tram at the far left edge is cropped out (owner request); framing stays on arch + statue.
PHOTO_POS = {"story-hanoi": "center 40%", "lisbon": "100% center", "kyoto": "72% center", "istanbul": "40% center"}

ROLE_NAMES = [  # (css var / token key, M3 or app role name, what it is for)
    ("bg", "surface", "Screen background"),
    ("card", "surfaceContainerLowest", "Cards, sheets, nav bar"),
    ("c1", "surfaceContainerLow", "Tags, bar tracks, icon tiles"),
    ("c2", "surfaceContainerHigh", "Search field, inputs"),
    ("fg", "onSurface", "Main text and icons"),
    ("fg2", "onSurfaceVariant", "Secondary text"),
    ("line", "outline", "Control borders, dashed states"),
    ("line2", "outlineVariant", "Hairlines, dividers"),
    ("pri", "primary", "Main action"),
    ("onpri", "onPrimary", "Text on main action"),
    ("pric", "primaryContainer", "Tonal buttons, active nav pill"),
    ("onpric", "onPrimaryContainer", "Text on primaryContainer"),
    ("err", "error", "Errors, over budget"),
    ("onerr", "onError", "Text on error"),
    ("errc", "errorContainer", "Error banner fill"),
    ("onerrc", "onErrorContainer", "Text on error banner"),
    ("ok", "success (app)", "Available offline, saved"),
    ("warn", "warning (app)", "Low-budget warning"),
    ("fig", "moneyFigure (app)", "Money amounts"),
    ("head", "headerBand (app)", "Coupon head (A) / wayfinding band (C)"),
    ("onhead", "onHeaderBand (app)", "Text on header band"),
    ("onhead2", "onHeaderBandVariant (app)", "Secondary text on header band"),
    ("ink", "pictogramTile (app)", "Black activity tiles (C)"),
    ("onink", "onPictogramTile (app)", "Pictogram on tile (C)"),
    ("photo", "photoPlaceholder (app)", "Missing / loading photo"),
    ("photoInk", "onPhotoPlaceholder (app)", "Label on photo placeholder"),
    ("scrim", "photoScrim (app)", "Gradient under text on photos"),
    ("map", "mapGround (app)", "Map placeholder ground"),
    ("route", "mapRoute (app)", "Route line"),
    ("routeBg", "mapRouteCasing (app)", "What the route sits on"),
    ("pin", "mapPin (app)", "Numbered stop pin"),
    ("onpin", "onMapPin (app)", "Number on pin"),
]

BORROWED = {
    "a": ["Ticket-wallet challenger: coupons, ruled fare boxes, a stamped state for 'over' (translated, no airline colours).",
          "Refs 17 / 19 / 33 / 9: full-bleed photo hero, detail photo with the content sheet over it, tall portrait cards with text on a scrim, soft borderless cards.",
          "Ref 31: one big 'spent' figure, typed amount with the home-currency value beneath.",
          "Ref 22: soft category bars, here kept on one fixed scale.",
          "Ref 16: budget categories visible from the plan."],
    "b": ["Ref 24: one route colour per day.",
          "Ref 30: numbered stops shared by the timeline and the map.",
          "Ref 16: day selector as connected stops."],
    "c": ["Airport-wayfinding challenger: yellow reserved for 'where next', black pictogram tiles.",
          "Ref 2 / 41: photo-first hero and category chips under a search band.",
          "Refs 13 / 31: dark scheme built from tonal steps, not pure black."],
}
RISKS = {
    "a": ["Condensed caps labels turn bureaucratic if they spread beyond fare boxes and day tabs (rule: only there).",
          "The perforated edge needs an SVG or mask in React Native, and is used on three cards only (trip header, flight, budget summary).",
          "Fixed after the pick: 'Activities' moved from violet to cyan (far from the violet primary); caps labels raised from 11 to 12 sp.",
          "Text on photos relies on the scrim; real photos vary, so the scrim stays at the token strength even on dark photos."],
    "b": ["Only 5 validated line colours: trips go up to 14 days, so days 6–14 would repeat colours. Needs a 7-colour validated set, plus the day number on every line.",
          "The magenta primary sits close to the error red, so over-budget relies on icon + text, not colour.",
          "The most familiar of the three; the metro move must be built well or it reads as a generic travel app."],
    "c": ["Yellow only works if the 'wayfinding only' rule holds everywhere; one decorative yellow use weakens it.",
          "The bold sign band can read as a transport or utility app rather than inspiration.",
          "Atkinson Hyperlegible Next has ₹ and Latin accents, but not Vietnamese stacked accents (Hà Nội would fall back).",
          "Atkinson draws a slashed zero on purpose (for legibility). In money figures (₹1,20,000) it looks unusual; check this on the preview before choosing C."],
}


def photo_css() -> str:
    """Each photo embedded once as a CSS background; a missing file falls back to the grey placeholder."""
    out = []
    for pid in PHOTOS:
        f = PHOTO_DIR / f"{pid}.jpg"
        if not f.exists():
            print(f"warning: {f.name} missing, placeholder shown (run tools/fetch_photos.py)")
            continue
        data = base64.b64encode(f.read_bytes()).decode("ascii")
        out.append(f".ph-{pid}{{background-image:url(data:image/jpeg;base64,{data});background-position:{PHOTO_POS.get(pid, 'center')}}}"
                   f".ph-{pid} .ph-label{{display:none}}")
    return "\n".join(out)


def credits() -> str:
    items = "".join(
        f'<li><strong>{html.escape(p["subject"])}</strong>: <a href="{html.escape(p["page"])}">{html.escape(p["file"])}</a> '
        f'by {html.escape(p["author"])}, <a href="{html.escape(p["license_url"])}">{html.escape(p["license"])}</a>, via Wikimedia Commons</li>'
        for p in PHOTOS.values())
    return f'<section class="credits" aria-labelledby="h-credits"><h2 id="h-credits">Photo credits</h2><ul>{items}</ul></section>'


def font_faces() -> str:
    faces, seen = [], set()
    for opt in (OPTIONS[k] for k in PREVIEW):
        for fam, rel, weight, stretch in (opt["ui_font"], opt["serif_font"]):
            if fam in seen:
                continue
            seen.add(fam)
            data = base64.b64encode((FONTS / rel).read_bytes()).decode("ascii")
            st = f"font-stretch:{stretch};" if stretch else ""
            faces.append(f"@font-face{{font-family:'VH {fam}';src:url(data:font/ttf;base64,{data}) format('truetype');"
                         f"font-weight:{weight};{st}font-style:normal;font-display:block}}")
    return "\n".join(faces)


PAGE_CSS = r"""
:root{--p-bg:#E9E9E5;--p-fg:#17181B;--p-fg2:#55565C;--p-line:#CFCFC9;--p-card:#F6F6F3}
@media (prefers-color-scheme:dark){:root{--p-bg:#0D0D0F;--p-fg:#ECECEF;--p-fg2:#A5A6AD;--p-line:#2C2D31;--p-card:#16171A}}
html{background:var(--p-bg);color:var(--p-fg)}
body{margin:0;font:15px/1.55 'VH Archivo',system-ui,sans-serif}
.credits{margin-top:40px;max-width:90ch;font-size:13px;color:var(--p-fg2)}
.credits h2{font-size:17px;color:var(--p-fg);margin:0 0 8px}
.credits ul{margin:0;padding-left:18px} .credits li{margin:4px 0}
.credits a{color:inherit;text-underline-offset:2px}
::selection{background:#FFE08A;color:#17181B}
.page{max-width:1240px;margin:0 auto;padding:32px 24px 64px}
.page>h1{font-size:28px;line-height:1.2;margin:0 0 8px;letter-spacing:-0.01em}
.lede{max-width:70ch;color:var(--p-fg2);margin:0 0 12px}
.banner{display:inline-block;margin:4px 0 20px;padding:8px 12px;border:1px solid var(--p-line);border-radius:8px;background:var(--p-card);font-weight:600}
.switch{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:8px;padding:12px 0;background:var(--p-bg)}
.switch button{height:40px;padding:0 16px;border:1px solid var(--p-line);border-radius:20px;background:var(--p-card);color:var(--p-fg);font:600 14px/1 inherit;font-family:inherit;cursor:pointer}
.switch button[aria-pressed=true]{background:var(--p-fg);color:var(--p-bg);border-color:var(--p-fg)}
.switch button:focus-visible{outline:2px solid var(--p-fg);outline-offset:2px}
.option{padding:28px 0 12px;border-top:1px solid var(--p-line);margin-top:12px}
.option>h2{font-size:24px;line-height:1.25;margin:0}
.kind{color:var(--p-fg2);margin:2px 0 8px;font-size:14px}
.mood{max-width:70ch;margin:0 0 6px;font-size:17px}
.spec{max-width:90ch;margin:0 0 16px;color:var(--p-fg2);font-size:14px}
.swatches{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px;padding:0;list-style:none}
.swatches li{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--p-fg2)}
.swatches i{width:18px;height:18px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(127,127,127,.35)}
.row-label{margin:18px 0 10px;font-weight:700;font-size:15px}
.frames{display:flex;flex-wrap:wrap;gap:28px}
.frames figure{margin:0}
.frames figcaption{margin-top:8px;font-size:13px;color:var(--p-fg2)}
.foot{margin-top:40px;font-size:13px;color:var(--p-fg2);max-width:90ch}
"""

def swatches(opt: dict, mode: str) -> str:
    t = opt[mode]
    keys = [("pri", "primary"), ("head", "header band"), ("bg", "surface"), ("card", "card"), ("fg", "text"), ("err", "error")]
    items = [f'<li><i style="background:{t[k]}"></i>{label}</li>' for k, label in keys]
    items += [f'<li><i style="background:{c}"></i>{CHART_LABELS[i]}</li>' for i, c in enumerate(t["ch"])]
    return f'<ul class="swatches" aria-label="{mode} key colours">{"".join(items)}</ul>'


def page() -> str:
    sections = []
    for key in PREVIEW:
        opt = OPTIONS[key]
        rows_html = ""
        for mode in ("light", "dark"):
            figs = "".join(
                f'<figure><div class="phone o-{key} m-{mode}">{fn()}<div class="gesture" aria-hidden="true"><span></span></div></div>'
                f'<figcaption>{label} · {mode}{f" · {len(pids)} photo(s), credits below" if pids else ""}</figcaption></figure>'
                for label, fn, pids in SCREENS)
            rows_html += f'<p class="row-label">{mode.capitalize()}</p>{swatches(opt, mode)}<div class="frames">{figs}</div>'
        ui, serif = opt["ui_font"][0], opt["serif_font"][0]
        r = opt["radius"]
        sections.append(f'''<section class="option" data-opt="{key}" aria-labelledby="h-{key}">
  <h2 id="h-{key}">{key.upper()} · {html.escape(opt["name"])}</h2>
  <p class="kind">{html.escape(opt["kind"])}</p>
  <p class="mood">{html.escape(opt["mood"])}</p>
  <p class="spec"><strong>Signature:</strong> {html.escape(opt["signature"])}<br>
  <strong>Type:</strong> {ui} (UI) · {serif} (story headings only), both SIL OFL 1.1 · <strong>Radius:</strong> {r["sm"]} / {r["md"]} / {r["lg"]} / {r["xl"]} dp</p>
  {rows_html}
</section>''')
    fonts = sorted({OPTIONS[k][f][0] for k in PREVIEW for f in ("ui_font", "serif_font")})
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>VoyageHub Option A preview</title>
<style>{font_faces()}
{PAGE_CSS}
{css()}
{photo_css()}</style></head>
<body><main class="page">
<h1>VoyageHub · Option A, Boarding Pass</h1>
<p class="lede">The owner's pick, made photo-first: full-bleed heroes, tall photo cards, soft borderless cards, with the ticket identity kept only on the trip header, the flight card and the budget summary. S06 Home, S19 Trip detail (Plan tab) and S22 Budget tab, light and dark. Scroll inside each phone to see the whole screen.</p>
<p class="banner">Sample content, not real data. Photos: Wikimedia Commons (credits below). The map is a placeholder.</p>
{"".join(sections)}
{credits()}
<p class="foot">Fonts: {", ".join(fonts)}, SIL Open Font License 1.1 (from github.com/google/fonts), embedded in this file. Icons: Lucide, ISC License. Generated {date.today().isoformat()}. Local file, not committed to git.</p>
</main></body></html>'''


def readme() -> tuple[str, int]:
    out, failures = [], 0
    out.append(f"""# VoyageHub theme options

- **Date:** {date.today().isoformat()} · **Status:** **Owner picked A · Boarding Pass** (2026-11-07). [`docs/DESIGN.md`](../../DESIGN.md) is written from Option A and is now the design system; where this README and DESIGN.md differ, DESIGN.md wins. B and C stay documented as the options not taken.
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
""")
    for key, opt in OPTIONS.items():
        ui, serif = opt["ui_font"][0], opt["serif_font"][0]
        out.append(f"\n## Option {key.upper()} · {opt['name']}\n\n*{opt['kind']}*\n\n**Mood:** {opt['mood']}\n\n**Signature move:** {opt['signature']}\n")
        out.append("### Colour tokens\n\n| Role | Used for | Light | Dark |\n|---|---|---|---|")
        for k, role, use in ROLE_NAMES:
            if k in opt["light"]:
                out.append(f"| `{role}` | {use} | `{opt['light'][k]}` | `{opt['dark'][k]}` |")
        for i, name in enumerate(CHART_LABELS):
            out.append(f"| `category.{name.lower()}` | Chart + {'day line ' + str(i + 1) if key == 'b' else 'legend swatch'} | `{opt['light']['ch'][i]}` | `{opt['dark']['ch'][i]}` |")
        for i, (lc, dc) in enumerate(zip(opt["light"].get("day", []), opt["dark"].get("day", []))):
            out.append(f"| `dayLine.{i + 1}` | Day {i + 1} (and {i + 8}) route + rail | `{lc}` | `{dc}` |")
        out.append(f"\n### Type\n\nUI: **{ui}** · Story headings only: **{serif}** · both SIL OFL 1.1. {opt['type_notes']}\n")
        out.append("| Material 3 role | Size / line (sp) | Weight | Tracking |\n|---|---|---|---|")
        for role, (w, s, lh, tr) in opt["type"].items():
            label = f"{role} ({serif})" if role == "storyHeading" else role
            out.append(f"| {label} | {s} / {lh} | {w} | {tr:+.3f} em |")
        r = opt["radius"]
        d = opt["density"]
        out.append(f"\n### Shape, density, elevation\n\n- **Radius (dp):** xs {r['xs']} · sm {r['sm']} · md {r['md']} · lg {r['lg']} · xl {r['xl']} · full (pill)")
        out.append(f"- **Density:** gutter {d['gutter']} · card padding {d['cardPad']} · row gap {d['rowGap']} dp")
        out.append(f"- **Elevation:** {opt['elevation']}")
        out.append("\n### Contrast (WCAG 2.2 AA)\n\n| Pair | Light | Dark | Needs | Result |\n|---|---|---|---|---|")
        for label, fg, bg, lr, dr, minimum, ok in rows(key):
            f = lambda v: "n/a" if v is None else f"{v:.2f}:1"
            out.append(f"| {label} | {f(lr)} | {f(dr)} | {minimum}:1 | {'Pass' if ok else '**FAIL**'} |")
            failures += 0 if ok else 1
        out.append("\n### Borrowed ideas (not copied)\n\n" + "\n".join(f"- {b}" for b in BORROWED[key]))
        out.append("\n### Honest risks\n\n" + "\n".join(f"- {b}" for b in RISKS[key]))
    out.append("""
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
""")
    return "\n".join(out), failures


if __name__ == "__main__":
    target = OUT_DIR
    text, failures = readme()
    if failures:
        print(f"{failures} contrast pair(s) fail AA; nothing written")
        sys.exit(1)
    (target / "preview.html").write_text(page(), encoding="utf-8")
    (target / "README.md").write_text(text, encoding="utf-8")
    print("wrote", target / "preview.html", round((target / "preview.html").stat().st_size / 1e6, 2), "MB")
    print("wrote", target / "README.md")
