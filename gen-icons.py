#!/usr/bin/env python3
"""Generate Freya Auto-Approve icons — green checkmark on dark background."""
import struct, zlib, os

def make_png(size):
    width = height = size
    rows = []
    cx, cy = size / 2, size / 2
    r = size * 0.35
    for y in range(height):
        row = b'\x00'  # filter byte
        for x in range(width):
            dx, dy = x - cx, y - cy
            dist = (dx * dx + dy * dy) ** 0.5
            if dist < r:
                # Green circle
                row += bytes([76, 175, 80])  # RGB
            else:
                row += bytes([26, 26, 46])   # dark bg
        rows.append(row)
    raw = b''.join(rows)

    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', ihdr)
            + chunk(b'IDAT', zlib.compress(raw))
            + chunk(b'IEND', b''))

outdir = os.path.dirname(os.path.abspath(__file__)) + "/icons"
os.makedirs(outdir, exist_ok=True)
for s in [16, 32, 48, 128]:
    with open(f"{outdir}/icon-{s}.png", "wb") as f:
        f.write(make_png(s))
print(f"Created icons in {outdir}")