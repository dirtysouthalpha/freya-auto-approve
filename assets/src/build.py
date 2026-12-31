#!/usr/bin/env python3
"""Build every graphic in this repo from one place.

    pip install uharfbuzz fonttools resvg-py
    python assets/src/build.py

Writes the SVGs and PNGs in assets/ and the toolbar icons in icons/.
Text is turned into outlines, so it looks the same on every machine.
"""
import re
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

SRC = Path(__file__).resolve().parent
ASSETS = SRC.parent
ROOT = ASSETS.parent

# DirtySouthAlpha palette, plus the extension's own green
INK, CREAM, ORANGE, GREEN = "#0C0A08", "#F7EADB", "#F0884F", "#4CAF50"
DEEP_GREEN = "#2C7A31"  # green text on cream
THEMES = {
    "dark": dict(bg="#15110E", fg=CREAM, soft="#B9AC9E", line="#3A322B", panel="#211B16", go="#6FCF73"),
    "light": dict(bg="#FBF4EB", fg="#17120E", soft="#6A5D51", line="#DFCFBC", panel="#FFFFFF", go=DEEP_GREEN),
}


# ── Text as outlines ──────────────────────────────────────────────
class Face:
    def __init__(self, file):
        path = SRC / "fonts" / file
        self.tt = TTFont(path)
        self.glyphs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.upm = self.tt["head"].unitsPerEm
        self.hb = hb.Font(hb.Face(hb.Blob.from_file_path(str(path))))

    def shape(self, s):
        buf = hb.Buffer()
        buf.add_str(s)
        buf.guess_segment_properties()
        hb.shape(self.hb, buf)
        return [(self.order[i.codepoint], p.x_advance, p.x_offset) for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

    def width(self, s, size, track=0):
        run = self.shape(s)
        return sum(a for _, a, _ in run) * size / self.upm + track * (len(run) - 1)


FACES = {
    "anton": Face("Anton.ttf"),
    500: Face("DMSans-500.ttf"),
    600: Face("DMSans-600.ttf"),
    700: Face("DMSans-700.ttf"),
}


def text(x, y, s, face, size, fill, anchor="start", track=0):
    f = FACES[face]
    k = size / f.upm
    w = f.width(s, size, track)
    x -= {"start": 0, "middle": w / 2, "end": w}[anchor]
    pen = SVGPathPen(f.glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for name, adv, off in f.shape(s):
        f.glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, x + off * k, y)))
        x += adv * k + track
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'


def lines(x, y, rows, face, size, fill, lead, **kw):
    return "".join(text(x, y + i * lead, r, face, size, fill, **kw) for i, r in enumerate(rows))


def rect(x, y, w, h, r=0, fill="none", stroke=None, sw=2, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r:g}" fill="{fill}"{s} {extra}/>'


def tick(x, y, s, color, sw=0.17):
    """Plain check, s wide, top left at x, y."""
    return (f'<path fill="none" stroke="{color}" stroke-width="{s * sw:.1f}" stroke-linecap="round" stroke-linejoin="round" '
            f'd="M{x + s * .08:.1f} {y + s * .45:.1f}L{x + s * .37:.1f} {y + s * .74:.1f}L{x + s * .92:.1f} {y + s * .12:.1f}"/>')


def svg(w, h, body, title, css=""):
    style = f"<style>{css}</style>" if css else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img">'
            f"<title>{title}</title>{style}{body}</svg>\n")


