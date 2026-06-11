#!/usr/bin/env python3
"""Generate simple placeholder PNG icons using only stdlib (no Pillow required)."""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).parent.parent
ICONS_DIR = ROOT / "icons"
ICONS_DIR.mkdir(exist_ok=True)

def make_png(size, bg_color, letter="D"):
    """Create a minimal valid PNG with a solid background and centered letter placeholder."""
    w = h = size
    # Create pixel data (RGBA)
    r, g, b = bg_color
    row = bytes([0] + [r, g, b, 255] * w)  # filter byte 0 + RGBA pixels
    raw = row * h

    def chunk(name, data):
        c = name + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)

    ihdr_data = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    # Use RGB not RGBA to keep it simple
    row_rgb = bytes([0] + [r, g, b] * w)
    raw_rgb = row_rgb * h
    ihdr_data = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)

    idat_data = zlib.compress(raw_rgb)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr_data)
        + chunk(b"IDAT", idat_data)
        + chunk(b"IEND", b"")
    )
    return png

# Danish flag colors: red #C60C30, white #FFFFFF
# Use a simple red/white flag-inspired color
BG_COLOR = (198, 12, 48)  # Danish red

for size in [16, 48, 128]:
    png_bytes = make_png(size, BG_COLOR)
    path = ICONS_DIR / f"icon{size}.png"
    path.write_bytes(png_bytes)
    print(f"  ✓ icons/icon{size}.png ({size}x{size}px, {len(png_bytes)} bytes)")

print("\n✓ Placeholder icons generated (solid Danish-red squares).")
print("  Replace with real icons before publishing to Chrome Web Store.")
