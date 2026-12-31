<p align="center">
  <img src="assets/hero.svg" width="100%" alt="Freya Auto-Approve: a Chrome extension that clicks Allow for you, so your Muse.ai agent keeps moving.">
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/version-2.1.1-F0884F?style=flat-square&labelColor=0C0A08" alt="Version 2.1.1"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/Chrome-Manifest_V3-4CAF50?style=flat-square&labelColor=0C0A08" alt="Chrome, Manifest V3"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-F7EADB?style=flat-square&labelColor=0C0A08" alt="MIT license"></a>
</p>

Every time your Muse.ai agent wants to run a command, open a file or use your computer, it stops and waits for you to press **Allow**. Freya Auto-Approve presses it for you. Flip YOLO mode on, get back to work, and check the log later to see what went through.

> [!IMPORTANT]
> **Upgrading from 2.0? Do it now.** Version 2.0 clicked matching buttons on every site you had open, even with YOLO mode off. Version 2.1 stays on Muse.ai, obeys the switch and leaves payments to you.

## See it

<table>
  <tr>
    <th width="35%">Toolbar popup</th>
    <th>Options page</th>
  </tr>
  <tr>
    <td valign="top"><img src="screenshots/popup-screenshot.png" alt="The popup, with the YOLO mode switch, approval counts and recent activity"></td>
    <td valign="top"><img src="screenshots/options-screenshot.png" alt="Part of the options page, with the click delay, the site list and export and import"></td>
  </tr>
</table>

<sub>Both show sample data. The button word lists sit at the top of the options page.</sub>

## Install

1. [Download the ZIP](https://github.com/dirtysouthalpha/freya-auto-approve/archive/refs/heads/main.zip) and unzip it, or clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the folder that holds `manifest.json`.
4. Pin Freya to your toolbar.

Muse tabs you already have open work right away.

Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> on a Mac) to switch YOLO mode. The toolbar badge reads **ON** while it's running and goes blank when it's off.

### Update

1. Put the new files in the same folder, over the old ones. If you cloned the repo, run `git pull`.
2. Open `chrome://extensions` and click the reload arrow on Freya's card.

Your settings stay, and Freya starts again in your open Muse tabs. If you turn the extension off and on again on that page, refresh those tabs yourself.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
  <img src="assets/how-it-works-light.svg" width="100%" alt="Four steps. Spot it: watches the page for new buttons and rescans it every 400 ms. Read it: leaves payments and skip words alone, then looks for an approval word. Click it: sends a full pointer and mouse press so React buttons respond. Show it: flashes the button, pops a toast and adds a line to the activity log.">
</picture>

It checks buttons, links and anything marked up as a button, including those inside open shadow DOM. Text longer than 80 characters is ignored.

## What it clicks

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/button-words-dark.svg">
  <img src="assets/button-words-light.svg" width="100%" alt="Default approval words, from allow and approve to resume and review, beside the skip words it leaves alone, such as deny, reject, cancel and delete, and anything that looks like a payment.">
</picture>

A button matches when its text is one of these words or starts with one, so "Allow for this task" counts. You can change all three lists (approval, skip and exact match) on the options page.

## Where it won't click

- **Other websites.** Freya only works on Muse.ai. To use it somewhere else, add that site on the options page, and Chrome will ask you to allow it.
- **Payments.** It leaves a button for you when the button or the box around it mentions paying, buying or an amount of money, when the page or its address looks like a checkout, or when there's a card field on the page. Your word lists can't override this.
- **Anywhere, when YOLO mode is off.** That includes a click already counting down.

The payment check goes by words and page layout, so it can miss an unusual checkout, and it will sometimes hold back a harmless button. If money can move on a site, don't add that site.

## What you can set

| Setting | What it does |
|---|---|
| **YOLO mode** | Turns all auto-clicking on or off, from the popup or the keyboard |
| **Sites** | Switches Muse.ai on its own, and adds or removes other sites |
| **Click delay** | Waits up to 5 seconds before each click |
| **Button words** | Your own approval, skip and exact-match lists |
| **Activity log** | Keeps the last 100 approvals and shows the latest 10 in the popup, with times |
| **Undo Last** | Takes the last approval off the count and the log |
| **Export and import** | Saves your settings as JSON, or loads them from a file |
| **Debug mode** | Shows on the page which buttons Freya can see |

## Known gaps

- **Undo can't take back an approval.** Whatever Muse started keeps going. If the button is still on the page, Freya clicks it again.
- **The desktop notification option doesn't do anything yet.**

## What's in the repo

| Path | What it is |
|---|---|
| `manifest.json` | Extension manifest |
| `content.js` | Finds and clicks approval buttons, and holds back on payments |
| `background.js` | Badge, keyboard shortcut and the sites you add |
| `popup.html`, `popup.js` | Toolbar popup |
| `options.html`, `options.js` | Options page |
| `icons/` | Toolbar icons |
| `assets/` | README graphics, social preview and promo tile, all built by `assets/src/build.py` |
| `tests/` | Checks what gets clicked: `cd tests && npm install && npm test` |
| `docs/linkedin/` | Launch post drafts |

## Why "Freya"?

Freya is the Norse goddess with a cloak of falcon feathers and a gift for seeing what's coming. That's why the check mark in the icon ends in a feather.

## License

[MIT](LICENSE). Use it, share it, change it. The fonts in `assets/src/fonts` are Anton and DM Sans, under the SIL Open Font License.

<br>

<p align="center">
  <a href="https://dirtysouthalpha.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/dirty-south-alpha-dark.svg">
      <img src="assets/dirty-south-alpha-light.svg" height="34" alt="Dirty South Alpha">
    </picture>
  </a>
  <br>
  <sub>Built by Brandon Goolsby</sub>
</p>
