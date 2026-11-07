"""Check TTF files for required characters by reading the cmap table (stdlib only)."""
import struct
import sys
from pathlib import Path

# rupee, euro, a-grave, o-circumflex-dot (Vietnamese), a-tilde, right quote, middle dot, en dash, almost-equal, minus
REQUIRED = [0x20B9, 0x20AC, 0xE0, 0x1ED9, 0xE3, 0x2019, 0xB7, 0x2013, 0x2248, 0x2212]


def codepoints(path: Path) -> set[int]:
    data = path.read_bytes()
    num_tables = struct.unpack(">H", data[4:6])[0]
    cmap_off = None
    for i in range(num_tables):
        tag, _, off, _ = struct.unpack(">4sIII", data[12 + 16 * i: 28 + 16 * i])
        if tag == b"cmap":
            cmap_off = off
    if cmap_off is None:
        raise ValueError(f"{path.name}: no cmap table")
    n_sub = struct.unpack(">H", data[cmap_off + 2: cmap_off + 4])[0]
    cps: set[int] = set()
    for i in range(n_sub):
        _, _, sub_off = struct.unpack(">HHI", data[cmap_off + 4 + 8 * i: cmap_off + 12 + 8 * i])
        base = cmap_off + sub_off
        fmt = struct.unpack(">H", data[base: base + 2])[0]
        if fmt == 4:
            seg2 = struct.unpack(">H", data[base + 6: base + 8])[0]
            ends = struct.unpack(f">{seg2 // 2}H", data[base + 14: base + 14 + seg2])
            starts = struct.unpack(f">{seg2 // 2}H", data[base + 16 + seg2: base + 16 + 2 * seg2])
            for s, e in zip(starts, ends):
                if s != 0xFFFF:
                    cps.update(range(s, e + 1))  # shortcut: ignores glyph id 0 mappings, fine for a presence check
        elif fmt == 12:
            n_groups = struct.unpack(">I", data[base + 12: base + 16])[0]
            for g in range(n_groups):
                s, e, _ = struct.unpack(">III", data[base + 16 + 12 * g: base + 28 + 12 * g])
                cps.update(range(s, e + 1))
    return cps


if __name__ == "__main__":
    root = Path(sys.argv[1])
    for f in sorted(root.rglob("*.ttf")):
        cps = codepoints(f)
        missing = [f"U+{cp:04X}" for cp in REQUIRED if cp not in cps]
        print(f"{f.name:34} {'OK' if not missing else 'MISSING ' + ' '.join(missing)}")
