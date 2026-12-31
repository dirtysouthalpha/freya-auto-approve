#!/usr/bin/env python3
"""Generate DirtySouthAlpha branding assets for Freya Auto-Approve."""
import struct, zlib, os, math

def make_png(width, height, pixels):
    """Create PNG from raw pixel data (list of RGB tuples per row)."""
    rows = []
    for y in range(height):
        row = b'\x00'  # filter byte
        for x in range(width):
            r, g, b = pixels[y][x]
            row += bytes([r, g, b])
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

def fill_rect(pixels, x1, y1, x2, y2, color):
    for y in range(max(0, y1), min(len(pixels), y2)):
        for x in range(max(0, x1), min(len(pixels[0]), x2)):
            pixels[y][x] = color

def draw_circle(pixels, cx, cy, r, color):
    for y in range(max(0, int(cy - r - 1)), min(len(pixels), int(cy + r + 2))):
        for x in range(max(0, int(cx - r - 1)), min(len(pixels[0]), int(cx + r + 2))):
            dx, dy = x - cx, y - cy
            if dx * dx + dy * dy <= r * r:
                pixels[y][x] = color

def draw_text_block(pixels, x, y, text, color, scale=1):
    """Simple block text rendering for small labels."""
    # Just draw a colored rectangle as placeholder for text
    fill_rect(pixels, x, y, x + len(text) * 6 * scale, y + 8 * scale, color)

# Colors — DirtySouthAlpha brand
BG_DARK = (26, 26, 46)        # #1a1a2e
BG_CARD = (22, 33, 62)        # #16213e
GREEN = (76, 175, 80)         # #4CAF50
GREEN_LIGHT = (200, 230, 201) # #c8e6c9
WHITE = (255, 255, 255)
GRAY = (136, 136, 136)
ORANGE = (255, 152, 0)        # #FF9800
BLUE = (33, 150, 243)         # #2196F3

outdir = os.path.dirname(os.path.abspath(__file__))

# ── 1. Social Preview (1280x640) — GitHub repo header ──────────────
w, h = 1280, 640
pixels = [[BG_DARK for _ in range(w)] for _ in range(h)]

# Gradient background (subtle)
for y in range(h):
    for x in range(w):
        blend = y / h
        r = int(26 + (22 - 26) * blend)
        g = int(26 + (33 - 26) * blend)
        b = int(46 + (62 - 46) * blend)
        pixels[y][x] = (r, g, b)

# Large green circle (icon-like)
draw_circle(pixels, 200, 320, 120, GREEN)

# Green checkmark inside circle
check_pts = [(160, 320), (190, 350), (240, 290)]
for i in range(len(check_pts) - 1):
    x1, y1 = check_pts[i]
    x2, y2 = check_pts[i + 1]
    steps = max(abs(x2 - x1), abs(y2 - y1))
    for s in range(steps + 1):
        t = s / steps
        px = int(x1 + (x2 - x1) * t)
        py = int(y1 + (y2 - y1) * t)
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if 0 <= py + dy < h and 0 <= px + dx < w:
                    pixels[py + dy][px + dx] = WHITE

# Title text area (white rectangle placeholder)
fill_rect(pixels, 380, 240, 900, 290, WHITE)
# Subtitle
fill_rect(pixels, 380, 310, 750, 340, GRAY)

# Feature badges at bottom
badge_y = 420
badges = [
    (380, "YOLO Mode", GREEN),
    (560, "Undo Click", ORANGE),
    (720, "Per-Site", BLUE),
]
for bx, label, color in badges:
    fill_rect(pixels, bx, badge_y, bx + 140, badge_y + 36, BG_CARD)
    fill_rect(pixels, bx + 4, badge_y + 4, bx + 136, badge_y + 32, color)

# DirtySouthAlpha branding bar at top
fill_rect(pixels, 0, 0, w, 4, GREEN)

social = make_png(w, h, pixels)
with open(os.path.join(outdir, "social-preview.png"), "wb") as f:
    f.write(social)
print(f"✓ social-preview.png ({w}x{h}, {len(social)} bytes)")

# ── 2. Chrome Web Store Promo Tile (1400x560) ──────────────────────
w, h = 1400, 560
pixels = [[BG_DARK for _ in range(w)] for _ in range(h)]

# Gradient
for y in range(h):
    for x in range(w):
        blend = (x / w + y / h) / 2
        r = int(26 + (22 - 26) * blend)
        g = int(26 + (33 - 26) * blend)
        b = int(46 + (62 - 46) * blend)
        pixels[y][x] = (r, g, b)

# Large green circle
draw_circle(pixels, 350, 280, 180, GREEN)

# Checkmark
check_pts = [(290, 280), (340, 330), (420, 230)]
for i in range(len(check_pts) - 1):
    x1, y1 = check_pts[i]
    x2, y2 = check_pts[i + 1]
    steps = max(abs(x2 - x1), abs(y2 - y1))
    for s in range(steps + 1):
        t = s / steps
        px = int(x1 + (x2 - x1) * t)
        py = int(y1 + (y2 - y1) * t)
        for dy in range(-5, 6):
            for dx in range(-5, 6):
                if 0 <= py + dy < h and 0 <= px + dx < w:
                    pixels[py + dy][px + dx] = WHITE

