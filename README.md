# Freya Auto-Approve

<div align="center">

![Freya Auto-Approve](social-preview.png)

**Auto-click approval buttons on Muse.ai so Freya doesn't make you click a thousand times.**

[![Chrome Extension](https://img.shields.io/badge/Chrome-MV3%20Extension-4CAF50?style=for-the-badge&logo=google-chrome)](https://github.com/dirtysouthalpha/freya-auto-approve)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)
[![DirtySouthAlpha](https://img.shields.io/badge/DirtySouthAlpha-Brand-1a1a2e?style=for-the-badge)](https://dirtysouthalpha.com)

</div>

When your AI agent (Freya) asks for permission to do something — control your computer, run a command, access a file — Muse shows an "Allow" button. If you're in YOLO mode, this extension clicks it for you automatically.

## Install

1. Download or clone this repo
2. Open Chrome → `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **"Load unpacked"** → select the `freya-auto-approve` folder
5. Pin the extension to your toolbar

## Features

![Feature Grid](feature-grid.png)

### 🟢 YOLO Mode
Toggle auto-approve on/off with one click or **Ctrl+Shift+A** (Mac: **⌘+Shift+A**). The badge shows ON/OFF at a glance.

### ↩ Undo Last Click
Accidentally approved something you didn't mean to? Hit the undo button in the popup to reverse the last auto-click.

### 📊 Stats & Activity Log
See how many approvals have been auto-clicked, with a timestamped activity log of recent actions.

### ⚙ Customizable Button Words
Not just "Allow"? Configure which button texts trigger auto-approve:
- **Approval prefixes**: `allow`, `approve`, `yes`, `got it`, `continue`, `review`, and more
- **Skip prefixes**: `deny`, `reject`, `cancel`, `skip` — these are never clicked
- **Exact matches**: precise text matching for edge cases

### 🌐 Per-Site Overrides
Enable or disable YOLO mode per website. Keep it on for muse.ai, off for everything else.

### ⏱ Click Delay
Want to read what Freya is asking before it gets auto-approved? Set a delay (0–5000ms) so you have time to see the request.

### 🔔 Notification on Block
When YOLO is off and an approval appears, get a desktop notification instead of waiting silently.

### 📦 Export / Import Settings
Share your configuration with others or backup your preferences as JSON.

### 🐛 Debug Mode
Toggle debug mode to see an on-page panel showing what buttons the script detects and what it clicks.

## How It Works

![How It Works](how-it-works.png)

The extension uses a **MutationObserver** to watch for new DOM elements, plus a periodic scan (every 400ms) as a safety net. When it finds a button matching your approval words, it:

1. Dispatches a full pointer + mouse event sequence (for React compatibility)
2. Flashes the button green briefly
3. Shows a toast notification on the page
4. Increments the counter

It also handles **shadow DOM** traversal and checks elements with `cursor: pointer` that aren't proper `<button>` tags (catches React spans with onClick handlers).

## Keyboard Shortcut

| Action | Windows/Linux | Mac |
|--------|--------------|-----|
| Toggle YOLO mode | `Ctrl+Shift+A` | `⌘+Shift+A` |

## Screenshots

| Popup | Options Page |
|-------|-------------|
| ![Popup](screenshots/popup-screenshot.png) | ![Options](screenshots/options-screenshot.png) |

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 extension manifest |
| `content.js` | Main auto-approve logic (runs on muse.ai) |
| `background.js` | Service worker — badge, keyboard shortcut, cross-tab injection |
| `popup.html/js` | Toolbar popup — toggle, undo, stats, activity log |
| `options.html/js` | Full settings page — words, per-site, delay, export/import |
| `icons/` | Extension icons (green circle) |
| `gen-icons.py` | Icon generator script |
| `gen-assets.py` | DirtySouthAlpha branding asset generator |
| `social-preview.png` | GitHub repo social preview card |
| `promo-tile.png` | Chrome Web Store promo tile |
| `how-it-works.png` | 4-step flow diagram |
| `feature-grid.png` | Feature overview infographic |
| `dsa-banner.png` | DirtySouthAlpha branding banner |

## License

MIT — use it, share it, modify it.

## Why "Freya"?

Named after the Norse goddess who could see beyond fate — because sometimes your AI agent sees something you need to approve, and you'd rather not break your flow to click a button.

---

<div align="center">

**[DirtySouthAlpha](https://dirtysouthalpha.com)** — Built by Brandon Goolsby

*Making AI agents work harder so you don't have to.*

</div>