# ── The mark: a check whose long arm is one of Freya's falcon feathers ──
def mark(size, detail=True, spine=True, disc=GREEN, feather=INK):
    """128 unit mark scaled to size. detail=False is the cut for 16 and 32 px."""
    k = size / 128
    if not detail:
        art = (f'<circle cx="64" cy="64" r="62" fill="{disc}"/>'
               f'<path fill="none" stroke="{feather}" stroke-width="19" stroke-linejoin="miter" stroke-linecap="butt" d="M27 63L53 89L101 36"/>')
        return f'<g transform="scale({k:g})">{art}</g>'
    vane = ("M52 97 C46 84 51 71 61 60 L66 66 L67 53 C76 43 90 32 108 25 "
            "C107 42 101 57 92 68 L80 68 L86 75 C76 86 65 94 52 97Z")
    art = (f'<circle cx="64" cy="64" r="62" fill="{disc}"/>'
           f'<path fill="none" stroke="{feather}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" d="M26 67L49 93"/>'
           f'<path fill="{feather}" d="{vane}"/>'
           + (f'<path fill="none" stroke="{disc}" stroke-width="3.6" stroke-linecap="round" d="M58 89C70 73 82 57 96 40"/>' if spine else ""))
    return f'<g transform="scale({k:g})">{art}</g>'


# ── Hero: a queue of permission prompts that press their own buttons ──
ASKS = ["Run a command", "Open a file", "Move the mouse", "Read a folder", "Take a screenshot", "Edit a file", "Use the keyboard"]


def queue(x, y, w, n, pending, animate):
    """n prompt cards from y down. The one at index `pending` is still waiting."""
    out, ch, gap = "", 104, 16
    for i in range(n):
        cy = y + i * (ch + gap)
        bx, bw, bh = x + w - 176, 152, 56
        by = cy + (ch - bh) / 2
        out += rect(x, cy, w, ch, 14, CREAM)
        out += text(x + 28, cy + 42, "Freya wants to", 500, 19, "#7A6C5F")
        out += text(x + 28, cy + 74, ASKS[i % len(ASKS)], 700, 27, INK)
        wait = rect(bx, by, bw, bh, 28, "none", INK, 2.5) + text(bx + bw / 2, by + 37, "Allow", 700, 25, INK, "middle")
        done = rect(bx, by, bw, bh, 28, GREEN) + tick(bx + 20, by + 18, 21, INK) + text(bx + 50, by + 37, "Allowed", 700, 23, INK)
        if i >= pending:
            out += wait
        elif animate:
            d = f"animation-delay:{0.6 + i * 0.55:.2f}s"
            out += (f'<g class="w" style="{d}">{wait}</g><g class="d" style="{d}">{done}</g>'
                    + rect(bx, by, bw, bh, 28, "none", GREEN, 5, f'class="r" style="{d}"'))
        else:
            out += done
    return out


# The resting state is the finished one, so viewers with motion off see that.
HERO_CSS = (".w,.r{opacity:0}.r{transform-box:fill-box;transform-origin:center}"
            "@media (prefers-reduced-motion:no-preference){"
            ".w{animation:o .12s linear both}.d{animation:i .12s linear both}.r{animation:p .6s ease-out both}}"
            "@keyframes o{from{opacity:1}to{opacity:0}}@keyframes i{from{opacity:0}to{opacity:1}}"
            "@keyframes p{0%{opacity:0;transform:scale(1)}1%{opacity:.9}100%{opacity:0;transform:scale(1.35,1.9)}}")


def lockup(x, y, size, fg=CREAM):
    s = size
    gap = s * 0.22
    a = FACES["anton"].width("DIRTY SOUTH", s, 1)
    return text(x, y, "DIRTY SOUTH", "anton", s, fg, track=1) + text(x + a + gap, y, "ALPHA", "anton", s, ORANGE, track=1)


def lockup_width(size):
    return FACES["anton"].width("DIRTY SOUTH", size, 1) + size * 0.22 + FACES["anton"].width("ALPHA", size, 1)


