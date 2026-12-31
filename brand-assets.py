#!/usr/bin/env python3
"""Generate DirtySouthAlpha branding assets for Freya Auto-Approve."""
import struct, zlib, os

OUTDIR = os.path.dirname(os.path.abspath(__file__))

# Brand palette
BG_DARK    = (15, 20, 35)
BG_CARD    = (22, 33, 62)
GREEN      = (76, 175, 80)
GREEN_DK   = (56, 142, 60)
AMBER      = (255, 152, 0)
BLUE       = (33, 150, 243)
WHITE      = (255, 255, 255)
GRAY       = (136, 136, 136)
LIGHT_GRAY = (200, 200, 200)

def make_png(width, height, pixels):
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    rows = []
    for y in range(height):
        row = b'\x00'
        row += pixels[y * width * 3 : (y + 1) * width * 3]
        rows.append(row)
    raw = b''.join(rows)
    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', ihdr)
            + chunk(b'IDAT', zlib.compress(raw, 9))
            + chunk(b'IEND', b''))

def new_buf(w, h, color=BG_DARK):
    return bytearray(color * (w * h))

def set_px(buf, w, x, y, color):
    if 0 <= x < w and 0 <= y < len(buf) // (w * 3):
        idx = (y * w + x) * 3
        buf[idx] = color[0]; buf[idx+1] = color[1]; buf[idx+2] = color[2]

def fill_rect(buf, w, x0, y0, rw, rh, color):
    h = len(buf) // (w * 3)
    for y in range(max(0, y0), min(y0 + rh, h)):
        for x in range(max(0, x0), min(x0 + rw, w)):
            idx = (y * w + x) * 3
            buf[idx] = color[0]; buf[idx+1] = color[1]; buf[idx+2] = color[2]

def draw_circle(buf, w, cx, cy, r, color):
    h = len(buf) // (w * 3)
    for y in range(max(0, cy - r), min(cy + r + 1, h)):
        for x in range(max(0, cx - r), min(cx + r + 1, w)):
            dx, dy = x - cx, y - cy
            if dx*dx + dy*dy <= r*r:
                idx = (y * w + x) * 3
                buf[idx] = color[0]; buf[idx+1] = color[1]; buf[idx+2] = color[2]

def draw_line(buf, w, x0, y0, x1, y1, color):
    dx = abs(x1 - x0); dy = abs(y1 - y0)
    sx = 1 if x0 < x1 else -1; sy = 1 if y0 < y1 else -1
    err = dx - dy
    while True:
        set_px(buf, w, x0, y0, color)
        if x0 == x1 and y0 == y1: break
        e2 = 2 * err
        if e2 > -dy: err -= dy; x0 += sx
        if e2 < dx: err += dx; y0 += sy

