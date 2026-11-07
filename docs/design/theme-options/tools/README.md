# Theme preview tools

Scripts that build `../preview.html` (local only, gitignored) and `../README.md` from one token file. Python 3.11 standard library only: no installs.

| File | What it does |
|---|---|
| `tokens.py` | Single source of truth: colours (light/dark), type scale, radius, density, elevation for options A, B, C |
| `contrast.py` | WCAG contrast for every token pair; exits 1 on any failure (`python tools/contrast.py`) |
| `screens.py` | Markup for S06 Home, S19 Trip detail (Plan tab), S22 Budget tab; sample content |
| `styles.py` | CSS: token variables, base components, one block per option |
| `build.py` | Writes `../preview.html` (Option A only) and `../README.md`; refuses to write if contrast fails |
| `glyph_check.py` | Checks font files for ₹, €, ≈, −, accents (`python tools/glyph_check.py ../assets/fonts`) |
| `photos.json` | The Wikimedia Commons photos used: file page, author, licence, thumbnail URL |
| `fetch_photos.py` | Downloads the thumbnails listed in `photos.json` into `../assets/photos/` |

## Rebuild

From `docs/design/theme-options`:

```powershell
python tools/fetch_photos.py   # only if assets/photos is empty
python tools/build.py
```

## Re-download assets (all go into `../assets/`, which is gitignored)

**Fonts** (SIL OFL 1.1, from github.com/google/fonts). Save each `.ttf` under a simple name, because PowerShell treats `[ ]` in file names as wildcards. `curl.exe` works:

```powershell
$base = "https://raw.githubusercontent.com/google/fonts/main/ofl"
curl.exe -sSfL -o assets/fonts/archivo/archivo-VF.ttf "$base/archivo/Archivo%5Bwdth,wght%5D.ttf"
curl.exe -sSfL -o assets/fonts/sourceserif4/sourceserif4-VF.ttf "$base/sourceserif4/SourceSerif4%5Bopsz,wght%5D.ttf"
curl.exe -sSfL -o assets/fonts/archivo/OFL.txt "$base/archivo/OFL.txt"
curl.exe -sSfL -o assets/fonts/sourceserif4/OFL.txt "$base/sourceserif4/OFL.txt"
```

Create the folders first (`New-Item -ItemType Directory -Force assets/fonts/archivo, assets/fonts/sourceserif4`). Options B and C (not picked) used Public Sans + Literata and Atkinson Hyperlegible Next + Spectral SemiBold, from the same repo, if they're ever needed again.

**Icons** (Lucide, ISC licence). One SVG per name, from `https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/<name>.svg`, saved as `assets/icons/<name>.svg`. Names used: arrow-left, arrow-up-right, bed-double, chart-column, chevron-right, circle-check, circle-exclamation-point, compass, ellipsis-vertical, heart, house, image, landmark, luggage, map-pin-off, pencil, plane, plus, search, share-2, sparkles, sunset, ticket, tram-front, user, utensils, wallet.

**Photos:** `python tools/fetch_photos.py`. Credits are shown in the preview footer and listed in `photos.json`. Keep them whenever a photo is shown.