def hero(w, h, animate=False, radius=0, scale=1.0, left=64, right=478):
    n = 7
    qx, qw = w - right * scale, 470
    top = (h - 0) / 2
    clip = f'<clipPath id="c">{rect(0, 0, w, h, radius, "#fff")}</clipPath>'
    q = f'<g transform="translate({qx:g} {top:g}) scale({scale:g}) rotate(-6) translate(0 -412)">{queue(0, 0, qw, n, 5, animate)}</g>'
    # left column, set like the name on dirtysouthalpha.com
    s1, s2 = 176 * scale, 120 * scale
    block = 176 * scale * .86 + 26 * scale + s2 * .86 + 92 * scale
    y0 = (h - block) / 2 + s1 * .86 - 6 * scale
    f1 = text(left, y0, "FREYA", "anton", s1, CREAM)
    f2 = text(left, y0 + 26 * scale + s2 * .86, "AUTO-APPROVE", "anton", s2, ORANGE)
    y2 = y0 + 26 * scale + s2 * .86 + 56 * scale
    sub = lines(left, y2, ["A Chrome extension that clicks Allow for you,", "so your Muse.ai agent keeps moving."], 500, 26 * scale, CREAM, 36 * scale)
    body = f'{clip}<g clip-path="url(#c)">{rect(0, 0, w, h, 0, INK)}{q}{f1}{f2}{sub}</g>'
    return svg(w, h, body, "Freya Auto-Approve: a Chrome extension that clicks Allow for you on Muse.ai", HERO_CSS if animate else "")


# ── How it works ──────────────────────────────────────────────────
def pill(x, y, s, size, *, fill="none", stroke=None, color, pad=22, h=None, strike=None, check=None):
    h = h or size * 2.05
    extra = size * 1.15 if check else 0
    w = FACES[700].width(s, size) + pad * 2 + extra
    out = rect(x, y, w, h, h / 2, fill, stroke, 2)
    if check:
        out += tick(x + pad - 2, y + h / 2 - size * .42, size * .85, check)
    out += text(x + pad + extra, y + h / 2 + size * .355, s, 700, size, color)
    if strike:
        out += f'<path stroke="{strike}" stroke-width="2.5" d="M{x + pad - 5:g} {y + h / 2 + 1:g}H{x + w - pad + 5:g}"/>'
    return out, w


def how(theme):
    t = THEMES[theme]
    W, H = 1280, 394
    steps = [
        ("Spot it", ["Watches the page for", "new buttons and rescans", "it every 400 ms."]),
        ("Read it", ["Leaves payments and skip", "words alone, then looks", "for an approval word."]),
        ("Click it", ["Sends a full pointer and", "mouse press, so React", "buttons respond."]),
        ("Show it", ["Flashes the button, pops", "a toast and adds a line", "to the activity log."]),
    ]
    m, gap = 40, 20
    cw = (W - 2 * m - 3 * gap) / 4
    b = rect(0, 0, W, H, 18, t["bg"])
    for i, (head, copy) in enumerate(steps):
        x = m + i * (cw + gap)
        b += rect(x, 40, cw, 150, 12, t["panel"], t["line"], 1.5)
        cx = x + cw / 2

        def centered(s, y, size=22, **kw):
            _, w = pill(0, 0, s, size, **kw)
            return pill(cx - w / 2, y, s, size, **kw)[0]

        if i == 0:
            b += f'<g stroke="{ORANGE}" stroke-width="4" fill="none" stroke-linecap="round">'
            l, r, tp, bt = cx - 82, cx + 82, 74, 156
            for px, py, dx, dy in ((l, tp, 1, 1), (r, tp, -1, 1), (l, bt, 1, -1), (r, bt, -1, -1)):
                b += f'<path d="M{px} {py + 18 * dy}V{py}H{px + 18 * dx}"/>'
            b += "</g>" + centered("Allow", 92, stroke=t["fg"], color=t["fg"])
        if i == 1:
            b += centered("Deny", 66, stroke=t["line"], color=t["soft"], strike=t["soft"])
            b += centered("Allow for this task", 120, stroke=t["go"], color=t["go"])
        if i == 2:
            b += rect(cx - 74, 81, 148, 68, 34, "none", GREEN, 2, 'opacity=".55"') + rect(cx - 87, 70, 174, 90, 45, "none", GREEN, 2, 'opacity=".25"')
            b += centered("Allow", 92, fill=GREEN, color=INK, pad=28)
        if i == 3:
            b += centered("Auto-approved: Allow", 94, 18.5, fill=GREEN, color=INK, check=INK, pad=18, h=42)
        b += text(x, 252, head.upper(), "anton", 40, t["fg"], track=.5)
        b += lines(x, 292, copy, 500, 21.5, t["soft"], 31)
        if i < 3:  # connector sits in the heading row
            hw = FACES["anton"].width(head.upper(), 40, .5)
            b += f'<path stroke="{t["line"]}" stroke-width="2" d="M{x + hw + 16:.1f} 237H{x + cw + gap - 14:.1f}"/>'
    return svg(W, H, b, "How it works: spot a button, read its text, click it, show what happened")


