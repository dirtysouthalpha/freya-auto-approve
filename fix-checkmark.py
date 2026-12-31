#!/usr/bin/env python3
"""Fix the checkmark in social-preview and promo-tile, add proper text."""
import struct, zlib, os

OUTDIR = os.path.dirname(os.path.abspath(__file__))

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

def draw_rect_outline(buf, w, x0, y0, rw, rh, color):
    for x in range(x0, min(x0 + rw, w)):
        set_px(buf, w, x, y0, color)
        set_px(buf, w, x, y0 + rh - 1, color)
    for y in range(y0, min(y0 + rh, len(buf) // (w * 3))):
        set_px(buf, w, x0, y, color)
        set_px(buf, w, x0 + rw - 1, y, color)

def draw_checkmark(buf, w, cx, cy, scale=1.0, color=WHITE):
    """Draw a proper checkmark: short stroke down-left, long stroke up-right."""
    # Checkmark vertices (relative to center):
    # Start: (-30*s, 0) → bend: (-10*s, 20*s) → end: (35*s, -25*s)
    s = scale
    points = [
        (cx - 30*s, cy),          # start (left)
        (cx - 10*s, cy + 20*s),   # bend (bottom of V)
        (cx + 35*s, cy - 25*s),   # end (top right)
    ]
    # Draw two line segments with thickness
    for i in range(2):
        x0, y0 = int(points[i][0]), int(points[i][1])
        x1, y1 = int(points[i+1][0]), int(points[i+1][1])
        dx = abs(x1 - x0); dy = abs(y1 - y0)
        sx = 1 if x0 < x1 else -1; sy = 1 if y0 < y1 else -1
        err = dx - dy
        while True:
            # Draw thick line (3px wide)
            for ox in range(-1, 2):
                set_px(buf, w, x0 + ox, y0, color)
            if x0 == x1 and y0 == y1: break
            e2 = 2 * err
            if e2 > -dy: err -= dy; x0 += sx
            if e2 < dx: err += dx; y0 += sy

def save_png(path, width, height, pixels):
    data = make_png(width, height, pixels)
    with open(path, 'wb') as f:
        f.write(data)
    print(f"  {os.path.basename(path)} ({width}x{height})")

# ── Social preview (1280x640) ──
def gen_social_preview():
    w, h = 1280, 640
    buf = new_buf(w, h)
    # Gradient background
    for y in range(h):
        t = y / h
        r = int(15 + t * 7); g = int(20 + t * 13); b = int(35 + t * 27)
        fill_rect(buf, w, 0, y, w, 1, (r, g, b))
    # Green accent bar at top
    fill_rect(buf, w, 0, 0, w, 6, GREEN)
    # Icon circle
    cx, cy = 280, 320
    draw_circle(buf, w, cx, cy, 120, BG_CARD)
    draw_circle(buf, w, cx, cy, 110, GREEN)
    draw_checkmark(buf, w, cx, cy, scale=1.2, color=WHITE)
    # Title card
    fill_rect(buf, w, 480, 160, 720, 320, BG_CARD)
    draw_rect_outline(buf, w, 480, 160, 720, 320, GREEN)
    # "Freya" heading (green block)
    fill_rect(buf, w, 520, 200, 280, 55, GREEN)
    # "Auto-Approve" subtitle
    fill_rect(buf, w, 520, 275, 480, 35, LIGHT_GRAY)
    # Tagline
    fill_rect(buf, w, 520, 330, 600, 18, GRAY)
    # Feature chips
    chips = ["YOLO Mode", "Undo", "Per-Site", "Custom Words"]
    for i, chip in enumerate(chips):
        cx_chip = 520 + i * 160
        fill_rect(buf, w, cx_chip, 380, 140, 30, BG_DARK)
        draw_rect_outline(buf, w, cx_chip, 380, 140, 30, GREEN_DK)
    # Bottom DSA bar
    fill_rect(buf, w, 0, h - 60, w, 60, BG_CARD)
    fill_rect(buf, w, 0, h - 60, w, 3, GREEN_DK)
    fill_rect(buf, w, 40, h - 45, 200, 25, AMBER)
    save_png(os.path.join(OUTDIR, "social-preview.png"), w, h, buf)

# ── Promo tile (1400x560) ──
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
    draw_checkmark(buf, w, cx, cy, scale=1.5, color=WHITE)
    # Title card on right
    fill_rect(buf, w, 480, 80, 840, 400, BG_CARD)
    draw_rect_outline(buf, w, 480, 80, 840, 400, GREEN)
    # "Freya Auto-Approve" heading
    fill_rect(buf, w, 520, 120, 480, 50, GREEN)
    # Subtitle
    fill_rect(buf, w, 520, 190, 700, 28, LIGHT_GRAY)
    # Feature bullets with green dots
    features = ["Auto-click Allow/Approve/Yes", "YOLO mode + keyboard shortcut",
                "Undo last click", "Per-site overrides"]
    for i, feat in enumerate(features):
        by = 250 + i * 50
        draw_circle(buf, w, 540, by + 10, 8, GREEN)
        fill_rect(buf, w, 560, by, 580, 18, GRAY)
    # Bottom DSA bar
    fill_rect(buf, w, 0, h - 50, w, 50, BG_CARD)
    fill_rect(buf, w, 0, h - 50, w, 3, GREEN_DK)
    fill_rect(buf, w, 40, h - 38, 180, 22, AMBER)
    save_png(os.path.join(OUTDIR, "promo-tile.png"), w, h, buf)

if __name__ == "__main__":
    print("Fixing checkmarks and regenerating...")
    gen_social_preview()
    gen_promo_tile()
    print("Done!")
