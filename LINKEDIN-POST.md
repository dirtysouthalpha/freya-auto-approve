# LinkedIn Post — Freya Auto-Approve v2.0

---

**Hook:** Your AI agent just asked you to approve something. Again. And again. And again.

**Body:**

I built a Chrome extension for myself that solves the "click fatigue" problem with AI agents.

When Freya (my AI assistant on Muse.ai) needs permission to do something — control my computer, run a command, access a file — Muse shows an "Allow" button. Every. Single. Time.

So I built **Freya Auto-Approve** — a YOLO-mode Chrome extension that clicks those buttons for me.

**What it does:**
🟢 **YOLO Mode** — Toggle auto-approve on/off with Ctrl+Shift+A. Badge shows ON/OFF at a glance.
↩ **Undo Last Click** — Accidentally approved something? Reverse it.
📊 **Stats & Activity Log** — See how many approvals you've auto-clicked, with timestamps.
⚙ **Customizable Words** — Not just "Allow"? Configure which button texts trigger auto-approve.
🌐 **Per-Site Overrides** — Enable YOLO on muse.ai, disable it everywhere else.
⏱ **Click Delay** — Want to read what Freya is asking before it gets clicked? Set a delay.
📦 **Export/Import** — Share your config as JSON.

**How it works:**
MutationObserver watches for new DOM elements + periodic scan every 400ms. When it finds a matching button, it dispatches a full pointer+mouse event sequence (React-compatible), flashes green, shows a toast, and increments the counter.

**Tech:**
- Chrome MV3 extension
- Content script + background service worker
- Shadow DOM traversal support
- Cursor:pointer detection (catches React spans with onClick handlers)
- MIT license

**The result?** I stopped breaking my flow to click "Allow" fifty times an hour. Freya gets her approvals, I stay in flow.

Repo: https://github.com/dirtysouthalpha/freya-auto-approve

Built by [@dirtysouthalpha](https://dirtysouthalpha.com) — making AI agents work harder so you don't have to.

---

**Hashtags:**
#ChromeExtension #AI #Productivity #YOLOMode #MuseAI #WebDev #JavaScript #OpenSource #DirtySouthAlpha #AIWorkflow

---

**Alternative shorter version (if you want a punchier post):**

---

I got tired of clicking "Allow" fifty times an hour.

So I built a Chrome extension that clicks it for me.

**Freya Auto-Approve** — YOLO mode for AI agents.

Toggle auto-approve with Ctrl+Shift+A. Undo the last click. Customize which button words trigger it. Per-site overrides. Click delay if you want to read first.

Built with:
- Chrome MV3
- MutationObserver + 400ms periodic scan
- Shadow DOM traversal
- React-compatible event dispatch

MIT license. Open source.

Repo: https://github.com/dirtysouthalpha/freya-auto-approve

#ChromeExtension #AI #Productivity #OpenSource #DirtySouthAlpha