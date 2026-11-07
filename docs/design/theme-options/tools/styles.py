"""CSS for the preview: base components (token-driven) plus one block per option for its signature move."""
from tokens import OPTIONS

TOKEN_MAP = {  # css var -> token key
    "bg": "bg", "card": "card", "c1": "c1", "c2": "c2", "fg": "fg", "fg2": "fg2", "line": "line", "line2": "line2",
    "pri": "pri", "onpri": "onpri", "pric": "pric", "onpric": "onpric", "fig": "fig", "head": "head",
    "onhead": "onhead", "onhead2": "onhead2", "err": "err", "onerr": "onerr", "errc": "errc", "onerrc": "onerrc",
    "ok": "ok", "warn": "warn", "photo": "photo", "photoInk": "photoInk", "map": "map", "route": "route",
    "routeBg": "routeBg", "pin": "pin", "onpin": "onpin", "scrim": "scrim", "heroScrim": "heroScrim",
    "ink": "ink", "onink": "onink",
}


def option_vars() -> str:
    out = []
    for key, opt in OPTIONS.items():
        ui, serif = opt["ui_font"][0], opt["serif_font"][0]
        base = [f"--f-ui:'VH {ui}',system-ui,sans-serif", f"--f-serif:'VH {serif}',Georgia,serif",
                f"--gutter:{opt['density']['gutter']}px", f"--cardPad:{opt['density']['cardPad']}px",
                f"--rowGap:{opt['density']['rowGap']}px"]
        base += [f"--r-{k}:{v}px" for k, v in opt["radius"].items()]
        for role, (w, size, lh, tr) in opt["type"].items():
            fam = "var(--f-serif)" if role == "storyHeading" else "var(--f-ui)"
            base += [f"--ts-{role}:{w} {size}px/{lh}px {fam}", f"--tr-{role}:{tr}em"]
        out.append(f".o-{key}{{{';'.join(base)}}}")
        for mode in ("light", "dark"):
            t = opt[mode]
            decl = [f"--{css}:{t[k]}" for css, k in TOKEN_MAP.items() if k in t]
            decl += [f"--ch{i + 1}:{c}" for i, c in enumerate(t["ch"])]
            decl += [f"--day{i + 1}:{c}" for i, c in enumerate(t.get("day", []))]
            decl.append(f"color-scheme:{mode}")
            out.append(f".o-{key}.m-{mode}{{{';'.join(decl)}}}")
    return "\n".join(out)


def type_classes() -> str:
    roles = next(iter(OPTIONS.values()))["type"].keys()
    return "\n".join(f".t-{r}{{font:var(--ts-{r});letter-spacing:var(--tr-{r})}}" for r in roles)