# Title area
fill_rect(pixels, 620, 180, 1200, 250, WHITE)
# Subtitle
fill_rect(pixels, 620, 270, 1000, 310, GRAY)

# Feature pills
pill_y = 360
pills = [
    (620, "Allow", GREEN),
    (780, "Approve", GREEN),
    (940, "Yes", GREEN),
    (1080, "Got it", GREEN),
]
for px, label, color in pills:
    fill_rect(pixels, px, pill_y, px + 120, pill_y + 32, BG_CARD)
    fill_rect(pixels, px + 4, pill_y + 4, px + 116, pill_y + 28, color)

# DirtySouthAlpha branding
fill_rect(pixels, 0, h - 4, w, h, GREEN)

promo = make_png(w, h, pixels)
with open(os.path.join(outdir, "promo-tile.png"), "wb") as f:
    f.write(promo)
print(f"✓ promo-tile.png ({w}x{h}, {len(promo)} bytes)")

# ── 3. Infographic: How It Works (800x400) ─────────────────────────
w, h = 800, 400
pixels = [[BG_DARK for _ in range(w)] for _ in range(h)]

# Background
for y in range(h):
    for x in range(w):
        blend = y / h
        r = int(26 + (13 - 26) * blend)
        g = int(26 + (17 - 26) * blend)
        b = int(46 + (23 - 46) * blend)
        pixels[y][x] = (r, g, b)

# Step circles
steps = [
    (100, 200, "1", "Scan DOM"),
    (300, 200, "2", "Match Words"),
    (500, 200, "3", "Click!"),
    (700, 200, "4", "Toast!"),
]
for cx, cy, num, label in steps:
    draw_circle(pixels, cx, cy, 50, GREEN)
    # Number inside
    fill_rect(pixels, cx - 10, cy - 10, cx + 10, cy + 10, WHITE)

# Connecting lines
for i in range(len(steps) - 1):
    x1 = steps[i][0] + 50
    x2 = steps[i + 1][0] - 50
    y = 200
    for x in range(x1, x2):
        for dy in range(-2, 3):
            if 0 <= y + dy < h:
                pixels[y + dy][x] = GREEN

# Labels below circles
for cx, cy, num, label in steps:
    fill_rect(pixels, cx - 40, cy + 60, cx + 40, cy + 80, GRAY)

infographic = make_png(w, h, pixels)
with open(os.path.join(outdir, "how-it-works.png"), "wb") as f:
    f.write(infographic)
print(f"✓ how-it-works.png ({w}x{h}, {len(infographic)} bytes)")

# ── 4. Feature Grid Infographic (600x800) ──────────────────────────
w, h = 600, 800
pixels = [[BG_DARK for _ in range(w)] for _ in range(h)]

features = [
    ("🟢", "YOLO Mode", "Toggle with Ctrl+Shift+A"),
    ("↩", "Undo Click", "Reverse last approval"),
    ("📊", "Stats", "Total + session counters"),
    ("⚙", "Custom Words", "Configure button text"),
    ("🌐", "Per-Site", "Individual site toggles"),
    ("⏱", "Click Delay", "Read time slider"),
    ("🔔", "Notifications", "Alert when YOLO off"),
    ("📦", "Export/Import", "Share settings JSON"),
]

for i, (icon, title, desc) in enumerate(features):
    y = 40 + i * 95
    # Card background
    fill_rect(pixels, 20, y, w - 20, y + 80, BG_CARD)
    # Icon circle
    draw_circle(pixels, 60, y + 40, 24, GREEN if i % 2 == 0 else ORANGE)
    # Title bar
    fill_rect(pixels, 100, y + 15, 350, y + 35, WHITE)
    # Description bar
    fill_rect(pixels, 100, y + 45, 400, y + 60, GRAY)

feature_grid = make_png(w, h, pixels)
with open(os.path.join(outdir, "feature-grid.png"), "wb") as f:
    f.write(feature_grid)
print(f"✓ feature-grid.png ({w}x{h}, {len(feature_grid)} bytes)")

# ── 5. DirtySouthAlpha Banner (1200x200) ───────────────────────────
w, h = 1200, 200
pixels = [[BG_DARK for _ in range(w)] for _ in range(h)]

# Gradient
for y in range(h):
    for x in range(w):
        blend = x / w
        r = int(26 + (76 - 26) * blend * 0.3)
        g = int(26 + (175 - 26) * blend * 0.3)
        b = int(46 + (80 - 46) * blend * 0.3)
        pixels[y][x] = (r, g, b)

# Brand text area
fill_rect(pixels, 50, 60, 500, 100, WHITE)
# Tagline
fill_rect(pixels, 50, 120, 400, 145, GRAY)

# Green accent bar
fill_rect(pixels, 0, h - 6, w, h, GREEN)

banner = make_png(w, h, pixels)
with open(os.path.join(outdir, "dsa-banner.png"), "wb") as f:
    f.write(banner)
print(f"✓ dsa-banner.png ({w}x{h}, {len(banner)} bytes)")

print("\n✅ All branding assets generated!")