def draw_rect_outline(buf, w, x0, y0, rw, rh, color):
    for x in range(x0, min(x0 + rw, w)):
        set_px(buf, w, x, y0, color)
        set_px(buf, w, x, y0 + rh - 1, color)
    for y in range(y0, min(y0 + rh, len(buf) // (w * 3))):
        set_px(buf, w, x0, y, color)
        set_px(buf, w, x0 + rw - 1, y, color)

def save_png(path, width, height, pixels):
    data = make_png(width, height, pixels)
    with open(path, 'wb') as f:
        f.write(data)
    print(f"  {os.path.basename(path)} ({width}x{height})")

# ── Social preview (1280x640) — GitHub repo card ──
def gen_social_preview():
    w, h = 1280, 640
    buf = new_buf(w, h)
    # Gradient background: dark navy top → slightly lighter bottom
    for y in range(h):
        t = y / h
        r = int(15 + t * 7); g = int(20 + t * 13); b = int(35 + t * 27)
        fill_rect(buf, w, 0, y, w, 1, (r, g, b))
    # Green accent bar at top
    fill_rect(buf, w, 0, 0, w, 6, GREEN)
    # Icon circle (large green circle with checkmark)
    cx, cy = 280, 320
    draw_circle(buf, w, cx, cy, 120, BG_CARD)
    draw_circle(buf, w, cx, cy, 110, GREEN)
    # Checkmark inside circle
    for y in range(cy - 40, cy + 40):
        for x in range(cx - 50, cx + 50):
            # Checkmark shape: two lines forming a V
            if abs(x - (cx - 20)) < 3 and abs(y - (cy + 10)) < 30 and y > cy:
                set_px(buf, w, x, y, WHITE)
            elif abs(x - (cx + 15)) < 3 and abs(y - (cy - 5)) < 45 and y > cy - 20:
                set_px(buf, w, x, y, WHITE)
    # Title text area — "Freya Auto-Approve"
    # We'll draw simple block letters (no font rendering in pure Python)
    # Instead: draw a card with text placeholder
    fill_rect(buf, w, 480, 180, 720, 280, BG_CARD)
    draw_rect_outline(buf, w, 480, 180, 720, 280, GREEN)
    # "Freya" text (large)
    fill_rect(buf, w, 520, 220, 300, 60, GREEN)
    # "Auto-Approve" text
    fill_rect(buf, w, 520, 300, 500, 40, LIGHT_GRAY)
    # Tagline
    fill_rect(buf, w, 520, 360, 600, 20, GRAY)
    # Bottom bar with DSA branding
    fill_rect(buf, w, 0, h - 60, w, 60, BG_CARD)
    fill_rect(buf, w, 0, h - 60, w, 3, GREEN_DK)
    fill_rect(buf, w, 40, h - 45, 200, 25, AMBER)
    save_png(os.path.join(OUTDIR, "social-preview.png"), w, h, buf)

# ── Promo tile (1400x560) — Chrome Web Store ──
def gen_promo_tile():
    w, h = 1400, 560
    buf = new_buf(w, h)
    # Gradient background
    for y in range(h):
        t = y / h
        r = int(22 + t * 10); g = int(33 + t * 15); b = int(62 + t * 30)
        fill_rect(buf, w, 0, y, w, 1, (r, g, b))
    # Green accent bar
    fill_rect(buf, w, 0, 0, w, 8, GREEN)
    # Large icon on left
    cx, cy = 250, 280
    draw_circle(buf, w, cx, cy, 140, BG_CARD)
    draw_circle(buf, w, cx, cy, 130, GREEN)
    # Checkmark
    for y in range(cy - 50, cy + 50):
        for x in range(cx - 60, cx + 60):
            if abs(x - (cx - 25)) < 4 and abs(y - (cy + 12)) < 35 and y > cy:
                set_px(buf, w, x, y, WHITE)
            elif abs(x - (cx + 20)) < 4 and abs(y - (cy - 8)) < 55 and y > cy - 25:
                set_px(buf, w, x, y, WHITE)
    # Title card on right
    fill_rect(buf, w, 480, 100, 840, 360, BG_CARD)
    draw_rect_outline(buf, w, 480, 100, 840, 360, GREEN)
    # "Freya Auto-Approve" heading
    fill_rect(buf, w, 520, 140, 500, 50, GREEN)
    # Subtitle
    fill_rect(buf, w, 520, 210, 700, 30, LIGHT_GRAY)
    # Feature bullets
    for i in range(4):
        by = 270 + i * 45
        draw_circle(buf, w, 540, by + 10, 8, GREEN)
        fill_rect(buf, w, 560, by, 600, 20, GRAY)
    # Bottom DSA bar
    fill_rect(buf, w, 0, h - 50, w, 50, BG_CARD)
    fill_rect(buf, w, 0, h - 50, w, 3, GREEN_DK)
    fill_rect(buf, w, 40, h - 38, 180, 22, AMBER)
    save_png(os.path.join(OUTDIR, "promo-tile.png"), w, h, buf)

# ── Infographic: How It Works (1280x720) ──
def gen_infographic():
    w, h = 1280, 720
    buf = new_buf(w, h)
    # Background
    for y in range(h):
        t = y / h
        r = int(15 + t * 5); g = int(20 + t * 10); b = int(35 + t * 20)
        fill_rect(buf, w, 0, y, w, 1, (r, g, b))
    # Title bar
    fill_rect(buf, w, 0, 0, w, 80, BG_CARD)
    fill_rect(buf, w, 0, 0, w, 4, GREEN)
    fill_rect(buf, w, 40, 25, 400, 30, WHITE)
    # Flow diagram: 4 steps
    steps = [
        ("1. Scan", "MutationObserver\nwatches DOM", BLUE),
        ("2. Match", "Button text matches\napproval words", GREEN),
        ("3. Click", "Full pointer+mouse\nevent dispatch", AMBER),
        ("4. Log", "Toast + counter\n+ activity log", GREEN_DK),
    ]
    step_w = 260; gap = 40; start_x = 60
    for i, (title, desc, color) in enumerate(steps):
        x = start_x + i * (step_w + gap)
        y = 200
        # Step card
        fill_rect(buf, w, x, y, step_w, 300, BG_CARD)
        draw_rect_outline(buf, w, x, y, step_w, 300, color)
        # Colored header
        fill_rect(buf, w, x, y, step_w, 50, color)
        fill_rect(buf, w, x + 10, y + 12, 200, 26, WHITE)
        # Description area
        fill_rect(buf, w, x + 15, y + 80, step_w - 30, 180, (30, 40, 70))
    # Arrow connectors between steps
    for i in range(3):
        x = start_x + (i + 1) * (step_w + gap) - gap + 10
        y = 350
        draw_line(buf, w, x, y, x + gap - 20, y, GRAY)
    # Bottom DSA branding
    fill_rect(buf, w, 0, h - 60, w, 60, BG_CARD)
    fill_rect(buf, w, 0, h - 60, w, 3, GREEN_DK)
    fill_rect(buf, w, 40, h - 45, 200, 25, AMBER)
    save_png(os.path.join(OUTDIR, "infographic-how-it-works.png"), w, h, buf)

# ── Run all generators ──
if __name__ == "__main__":
    print("Generating DirtySouthAlpha branding assets...")
    gen_social_preview()
    gen_promo_tile()
    gen_infographic()
    print("Done!")
