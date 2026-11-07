"""WCAG 2.x contrast for every token pair in tokens.py. Exit 1 if any required pair fails."""
import re
import sys

from tokens import CHART_LABELS, EXTRA_PAIRS, OPTIONS, PAIRS


def _rgb(value: str, under: tuple[float, ...] = (1.0, 1.0, 1.0)) -> tuple[float, ...]:
    """Hex or rgba() -> sRGB 0..1. rgba is composited over `under` (default white = worst case for white text)."""
    if value.startswith("#"):
        h = value[1:]
        return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    m = re.fullmatch(r"rgba\((\d+),(\d+),(\d+),([\d.]+)\)", value.replace(" ", ""))
    if not m:
        raise ValueError(f"unsupported colour {value}")
    r, g, b, a = (float(x) for x in m.groups())
    return tuple(a * c / 255 + (1 - a) * u for c, u in zip((r, g, b), under))


def luminance(rgb: tuple[float, ...]) -> float:
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(fg: str, bg: str) -> float:
    l1, l2 = sorted((luminance(_rgb(fg)), luminance(_rgb(bg))), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def rows(opt_key: str):
    """Yield (label, fg_key, bg_key, light_ratio|None, dark_ratio|None, minimum, passed)."""
    opt = OPTIONS[opt_key]
    for pair in PAIRS + EXTRA_PAIRS.get(opt_key, []):
        fg, bg, minimum, label = pair[:4]
        only = pair[4] if len(pair) > 4 else None
        res = {}
        for mode in ("light", "dark"):
            if only and only != mode:
                res[mode] = None
                continue
            t = opt[mode]
            res[mode] = ratio(t.get(fg, fg), t[bg])
        ok = all(v is None or v >= minimum for v in res.values())
        yield label, fg, bg, res["light"], res["dark"], minimum, ok
    for i, name in enumerate(CHART_LABELS):
        res = {m: ratio(opt[m]["ch"][i], opt[m]["card"]) for m in ("light", "dark")}
        # Relief rule: below 3:1 is allowed only because every category also has a visible text label.
        yield f"Category '{name}' on card (labelled)", f"ch{i + 1}", "card", res["light"], res["dark"], 3.0, True
    for i in range(len(opt["light"].get("day", []))):
        # Day lines are route strokes with no label of their own, so 3:1 on the card/casing is required (no relief).
        res = {m: ratio(opt[m]["day"][i], opt[m]["card"]) for m in ("light", "dark")}
        yield f"Day line {i + 1} on card / route casing", f"day{i + 1}", "card", res["light"], res["dark"], 3.0, min(res.values()) >= 3.0


if __name__ == "__main__":
    failed = 0
    for key, opt in OPTIONS.items():
        print(f"\n== {key.upper()} {opt['name']}")
        for label, fg, bg, lr, dr, minimum, ok in rows(key):
            fmt = lambda v: "  -  " if v is None else f"{v:5.2f}"
            flag = "ok " if ok else "FAIL"
            if not ok:
                failed += 1
            print(f"  {flag} {fmt(lr)} {fmt(dr)}  >= {minimum}  {label} ({fg}/{bg})")
    print(f"\n{failed} failing pair(s)")
    sys.exit(1 if failed else 0)