BASE = r"""
*{box-sizing:border-box}
.phone{position:relative;width:360px;height:760px;border-radius:32px;overflow:hidden;background:var(--bg);color:var(--fg);
  font:var(--ts-bodyMedium);font-family:var(--f-ui);box-shadow:0 0 0 1px rgba(0,0,0,.12),0 12px 32px rgba(0,0,0,.16);flex:none}
.phone p,.phone h1,.phone h2,.phone h3,.phone ol,.phone ul{margin:0}
.phone button{font-family:inherit;cursor:pointer}
.phone ::selection{background:var(--pric);color:var(--onpric)}
.phone :focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.screen{height:100%;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}
.gesture{position:absolute;left:0;right:0;bottom:0;height:18px;display:grid;place-items:center;pointer-events:none}
.gesture span{width:108px;height:4px;border-radius:2px;background:var(--fg);opacity:.5}
.ic{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.muted{color:var(--fg2)} .err{color:var(--err)}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fig{font-variant-numeric:tabular-nums;color:var(--fig)}
.sb{display:flex;justify-content:space-between;align-items:center;height:28px;padding:0 20px;font:600 12px/1 var(--f-ui);font-variant-numeric:tabular-nums}
.sb-icons{display:flex;gap:4px} .sb-icons i{width:12px;height:10px;border-radius:2px;background:currentColor;opacity:.85}
.sb-icons i:first-child{clip-path:polygon(0 100%,100% 0,100% 100%)}
/* placeholders */
.ph{position:relative;background:var(--photo) center/cover no-repeat;display:flex;align-items:center;justify-content:center}
.ph-label{display:flex;gap:6px;align-items:center;padding:6px 10px;color:var(--photoInk);font:var(--ts-labelSmall);letter-spacing:normal}
.ph-label .ic{width:14px;height:14px}
/* app bars, home */
.home-top{padding-bottom:14px}
.appbar{height:48px;display:flex;align-items:center;padding:0 var(--gutter)}
.wordmark{font:750 21px/1 var(--f-ui);letter-spacing:-0.02em}
.greet{padding:6px var(--gutter) 12px}
.search{display:flex;gap:12px;align-items:center;height:48px;margin:0 var(--gutter);padding:0 16px;background:var(--c2);
  border-radius:var(--r-search);color:var(--fg2);font:var(--ts-bodyLarge)}
.chips{display:flex;gap:8px;overflow-x:auto;padding:12px var(--gutter) 2px;scrollbar-width:none}
.chip{flex:none;height:36px;padding:0 14px;border:1px solid var(--line);border-radius:var(--r-chip);background:transparent;color:var(--fg);font:var(--ts-labelLarge)}
.sec{padding:20px var(--gutter) 0}
.sec-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}
.link{color:var(--link);text-decoration:none}
.card{background:var(--card);border-radius:var(--r-lg);border:var(--card-border);box-shadow:var(--e1)}
.hero{position:relative;height:216px;border-radius:var(--r-lg);overflow:hidden}
.hero .ph{height:100%;align-items:flex-start;padding-top:56px}
.hero-text{position:absolute;left:0;right:0;bottom:0;padding:44px 16px 14px;color:#fff;background:linear-gradient(to top,var(--scrim) 62%,transparent)}
.tag{display:inline-flex;gap:4px;align-items:center;height:24px;padding:0 8px;border-radius:var(--r-tag);background:var(--c1);color:var(--fg2);
  font:var(--ts-labelSmall);white-space:nowrap}
.tag .ic{width:12px;height:12px}
.tag-photo{position:absolute;top:12px;left:12px;background:var(--card);color:var(--fg)}
.icon-btn{width:48px;height:48px;border:0;border-radius:50%;display:grid;place-items:center;background:transparent;color:var(--fg)}
.on-photo{color:#fff;background:radial-gradient(circle,var(--scrim) 0 19px,transparent 20px)}
.heart{position:absolute;top:4px;right:4px}
.carousel{display:flex;gap:12px;overflow-x:auto;margin:0 calc(var(--gutter) * -1);padding:0 var(--gutter) 6px;scrollbar-width:none}
.dcard{position:relative;flex:none;width:150px;background:var(--card);border-radius:var(--r-md);overflow:hidden;border:var(--card-border);box-shadow:var(--e1)}
.dcard .ph{height:110px}
.dcard-body{padding:10px;--perf-inset:10px}
.dcard-stub{display:flex;justify-content:space-between;align-items:center}
.perf{height:1px;background:var(--line2);margin:10px calc(var(--perf-inset,0px) * -1)}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.coll{position:relative;height:120px;border-radius:var(--r-md);overflow:hidden}
.coll .ph{height:100%;align-items:flex-start;padding-top:24px}
.coll-text{position:absolute;left:0;right:0;bottom:0;padding:26px 12px 10px;color:#fff;background:linear-gradient(to top,var(--scrim) 58%,transparent)}
.story{overflow:hidden} .story .ph{height:118px}
.story-body{padding:var(--cardPad)}
.story-h{font:var(--ts-storyHeading);letter-spacing:var(--tr-storyHeading);margin-bottom:6px;text-wrap:balance}
.ai-line{display:flex;gap:6px;align-items:center;margin-top:10px;color:var(--fg2)} .ai-line .ic{width:14px;height:14px}
.tabbar{position:sticky;bottom:0;display:grid;grid-template-columns:repeat(5,1fr);margin-top:20px;padding:10px 0 24px;
  background:var(--navbg);border-top:var(--nav-border)}
.tab{display:flex;flex-direction:column;align-items:center;gap:4px;color:var(--fg2);text-decoration:none;font:var(--ts-labelMedium)}
.tab-ind{width:56px;height:32px;border-radius:16px;display:grid;place-items:center}
.tab.is-on{color:var(--fg)} .tab.is-on .tab-ind{background:var(--ind);color:var(--onind)}
.plan-btn{width:56px;height:32px;border-radius:var(--r-plan);display:grid;place-items:center;background:var(--pri);color:var(--onpri)}
/* trip detail */
.cover{position:relative;height:300px}
.cover .ph{height:100%}
.cover .sb{position:absolute;top:0;left:0;right:0;color:#fff;background:linear-gradient(var(--scrim),transparent)}
.cover-bar{position:absolute;top:28px;left:4px;right:4px;display:flex}
.grow{flex:1}
.trip-card{padding:16px var(--gutter) 4px}
.trip-head .sub{color:var(--fg2);margin-top:2px}
.facts{display:flex;gap:24px;margin-top:12px}
.fact{display:flex;flex-direction:column-reverse;gap:2px}
.flabel{font:var(--ts-labelSmall);letter-spacing:var(--tr-labelSmall);color:var(--fg2)}
.fval{font:var(--ts-titleMedium);font-variant-numeric:tabular-nums}
.offline{display:flex;gap:6px;align-items:center;margin-top:12px;color:var(--ok)} .offline .ic{width:16px;height:16px}
.tabs{position:sticky;top:0;z-index:3;display:flex;margin-top:8px;padding:0 var(--gutter);background:var(--bg);border-bottom:1px solid var(--line2)}
.tabs button{position:relative;flex:1;height:48px;border:0;background:none;color:var(--fg2);font:var(--ts-titleSmall)}
.tabs [aria-selected=true]{color:var(--tabOn)}
.tabs [aria-selected=true]::after{content:"";position:absolute;left:22%;right:22%;bottom:0;height:3px;border-radius:3px 3px 0 0;background:var(--tabInd)}
.days{display:flex;gap:8px;overflow-x:auto;padding:12px var(--gutter);scrollbar-width:none}
.day{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:76px;padding:8px 12px;border:1px solid var(--line2);
  border-radius:var(--r-day);background:var(--card);color:var(--fg);text-align:left}
.day-dot{display:none}
.day-n{font:var(--ts-labelLarge)} .day-d{font:var(--ts-bodySmall);color:var(--fg2)}
.day.is-on{background:var(--pri);border-color:var(--pri);color:var(--onpri)} .day.is-on .day-d{color:var(--onpri)}
.map{margin:0 var(--gutter);border-radius:var(--r-md);overflow:hidden;border:1px solid var(--line2)}
.map svg{display:block;width:100%;height:auto}
.m-ground{fill:var(--map)} .m-street{fill:none;stroke:var(--card);stroke-width:5;opacity:.8}
.m-casing{display:none;fill:none;stroke:var(--routeBg);stroke-width:12;stroke-linecap:round}
.m-route{fill:none;stroke:var(--route);stroke-width:4;stroke-linecap:round}
.m-pin circle{fill:var(--pin)} .m-pin rect{display:none}
.m-pin text{fill:var(--onpin);font:700 12px var(--f-ui);text-anchor:middle}
.m-label{fill:var(--photoInk);font:600 10px var(--f-ui)}
.note{display:flex;gap:6px;align-items:center;padding:8px var(--gutter) 0;color:var(--fg2)} .note .ic{width:16px;height:16px}
.tl{list-style:none;margin-top:16px;padding:0 var(--gutter)}
.tl-item{position:relative;display:grid;grid-template-columns:36px 1fr;gap:12px;padding-bottom:18px}
.tl-item::before{content:"";position:absolute;left:17px;top:30px;bottom:-2px;width:2px;background:var(--rail)}
.tl-item:last-child::before{display:none}
.tl-item:has(+ .is-nopin)::before{background:repeating-linear-gradient(var(--rail) 0 4px,transparent 4px 8px)}
.stop{position:relative;z-index:1;width:28px;height:28px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:var(--pri);color:var(--onpri);font:var(--ts-labelLarge)}
.stop .ic{width:14px;height:14px}
.stop.stop-nopin{background:var(--bg);border:2px dashed var(--line);color:var(--fg2)}
.stop-tile{display:none}
.tl-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:2px}
.time{font-variant-numeric:tabular-nums}
.meta{display:flex;gap:6px;align-items:center;margin-top:2px} .meta-ic{width:14px;height:14px}
.cost{margin-top:4px;color:var(--fg2)}
.flight{margin:2px var(--gutter) 0;padding:var(--cardPad);--perf-inset:var(--cardPad)}
.flight-main{display:flex;gap:12px;align-items:flex-start} .flight-ic{color:var(--fg2);margin-top:2px}
.flight-stub{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px}
.flight-stub p{white-space:nowrap}
.btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;border:0;border-radius:var(--r-btn);font:var(--ts-labelLarge);text-decoration:none;white-space:nowrap}
.btn .ic{width:16px;height:16px}
.btn-tonal{background:var(--pric);color:var(--onpric)}
.sugg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.sugg-btn{display:flex;flex-direction:column;align-items:center;gap:6px;min-height:72px;padding:12px 2px;border:1px solid var(--line2);border-radius:var(--r-md);
  background:var(--card);color:var(--fg);font:var(--ts-labelMedium)}
/* FAB clearance: a scrolling screen ends with the FAB's inset + height + 16dp, so the FAB never covers the last row */
.screen{--fab-h:56px;--fab-inset:30px}
.end-space{height:calc(var(--fab-inset) + var(--fab-h) + 16px)}
.tags{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}
/* photo-first home: full-bleed hero, floating search, tall photo cards, photo story */
.home-hero{position:relative;height:460px;color:#fff}
.home-hero>.ph{position:absolute;inset:0}
/* the scrim belongs to the text it protects, so text never sits on a bare photo */
.hero-top{position:relative;z-index:1;padding-bottom:40px;background:linear-gradient(var(--scrim) 0,var(--scrim) 68%,transparent)}
.home-hero .hero-text{position:absolute;left:0;right:0;bottom:0;z-index:1;padding:64px var(--gutter) 40px;background:linear-gradient(transparent,var(--scrim) 42%)}
.home-hero .tag-photo{position:static;margin-bottom:8px}
.hero-heart{top:auto;bottom:44px;right:8px;z-index:1}
.search-float{position:relative;z-index:2;margin:-28px var(--gutter) 0;background:var(--card);box-shadow:var(--e2)}
.dcard{width:156px;height:228px}
.dcard>.ph{position:absolute;inset:0;height:auto}
.dcard-text{position:absolute;left:0;right:0;bottom:0;padding:44px 12px 12px;color:#fff;background:linear-gradient(transparent,var(--scrim) 50%)}
.coll{height:168px}
.story{position:relative;height:248px;border-radius:var(--r-lg);overflow:hidden}
.story>.ph{position:absolute;inset:0;height:auto}
.story .story-body{position:absolute;left:0;right:0;bottom:0;padding:56px var(--cardPad) var(--cardPad);color:#fff;background:linear-gradient(transparent,var(--scrim) 42%)}
.story .ai-line{color:#fff}
/* budget */
.appbar.detail{display:block;height:auto;padding:0;background:var(--bg)}
.detail-row{display:flex;align-items:center;gap:4px;padding:2px 8px 8px}
.sum{margin:14px var(--gutter) 0;overflow:hidden}
.band{display:none}
.sum-main{padding:var(--cardPad) var(--cardPad) 4px}
.spent{margin:2px 0}
.progress{position:relative;display:flex;gap:2px;height:10px;margin:16px 0 12px}
.p-in{background:var(--progress);border-radius:5px 0 0 5px} .p-over{background:var(--err);border-radius:0 5px 5px 0}
.p-tick{position:absolute;top:-5px;bottom:-5px;width:2px;margin-left:-2px;background:var(--fg)}
.over{display:flex;gap:6px;align-items:center;color:var(--err)} .over .ic{width:18px;height:18px}
.sum .perf{margin:12px 0}
.sum-facts{margin:0;padding:0 var(--cardPad) var(--cardPad)}
.sum-facts .fact:last-child .fval{color:var(--err)}
.sec.card{margin:14px var(--gutter) 0;padding:var(--cardPad)}
.stack{display:flex;gap:2px;height:12px;margin-bottom:14px}
.stack span:first-child{border-radius:6px 0 0 6px} .stack span:last-child{border-radius:0 6px 6px 0}
.cats{list-style:none;padding:0;display:grid;gap:14px}
.cat{display:grid;grid-template-columns:12px auto 1fr;column-gap:8px;row-gap:6px;align-items:center}
.sw{width:12px;height:12px;border-radius:3px}
.cat-val{justify-self:end;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px}
.cat-val .err{display:inline-flex;gap:4px;align-items:center} .cat-val .ic{width:14px;height:14px}
.bar{grid-column:1/-1;position:relative;display:flex;gap:2px;height:8px;border-radius:4px;background:var(--c1)}
.bar-in{height:100%;border-radius:4px 0 0 4px} .bar-over{background:var(--err);border-radius:0 4px 4px 0}
.bar-tick{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:var(--fg)}
.scale-note{margin-top:14px}
.seg{display:flex;margin-bottom:6px;border:1px solid var(--line);border-radius:var(--r-seg);overflow:hidden}
.seg button{flex:1;height:40px;border:0;background:transparent;color:var(--fg);font:var(--ts-labelLarge)}
.seg [aria-selected=true]{background:var(--segOn);color:var(--onSegOn)}
.xday{margin:16px 0 6px;color:var(--fg2)}
.xlist{list-style:none;padding:0;background:var(--card);border-radius:var(--r-lg);border:var(--card-border);box-shadow:var(--e1)}
.xrow{display:flex;gap:12px;align-items:center;padding:12px}
.xrow+.xrow{border-top:1px solid var(--line2)}
.xic{width:40px;height:40px;flex:none;display:grid;place-items:center;border-radius:var(--r-sm);background:var(--c1);color:var(--fg);box-shadow:inset 0 0 0 2px var(--c)}
.xmain{flex:1;min-width:0} .xamt{text-align:right}
.rate{margin-top:10px}
.row-link{display:flex;align-items:center;gap:12px;min-height:56px;margin-top:12px;padding:0 12px;background:var(--card);border-radius:var(--r-lg);
  border:var(--card-border);box-shadow:var(--e1);color:var(--fg);text-decoration:none}
.row-link span{flex:1}
.fab{position:sticky;bottom:var(--fab-inset);z-index:4;display:flex;align-items:center;gap:8px;width:max-content;height:var(--fab-h);margin:calc(var(--fab-h) * -1) 16px 0 auto;padding:0 20px;
  border:0;border-radius:var(--r-fab);background:var(--pri);color:var(--onpri);font:var(--ts-labelLarge);box-shadow:var(--e2)}
"""