# ── Word board, read straight from the extension so it cannot drift ──
def js_list(name):
    src = (ROOT / "content.js").read_text(encoding="utf-8")
    body = re.search(rf"const {name} = \[(.*?)\]", src, re.S).group(1)
    return re.findall(r'"([^"]+)"', body)


def words(theme):
    t = THEMES[theme]
    W, pad = 1280, 44
    yes, no = js_list("DEFAULT_APPROVAL_PREFIXES"), js_list("DEFAULT_SKIP_PREFIXES")
    split = 800

    def flow(items, x0, x1, y, **kw):
        out, x = "", x0
        for s in items:
            label = s.strip() + ("…" if s.endswith(" ") else "")
            _, w = pill(0, 0, label, 23, pad=19, h=46, **kw)
            if x + w > x1:
                x, y = x0, y + 58
            p, w = pill(x, y, label, 23, pad=19, h=46, **kw)
            out += p
            x += w + 11
        return out, y + 46

    a, ya = flow(yes, pad, split - 40, 118, fill=GREEN, color=INK)
    c, yc = flow(no, split + 40, W - pad, 118, stroke=t["soft"], color=t["soft"], strike=t["soft"])
    c += lines(split + 40, yc + 48, ["Plus anything that looks", "like a payment."], 600, 25, t["fg"], 34)
    H = int(max(ya, yc + 90) + pad)
    b = rect(0, 0, W, H, 18, t["bg"])
    b += text(pad, 84, "IT CLICKS", "anton", 44, t["go"], track=.5) + text(split + 40, 84, "IT LEAVES ALONE", "anton", 44, t["fg"], track=.5)
    b += f'<path stroke="{t["line"]}" stroke-width="2" d="M{split} {pad}V{H - pad}"/>'
    return svg(W, H, b + a + c, "Default words. Clicks: " + ", ".join(yes) + ". Leaves alone: " + ", ".join(s.strip() for s in no) + ", and anything that looks like a payment")


def footer(theme):
    w = int(lockup_width(44)) + 6
    return svg(w, 56, lockup(2, 48, 44, THEMES[theme]["fg"]), "Dirty South Alpha")


# ── Output ────────────────────────────────────────────────────────
def main():
    import resvg_py

    def png(markup, path, width):
        data = resvg_py.svg_to_bytes(svg_string=markup, width=width)
        Path(path).write_bytes(bytes(data))

    def put(name, markup):
        (ASSETS / name).write_text(markup, encoding="utf-8")

    put("hero.svg", hero(1280, 520, animate=True, radius=18))
    for th in THEMES:
        put(f"how-it-works-{th}.svg", how(th))
        put(f"button-words-{th}.svg", words(th))
        put(f"dirty-south-alpha-{th}.svg", footer(th))
    put("mark.svg", svg(128, 128, mark(128), "Freya Auto-Approve"))
    png(hero(1280, 640, scale=1.0, left=64, right=482), ASSETS / "social-preview.png", 1280)
    png(hero(1400, 560, scale=1.08, left=72), ASSETS / "promo-tile.png", 1400)
    for px in (16, 32, 48, 128):
        png(svg(128, 128, mark(128, detail=px >= 48, spine=px > 48), "Freya"), ROOT / "icons" / f"icon-{px}.png", px)


if __name__ == "__main__":
    sys.exit(main())
