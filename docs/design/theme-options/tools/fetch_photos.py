"""Download the Wikimedia Commons thumbnails listed in photos.json into ../assets/photos/ (gitignored).

Usage (from docs/design/theme-options):  python tools/fetch_photos.py
Only downloads files listed in photos.json; skips files that already exist.
"""
import json
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "photos"
UA = "VoyageHub-design-preview/0.1 (+https://github.com/AbhiDuffy07/VoyageHub-v2)"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for p in json.loads((HERE / "photos.json").read_text(encoding="utf-8")):
        if not p["thumb"].startswith("https://thumb.wikimedia.org/") and not p["thumb"].startswith("https://upload.wikimedia.org/"):
            raise ValueError(f"{p['id']}: refusing non-Wikimedia URL {p['thumb']}")
        dest = OUT / f"{p['id']}.jpg"
        if dest.exists():
            print("skip", dest.name)
            continue
        req = urllib.request.Request(p["thumb"], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            if not r.headers.get("Content-Type", "").startswith("image/jpeg"):
                raise ValueError(f"{p['id']}: expected a JPEG, got {r.headers.get('Content-Type')}")
            dest.write_bytes(r.read())
        print("saved", dest.name, dest.stat().st_size // 1024, "KB")
        time.sleep(1)  # be polite to Wikimedia


if __name__ == "__main__":
    main()
