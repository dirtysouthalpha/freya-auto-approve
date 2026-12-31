# LinkedIn Post — Freya Auto-Approve v2.1

---

**Hook:** Your AI agent just asked you to approve something. Again. And again. And again.

**Body:**

I built a Chrome extension for myself that solves the "click fatigue" problem with AI agents.

When Freya (my AI assistant on Muse.ai) needs permission to do something — control my computer, run a command, access a file — Muse shows an "Allow" button. Every. Single. Time.

So I built **Freya Auto-Approve** — a YOLO-mode Chrome extension that clicks those buttons for me.

**What it does:**
🟢 **YOLO Mode** — Toggle auto-approve on/off with Ctrl+Shift+A. The badge reads ON while it's running.
💳 **Payments stay yours** — If a button or page looks like a payment, Freya leaves it for you to press.
↩ **Undo Last** — Takes the last approval off the count and the log. It can't take back what your agent already started.
📊 **Stats & Activity Log** — See how many approvals you've auto-clicked, with timestamps.
⚙ **Customizable Words** — Not just "Allow"? Configure which button texts trigger auto-approve.
🌐 **Muse only** — Runs on muse.ai and nowhere else, unless you add a site.
⏱ **Click Delay** — Want to read what Freya is asking before it gets clicked? Set a delay of up to 5 seconds.
📦 **Export/Import** — Share your config as JSON.

**How it works:**
MutationObserver watches for new DOM elements + periodic scan every 400ms. When it finds a matching button, it dispatches a full pointer+mouse event sequence (React-compatible), flashes green, shows a toast, and increments the counter.

**Tech:**
- Chrome MV3 extension
- Content script + background service worker
- Looks inside open shadow DOM
- Picks up links and anything marked up as a button, not only `<button>` tags
- MIT license

**The result?** I stopped breaking my flow to click "Allow" fifty times an hour. Freya gets her approvals, I stay in flow.

**Know before you use it:** It skips a safety check on purpose, so turn it off for anything you want to read first. The payment check goes by words and page layout, so it can miss an unusual checkout.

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

Toggle auto-approve with Ctrl+Shift+A. Payments stay yours to press. Customize which button words trigger it. Runs on muse.ai only, unless you add a site. Click delay if you want to read first.

It skips a safety check on purpose, so turn it off for anything you want to read first. The payment check goes by words and page layout, so it can miss an unusual checkout.

Built with:
- Chrome MV3
- MutationObserver + 400ms periodic scan
- Open shadow DOM support
- React-compatible event dispatch

MIT license. Open source.

Repo: https://github.com/dirtysouthalpha/freya-auto-approve

#ChromeExtension #AI #Productivity #OpenSource #DirtySouthAlpha
