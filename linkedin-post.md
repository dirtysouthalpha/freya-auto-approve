# LinkedIn Post — Freya Auto-Approve v2.0

---

**Option A (Technical/Builder angle):**

🟢 Shipped: Freya Auto-Approve v2.0 — a Chrome extension that auto-clicks approval buttons on Muse.ai so your AI agent doesn't make you click a thousand times.

When Freya asks permission to control your computer, run a command, or access a file — Muse throws an "Allow" button at you. Now it clicks itself.

**What it does:**
→ YOLO mode: toggle auto-approve with Ctrl+Shift+A
→ Undo last click: hit the orange button if you regret it
→ Per-site overrides: keep YOLO on for muse.ai, off everywhere else
→ Customizable button words: not just "Allow" — also "Approve", "Yes", "Got it", "Continue", "Review" and more
→ Click delay slider: set 0–5000ms so you have time to read what Freya is asking
→ Activity log + stats: see every approval with timestamps
→ Debug mode: on-page panel showing what buttons the script detects

**How it works:**
MutationObserver watches the DOM for new elements. When it finds a button matching your approval words, it dispatches a full pointer + mouse event sequence (for React compatibility), flashes the button green, shows a toast, and increments the counter. It also handles shadow DOM traversal and catches React spans with onClick handlers that aren't proper `<button>` tags.

Built as a MV3 Chrome extension. Content script + background service worker architecture. MIT licensed.

GitHub: https://github.com/dirtysouthalpha/freya-auto-approve

#ChromeExtension #AI #Productivity #MuseAI #React #OpenSource #DirtySouthAlpha

---

**Option B (Story/Relatable angle):**

Your AI agent just asked to control your computer. Again. And again. And again.

Every time Freya needs permission, Muse.ai throws an "Allow" button at you. Break your flow. Click the button. Go back to what you were doing. Do it 50 times in a row.

So I built Freya Auto-Approve — a Chrome extension that clicks the button for you.

🟢 YOLO mode: one toggle (or Ctrl+Shift+A) and approvals happen automatically
↩ Undo last click: hit the orange button if you regret it
⚙ Customizable words: "Allow", "Approve", "Yes", "Got it", "Continue" — or add your own
🌐 Per-site overrides: keep YOLO on for muse.ai, off everywhere else
📊 Activity log: see every approval with timestamps

The extension uses a MutationObserver to watch the DOM, dispatches full pointer + mouse events for React compatibility, and handles shadow DOM traversal. It even catches React spans with onClick handlers that aren't proper `<button>` tags.

MV3 Chrome extension. MIT licensed. Open source.

GitHub: https://github.com/dirtysouthalpha/freya-auto-approve

#ChromeExtension #AI #Productivity #OpenSource #DirtySouthAlpha

---

**Option C (Short/punchy):**

Built a Chrome extension that clicks "Allow" for you 500 times so you don't have to. 🟢

Freya Auto-Approve:
→ YOLO mode toggle (Ctrl+Shift+A)
→ Undo last click
→ Per-site overrides
→ Customizable button words
→ Activity log + stats

MutationObserver + full pointer event dispatch for React compatibility. MV3. MIT licensed.

GitHub: https://github.com/dirtysouthalpha/freya-auto-approve

#ChromeExtension #AI #Productivity #OpenSource