OPTION_CSS = r"""
/* A · Boarding Pass: ticket coupons, ruled fare boxes, perforated stubs, carbon-violet figures */
.o-a{--r-search:var(--r-full);--r-chip:var(--r-full);--r-day:var(--r-md);--r-btn:var(--r-full);--r-fab:var(--r-full);--r-seg:var(--r-full);--r-tag:var(--r-full);
  --r-plan:var(--r-full);--card-border:0;--e1:0 1px 2px rgba(10,12,24,.06),0 6px 16px rgba(10,12,24,.07);--e2:0 2px 4px rgba(10,12,24,.08),0 10px 24px rgba(10,12,24,.14);
  --navbg:var(--card);--nav-border:0;
  --ind:var(--pric);--onind:var(--onpric);--link:var(--pri);--tabOn:var(--pri);--tabInd:var(--pri);--progress:var(--pri);--rail:var(--line);
  --segOn:var(--head);--onSegOn:var(--onhead);--focus:var(--pri)}
.o-a.m-dark{--e1:none;--e2:0 10px 24px rgba(0,0,0,.4)}
/* lighter outside the tickets: tonal chips, borderless soft cards */
.o-a .chip{border-color:transparent;background:var(--c2)}
.o-a .chip.is-on{background:var(--pri);color:var(--onpri)}
.o-a .day{border-color:transparent;background:var(--card);box-shadow:var(--e1)}
.o-a .map{border:0;border-radius:var(--r-lg);box-shadow:var(--e1)}
.o-a .dcard,.o-a .coll{border-radius:var(--r-lg)}
.o-a .cats{gap:var(--rowGap)}
.o-a .xrow{padding:var(--rowGap) var(--cardPad)}
/* hero text over busy photos: stronger scrim + a soft shadow (wordmark, greeting) */
.o-a .hero-top{background:linear-gradient(var(--heroScrim) 0,var(--heroScrim) 70%,transparent);text-shadow:0 1px 3px rgba(0,0,0,.45)}
.o-a .wordmark{font-weight:800}
/* per-day route colour (from B): casing + day line, station-ring stops with the number always shown */
.o-a .m-casing{display:block} .o-a .m-route{stroke-width:5}
.o-a .m-pin circle{stroke:var(--route);stroke-width:4}
.o-a .tl-item::before{left:16px;width:4px;background:var(--day)}
.o-a .tl-item:has(+ .is-nopin)::before{background:repeating-linear-gradient(var(--day) 0 5px,transparent 5px 10px)}
.o-a .stop{background:var(--card);color:var(--fg);box-shadow:inset 0 0 0 4px var(--day)}
.o-a .stop.stop-nopin{box-shadow:none}
/* next stop (from C): filled violet marker + tinted row + tag */
.o-a .is-next .stop{width:32px;height:32px;background:var(--pri);color:var(--onpri);box-shadow:0 0 0 4px var(--card),0 0 0 6px var(--day)}
.o-a .is-next .tl-body{margin:-6px 0 0 -6px;padding:8px 10px 10px;border-radius:var(--r-md);background:var(--pric)}
.o-a .is-next .tag{background:var(--card)}
.o-a .is-next .muted,.o-a .is-next .cost{color:var(--onpric)}
.o-a .tag-next{background:var(--pri)!important;color:var(--onpri)}
/* day tabs: small caps DAY + big numeral (from C) + day colour dot */
.o-a .day{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:6px;row-gap:0;min-width:72px;padding:8px 12px}
.o-a .day-dot{display:block;width:10px;height:10px;border-radius:50%;background:var(--day);box-shadow:0 0 0 2px var(--card)}
.o-a .day-k{font:var(--ts-labelSmall);letter-spacing:var(--tr-labelSmall);font-stretch:90%;text-transform:uppercase;color:var(--fg2)}
.o-a .day-num{grid-column:1/-1;font-variant-numeric:tabular-nums}
.o-a .day-d{grid-column:1/-1}
.o-a .day.is-on .day-k{color:var(--onhead2)}
.o-a .sugg-btn{border:0;box-shadow:var(--e1)}
.o-a .xrow+.xrow{border-top:0}
.o-a .tabbar{box-shadow:0 -1px 0 var(--line2)}
/* ticket identity: caps only in fare boxes and day tabs */
.o-a .flabel{text-transform:uppercase;font-stretch:90%}
.o-a .wordmark{font-stretch:88%;letter-spacing:-0.01em}
.o-a .band{display:flex;align-items:center;gap:8px;padding:10px var(--cardPad);background:var(--head);color:var(--onhead)}
.o-a .band .ic{width:18px;height:18px;color:var(--onhead2)}
.o-a .flight{padding:0;overflow:hidden;border-radius:var(--r-ticket);--perf-inset:0px}
.o-a .sum{border-radius:var(--r-ticket)}
.o-a .flight-main{display:block}
.o-a .flight .facts{margin:0;border-top:0}
.o-a .flight .perf{margin:0}
.o-a .flight-stub{padding:4px var(--cardPad) var(--cardPad)}
.o-a .perf{position:relative;height:16px;background:radial-gradient(circle at 0 50%,var(--bg) 7px,transparent 7.5px),radial-gradient(circle at 100% 50%,var(--bg) 7px,transparent 7.5px)}
.o-a .perf::before{content:"";position:absolute;left:12px;right:12px;top:50%;border-top:1.5px dashed var(--line)}
.o-a .facts{gap:0;margin-top:12px;border-top:1px solid var(--line2);border-bottom:1px solid var(--line2)}
.o-a .fact{flex:1;flex-direction:column;gap:2px;padding:8px 10px}
.o-a .fact+.fact{border-left:1px solid var(--line2)}
.o-a .fval{font:var(--ts-titleSmall);font-variant-numeric:tabular-nums;color:var(--fig)}
.o-a .trip-card{position:relative;margin:-44px var(--gutter) 0;padding:0;overflow:hidden;background:var(--card);border-radius:var(--r-ticket);box-shadow:var(--e2)}
.o-a .trip-head{padding:12px var(--cardPad);background:var(--head);color:var(--onhead)}
.o-a .trip-head .sub{color:var(--onhead2)}
.o-a .trip-card .facts{margin:0;border-top:0}
.o-a .offline{margin:0;padding:8px var(--cardPad)}
.o-a .day.is-on{background:var(--head);color:var(--onhead)} .o-a .day.is-on .day-d{color:var(--onhead2)}
.o-a .over{display:inline-flex;padding:4px 10px;border:1.5px solid var(--err);border-radius:var(--r-xs)}
.o-a .sum-facts{margin:0 0 0;padding:0}
.o-a .sum-facts{border-bottom:0}

/* B · Metro Line: each day is a line colour, stops are station rings */
.o-b{--r-search:var(--r-full);--r-chip:var(--r-full);--r-day:var(--r-full);--r-btn:var(--r-full);--r-fab:var(--r-md);--r-seg:var(--r-full);--r-tag:var(--r-full);
  --r-plan:var(--r-full);--card-border:0;--e1:0 1px 3px rgba(16,19,24,.10);--e2:0 4px 12px rgba(16,19,24,.16);--navbg:var(--card);--nav-border:0;
  --ind:var(--pric);--onind:var(--onpric);--link:var(--pri);--tabOn:var(--fg);--tabInd:var(--pri);--progress:var(--fg);
  --segOn:var(--fg);--onSegOn:var(--card);--focus:var(--pri)}
.o-b.m-dark{--e1:none;--e2:none;--card-border:1px solid var(--line2)}
.o-b .day{flex-direction:row;align-items:center;gap:8px;height:44px;min-width:0;padding:0 14px 0 12px}
.o-b .day-dot{display:block;width:12px;height:12px;border-radius:50%;background:var(--day)}
.o-b .day.is-on{background:var(--card);color:var(--fg);border:2px solid var(--day)} .o-b .day.is-on .day-d{color:var(--fg2)}
.o-b .tl-item::before{left:15px;top:0;bottom:0;width:6px;background:var(--day)}
.o-b .tl-item:has(+ .is-nopin)::before{background:repeating-linear-gradient(var(--day) 0 5px,transparent 5px 10px)}
.o-b .tl-item:first-child::before{top:14px}
.o-b .tl-item:last-child::before{display:block;bottom:auto;height:14px}
.o-b .stop{width:26px;height:26px;background:var(--card);border:5px solid var(--day);color:var(--fg);font:var(--ts-labelSmall)}
.o-b .stop.stop-nopin{border:3px dashed var(--line);background:var(--bg)}
.o-b .m-casing{display:block} .o-b .m-route{stroke-width:6}
.o-b .m-pin circle{stroke:var(--route);stroke-width:4}

/* C · Wayfinder: yellow only for wayfinding, black pictogram tiles, larger legible type */
.o-c{--r-search:var(--r-sm);--r-chip:var(--r-sm);--r-day:var(--r-sm);--r-btn:var(--r-sm);--r-fab:var(--r-md);--r-seg:var(--r-sm);--r-tag:var(--r-xs);
  --r-plan:var(--r-sm);--card-border:1px solid var(--line2);--e1:none;--e2:none;--navbg:var(--card);--nav-border:1px solid var(--line2);
  --ind:var(--pri);--onind:var(--onpri);--link:var(--fg);--tabOn:var(--fg);--tabInd:var(--fg);--progress:var(--fg);--rail:var(--fg);
  --segOn:var(--fg);--onSegOn:var(--card);--focus:var(--fg)}
.o-c .link{text-decoration:underline;text-underline-offset:3px}
.o-c .home-top{background:var(--head);color:var(--onhead)}
.o-c .search{background:var(--card);color:var(--fg2);box-shadow:inset 0 0 0 2px var(--ink)}
.o-c .wordmark{font-weight:800}
.o-c .fval{font:var(--ts-titleLarge);font-variant-numeric:tabular-nums}
.o-c .day{align-items:center;min-width:72px;padding:8px 6px;background:var(--c1);border-color:transparent}
.o-c .day.is-on{background:var(--pri);border-color:var(--ink);color:var(--onpri)}
.o-c .stop{display:none}
.o-c .stop-tile{position:relative;display:grid;place-items:center;width:34px;height:34px;margin:0 auto;border-radius:var(--r-xs);background:var(--ink);color:var(--onink)}
.o-c .stop-tile .ic{width:18px;height:18px}
.o-c .stop-tile::after{content:attr(data-n);position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;
  background:var(--card);color:var(--fg);box-shadow:inset 0 0 0 1.5px var(--fg);font:var(--ts-labelSmall)}
.o-c .stop-tile.stop-nopin{background:var(--bg);color:var(--fg2);box-shadow:inset 0 0 0 2px var(--line)}
.o-c .stop-tile.stop-nopin::after{display:none}
.o-c .is-next .stop-tile{background:var(--pri);color:var(--onpri);box-shadow:inset 0 0 0 2px var(--ink)}
.o-c .tl-item::before{top:36px}
.o-c .m-pin circle{display:none} .o-c .m-pin rect{display:block;fill:var(--pin);stroke:var(--ink);stroke-width:2;rx:2}
.o-c .xic{background:var(--ink);color:var(--onink);box-shadow:none}
.o-c .fab{box-shadow:inset 0 0 0 2px var(--ink)}
"""


def css() -> str:
    return "\n".join([option_vars(), type_classes(), BASE, OPTION_CSS])
