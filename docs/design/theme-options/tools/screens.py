"""The three sample screens (S06 Home, S19 Trip detail Plan tab, S22 Budget tab) as shared markup.

Every option renders the same DOM; option CSS supplies type, palette, density and the signature move.
Sample content only: mixed Indian and international cities, INR and EUR. Photos: Wikimedia Commons (see photos.json).
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ICON_DIR = HERE.parent / "assets" / "icons"
PHOTOS = {p["id"]: p for p in json.loads((HERE / "photos.json").read_text(encoding="utf-8"))}
_cache: dict[str, str] = {}


def ic(name: str, cls: str = "") -> str:
    if name not in _cache:
        svg = (ICON_DIR / f"{name}.svg").read_text(encoding="utf-8")
        inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S)
        if not inner:
            raise ValueError(f"bad icon {name}")
        _cache[name] = re.sub(r"\s+", " ", inner.group(1)).strip()
    return f'<svg class="ic {cls}" viewBox="0 0 24 24" aria-hidden="true">{_cache[name]}</svg>'


def photo(pid: str, cls: str = "") -> str:
    """A photo area. Real image comes from CSS (.ph-<id>, embedded once); the label shows only if it is missing."""
    p = PHOTOS[pid]
    alt = f"Photo of {p['subject']} by {p['author']}, {p['license']}"
    return f'<div class="ph ph-{pid} {cls}" role="img" aria-label="{alt}"><span class="ph-label">{ic("image")}{p["subject"]}</span></div>'


STATUS = '<div class="sb"><span>9:41</span><span class="sb-icons"><i></i><i></i><i></i></span></div>'


def home() -> str:
    # Home rules (see README): featured hero rotates from an owner-curated set; the selected chip filters the rows;
    # no destination repeats on one screen (hero Goa, Cities row, story Hanoi; Lisbon is only the trip cover).
    selected = "Cities"
    chips = "".join(f'<button class="chip{" is-on" if c == selected else ""}" aria-pressed="{str(c == selected).lower()}">{c}</button>'
                    for c in ["Cities", "Beaches", "Mountains", "Islands", "Food trips"])
    picks = [("jaipur", "Jaipur", "India", "Oct–Mar"), ("istanbul", "Istanbul", "Türkiye", "Apr–Jun"),
             ("kyoto", "Kyoto", "Japan", "Mar–May, Oct–Nov")]
    on_screen = ["goa"] + [p[0] for p in picks] + ["story-hanoi"]
    places = [pid.removeprefix("story-") for pid in on_screen]
    assert len(places) == len(set(places)), "a destination repeats on Home"
    cards = "".join(
        f'''<article class="dcard">{photo(pid)}
        <button class="icon-btn on-photo heart" aria-label="Save {city}">{ic("heart")}</button>
        <div class="dcard-text"><h3 class="t-titleMedium">{city}</h3><p class="t-bodySmall">{country} · Best {best}</p></div></article>'''
        for pid, city, country, best in picks)
    return f'''<div class="screen">
  <header class="home-hero">{photo("goa")}
    <div class="hero-top">{STATUS}<div class="appbar"><span class="wordmark">VoyageHub</span></div>
      <h1 class="t-titleLarge greet">Good evening, Priya</h1></div>
    <button class="icon-btn on-photo heart hero-heart" aria-label="Save Goa">{ic("heart")}</button>
    <div class="hero-text"><span class="tag tag-photo">Featured</span>
      <h2 class="t-displaySmall">Goa</h2><p class="t-bodyMedium">India · Best Nov–Feb</p></div>
  </header>
  <label class="search search-float">{ic("search")}<span>Search cities and countries</span></label>
  <div class="chips" role="group" aria-label="Category">{chips}</div>
  <section class="sec">
    <div class="sec-head"><h2 class="t-titleMedium">Popular cities</h2><a class="link t-labelLarge" href="#">See all</a></div>
    <div class="carousel">{cards}</div>
  </section>
  <section class="sec">
    <div class="sec-head"><h2 class="t-titleMedium">Collections</h2><a class="link t-labelLarge" href="#">See all</a></div>
    <div class="cols">
      <article class="coll">{photo("snow-sun")}<div class="coll-text"><h3 class="t-titleSmall">Snow &amp; Sun</h3><p class="t-bodySmall">8 places</p></div></article>
      <article class="coll">{photo("foodie")}<div class="coll-text"><h3 class="t-titleSmall">Foodie Paradise</h3><p class="t-bodySmall">12 places</p></div></article>
    </div>
  </section>
  <section class="sec">
    <div class="sec-head"><h2 class="t-titleMedium">Stories</h2></div>
    <article class="story">{photo("story-hanoi")}
      <div class="story-body"><h3 class="story-h">Three slow days in Hanoi’s Old Quarter</h3>
      <p class="t-bodySmall">Things to do · Food</p>
      <p class="ai-line t-labelSmall">{ic("sparkles")}Drafted with AI, reviewed by VoyageHub</p></div>
    </article>
  </section>
  <nav class="tabbar" aria-label="Main">
    <a class="tab is-on" href="#" aria-current="page"><span class="tab-ind">{ic("house")}</span><span>Home</span></a>
    <a class="tab" href="#"><span class="tab-ind">{ic("compass")}</span><span>Explore</span></a>
    <a class="tab tab-plan" href="#"><span class="plan-btn">{ic("plus")}</span><span>Plan</span></a>
    <a class="tab" href="#"><span class="tab-ind">{ic("luggage")}</span><span>Trips</span></a>
    <a class="tab" href="#"><span class="tab-ind">{ic("user")}</span><span>Profile</span></a>
  </nav>
</div>'''


def _facts(items: list[tuple[str, str]], cls: str = "") -> str:
    inner = "".join(f'<div class="fact"><span class="flabel">{k}</span><span class="fval">{v}</span></div>' for k, v in items)
    return f'<div class="facts {cls}">{inner}</div>'


def _tabs(active: str) -> str:
    return '<div class="tabs" role="tablist">' + "".join(
        f'<button role="tab" aria-selected="{str(t == active).lower()}">{t}</button>' for t in ["Plan", "Budget", "Packing"]) + "</div>"


MAP = '''<div class="map"><svg viewBox="0 0 328 168" role="img" aria-label="Map placeholder: day 2 route with 3 numbered stops">
  <rect class="m-ground" width="328" height="168"/>
  <path class="m-street" d="M0 40 L328 18 M0 112 L328 96 M70 0 L96 168 M210 0 L236 168 M0 150 C120 130 200 160 328 138"/>
  <path class="m-casing" d="M44 128 C 92 118 108 66 160 74 S 252 44 286 46"/>
  <path class="m-route" d="M44 128 C 92 118 108 66 160 74 S 252 44 286 46"/>
  <g class="m-pin" transform="translate(44 128)"><circle r="11"/><rect x="-11" y="-11" width="22" height="22"/><text dy="4">1</text></g>
  <g class="m-pin" transform="translate(160 74)"><circle r="11"/><rect x="-11" y="-11" width="22" height="22"/><text dy="4">2</text></g>
  <g class="m-pin" transform="translate(286 46)"><circle r="11"/><rect x="-11" y="-11" width="22" height="22"/><text dy="4">3</text></g>
  <text class="m-label" x="10" y="160">Map placeholder</text>
</svg></div>'''


def trip() -> str:
    days = [("1", "Fri 12"), ("2", "Sat 13"), ("3", "Sun 14"), ("4", "Mon 15")]
    day_btns = "".join(
        f'<button class="day{" is-on" if n == "2" else ""}" role="tab" aria-selected="{str(n == "2").lower()}" '
        f'aria-label="Day {n}, {d}" style="--day:var(--day{(int(n) - 1) % 7 + 1})">'  # days 8-14 reuse the 7 colours; the number tells them apart
        f'<span class="day-dot"></span><span class="day-k">Day</span><span class="day-num t-headlineSmall">{n}</span>'
        f'<span class="day-d">{d}</span></button>' for n, d in days)
    stops = [
        ("1", "09:30", "Belém Tower", "landmark", "Sight · about 1.5 h", "€24.00", True, True),
        ("2", "12:30", "Lunch in Alfama: grilled sardines", "utensils", "Food · about 1 h", "€30.00", True, True),
        ("3", "15:00", "Tram 28 across the old town", "tram-front", "Transport · about 40 min", "€6.20", True, True),
        ("", "18:30", "Sunset at a miradouro", "sunset", "Free · no location yet", "", False, False),
    ]
    items = ""
    for i, (n, t, title, icon, meta, cost, ai, pin) in enumerate(stops):
        tag = f'<span class="tag">{ic("sparkles")}AI suggestion</span>' if ai else f'<span class="tag">{ic("pencil")}Added by you</span>'
        mark = (f'<span class="stop">{n}</span><span class="stop-tile" data-n="{n}">{ic(icon)}</span>' if pin else
                f'<span class="stop stop-nopin">{ic("map-pin-off")}</span><span class="stop-tile stop-nopin">{ic(icon)}</span>')
        cost_html = f'<p class="cost t-bodySmall">Estimated <span class="fig t-labelLarge">{cost}</span></p>' if cost else ""
        is_next = i == 0  # in the app: only on today's plan during the trip
        cls = "tl-item" + (" is-next" if is_next else "") + ("" if pin else " is-nopin")
        nxt = '<span class="tag tag-next">Next stop</span>' if is_next else ""
        items += f'''<li class="{cls}"><div class="tl-mark">{mark}</div><div class="tl-body">
          <div class="tl-top"><span class="time t-labelLarge">{t}</span><span class="tags">{nxt}{tag}</span></div>
          <h3 class="t-titleSmall">{title}</h3><p class="t-bodySmall muted meta">{ic(icon, "meta-ic")}{meta}</p>{cost_html}</div></li>'''
    sugg = "".join(f'<button class="sugg-btn">{ic(i)}<span>{n}</span></button>' for i, n in
                   [("bed-double", "Stay"), ("utensils", "Food"), ("ticket", "Activities"), ("tram-front", "Transport")])
    return f'''<div class="screen">
  <div class="cover">{photo("lisbon")}{STATUS}
    <div class="cover-bar"><button class="icon-btn on-photo" aria-label="Back">{ic("arrow-left")}</button><span class="grow"></span>
    <button class="icon-btn on-photo" aria-label="Share trip">{ic("share-2")}</button><button class="icon-btn on-photo" aria-label="More">{ic("ellipsis-vertical")}</button></div>
  </div>
  <section class="trip-card">
    <div class="trip-head"><h1 class="t-headlineSmall">Lisbon, Portugal</h1><p class="t-bodySmall sub">From Mumbai</p></div>
    {_facts([("Dates", "12–15 Mar 2027"), ("Days", "4"), ("Travellers", "2")])}
    <p class="offline t-labelMedium">{ic("circle-check")}Available offline</p>
  </section>
  {_tabs("Plan")}
  <div class="days" role="tablist" aria-label="Days">{day_btns}</div>
  {MAP}
  <p class="note t-bodySmall">{ic("map-pin-off")}1 stop has no location yet</p>
  <h2 class="sr-only">Day 2 plan, Saturday 13 March</h2>
  <ol class="tl" style="--day:var(--day2)">{items}</ol>
  <article class="flight card">
    <div class="band">{ic("plane")}<span class="t-labelLarge">Getting there</span></div>
    <div class="flight-main">
      {_facts([("From", "Mumbai"), ("To", "Lisbon"), ("Fetched", "2 Mar 2027")])}
    </div>
    <div class="perf"></div>
    <div class="flight-stub"><div><span class="flabel">Lowest fare</span><p><span class="fig t-titleLarge">₹48,200</span> <span class="t-bodySmall muted">per person</span></p></div>
    <a class="btn btn-tonal" href="#">Check flights{ic("arrow-up-right")}</a></div>
  </article>
  <section class="sec"><div class="sec-head"><h2 class="t-titleMedium">Suggestions</h2></div><div class="sugg">{sugg}</div></section>
  <div class="end-space"></div>
</div>'''


CATS = [  # name, planned, spent (INR rupees, sample)
    ("Stay", 42000, 41800),
    ("Food", 18000, 24900),
    ("Activities", 9000, 8700),
    ("Transport", 6000, 6000),
    ("Flights", 45000, 45000),
]


def inr(n: int) -> str:
    """Indian digit grouping (1,20,000), as Intl en-IN does."""
    s = str(abs(n))
    head, tail = s[:-3], s[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    body = ",".join(groups + [tail]) if groups else tail
    return ("−" if n < 0 else "") + "₹" + body


assert inr(120000) == "₹1,20,000" and inr(126400) == "₹1,26,400" and inr(6400) == "₹6,400" and inr(-6400) == "−₹6,400"
assert sum(c[1] for c in CATS) == 120000 and sum(c[2] for c in CATS) == 126400


def budget() -> str:
    planned_total, spent_total = 120000, 126400
    scale = max(max(c[1], c[2]) for c in CATS)  # one fixed scale for every category row
    stack = "".join(f'<span style="flex:{p};background:var(--ch{i + 1})"></span>' for i, (_, p, _) in enumerate(CATS))
    rows = ""
    for i, (name, p, s) in enumerate(CATS):
        within = min(p, s) / scale * 100
        over = max(0, s - p) / scale * 100
        tick = p / scale * 100
        status = (f'<span class="err t-labelMedium">{ic("circle-exclamation-point")}Over by {inr(s - p)}</span>' if s > p
                  else f'<span class="muted t-bodySmall">of {inr(p)}</span>')
        rows += f'''<li class="cat"><span class="sw" style="background:var(--ch{i + 1})"></span>
          <span class="cat-name t-labelLarge">{name}</span><span class="cat-val"><span class="fig t-labelLarge">{inr(s)}</span> {status}</span>
          <span class="bar"><span class="bar-in" style="width:{within:.1f}%;background:var(--ch{i + 1})"></span><span class="bar-over" style="width:{over:.1f}%"></span><span class="bar-tick" style="left:{tick:.1f}%"></span></span></li>'''
    tick = planned_total / spent_total * 100
    expenses = [
        ("Sat 13 Mar", [("Dinner in Alfama", "Food", "utensils", 2, "€38.00", "≈ ₹3,450"), ("Tram 28 tickets", "Transport", "tram-front", 4, "€6.20", "≈ ₹563")]),
        ("Fri 12 Mar", [("Hostel, 3 nights", "Stay", "bed-double", 1, "₹41,800", "")]),
    ]
    exp_html = ""
    for day, items in expenses:
        lis = "".join(
            f'''<li class="xrow"><span class="xic" style="--c:var(--ch{c})">{ic(icon)}</span>
            <div class="xmain"><p class="t-titleSmall">{t}</p><p class="t-bodySmall muted">{cat}</p></div>
            <div class="xamt"><p class="fig t-titleSmall">{amt}</p>{f'<p class="t-bodySmall muted">{conv}</p>' if conv else ''}</div></li>'''
            for t, cat, icon, c, amt, conv in items)
        exp_html += f'<h3 class="xday t-labelLarge">{day}</h3><ul class="xlist">{lis}</ul>'
    return f'''<div class="screen">
  <header class="appbar detail">{STATUS}<div class="detail-row"><button class="icon-btn" aria-label="Back">{ic("arrow-left")}</button>
    <div><h1 class="t-titleMedium">Lisbon, Portugal</h1><p class="t-bodySmall muted">12–15 Mar 2027 · 2 travellers</p></div></div></header>
  {_tabs("Budget")}
  <article class="sum card">
    <div class="band">{ic("wallet")}<span class="t-labelLarge">Trip budget · INR</span></div>
    <div class="sum-main">
      <p class="t-labelLarge muted sum-label">Spent so far</p>
      <p class="spent"><span class="fig t-displayMedium">{inr(spent_total)}</span></p>
      <p class="t-bodyMedium muted">of <span class="fig">{inr(planned_total)}</span> for 2 people, 4 days</p>
      <div class="progress" role="img" aria-label="Spent 105% of the trip budget"><span class="p-in" style="width:{tick:.1f}%"></span><span class="p-over" style="width:{100 - tick:.1f}%"></span><span class="p-tick" style="left:{tick:.1f}%"></span></div>
      <p class="over t-labelLarge">{ic("circle-exclamation-point")}Over budget by {inr(spent_total - planned_total)}</p>
    </div>
    <div class="perf"></div>
    {_facts([("Per person per day", inr(15000)), ("Left to spend", inr(planned_total - spent_total))], "sum-facts")}
  </article>
  <section class="sec card cats-card">
    <div class="sec-head"><h2 class="t-titleMedium">Planned vs spent</h2></div>
    <div class="stack" role="img" aria-label="Planned budget split: Stay, Food, Activities, Transport, Flights">{stack}</div>
    <ul class="cats">{rows}</ul>
    <p class="t-bodySmall muted scale-note">All bars share one scale. The tick marks each planned amount.</p>
  </section>
  <section class="sec">
    <div class="sec-head"><h2 class="t-titleMedium">Expenses</h2></div>
    <div class="seg" role="tablist"><button role="tab" aria-selected="true">By date</button><button role="tab" aria-selected="false">By category</button></div>
    {exp_html}
    <p class="rate t-bodySmall muted">Converted at €1 = ₹90.80, rate from 12 Mar 2027</p>
    <a class="row-link" href="#">{ic("chart-column")}<span class="t-labelLarge">Spending insights</span>{ic("chevron-right")}</a>
  </section>
  <div class="end-space"></div>
  <button class="fab">{ic("plus")}<span>Add expense</span></button>
</div>'''


# (label, render, photo ids used, for the frame's credit line)
SCREENS = [
    ("S06 Home", home, ["goa", "jaipur", "istanbul", "kyoto", "snow-sun", "foodie", "story-hanoi"]),
    ("S19 Trip detail · Plan tab", trip, ["lisbon"]),
    ("S22 Budget tab", budget, []),
]
