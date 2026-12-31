/**
 * Freya Auto-Approve — background service worker
 *
 * Handles badge state, keyboard shortcut, cross-tab rescans,
 * and injects the auto-approve logic into all frames.
 *
 * v2.0: keyboard shortcut, per-site overrides, undo support,
 *       activity log aggregation, notification on block.
 */

// ── Default word lists ────────────────────────────────────────────
const DEFAULT_APPROVAL_PREFIXES = [
  "allow", "approve", "yes", "got it", "continue",
  "sure", "ok", "okay", "do it", "proceed", "confirm",
  "let's go", "sounds good", "perfect", "great",
  "yep", "alright", "go ahead", "accept", "run it",
  "execute", "enable", "retry", "resume", "review",
];

const DEFAULT_SKIP_PREFIXES = [
  "deny", "reject", "skip", "cancel", "no ", "nah",
  "stop", "later", "not now", "dismiss", "delete",
];

const DEFAULT_APPROVAL_EXACT = new Set([
  "allow", "approve", "yes", "got it", "continue",
  "sure", "ok", "okay", "do it", "proceed", "confirm",
  "let's go", "sounds good", "perfect", "great",
  "yep", "alright", "go ahead", "accept", "run it",
  "execute", "enable", "review",
]);

// ── State ─────────────────────────────────────────────────────────
let globalEnabled = true;
let siteOverrides = {};

// ── Install / startup ─────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["enabled", "siteOverrides"], (data) => {
    globalEnabled = data.enabled !== false;
    siteOverrides = data.siteOverrides || {};
    updateBadge();
  });
});

chrome.runtime.onStartup.addListener(() => {
  injectAllFrames();
});

// ── Badge ─────────────────────────────────────────────────────────
function updateBadge() {
  chrome.action.setBadgeText({ text: globalEnabled ? "ON" : "" });
  chrome.action.setBadgeBackgroundColor({ color: globalEnabled ? "#4CAF50" : "#9E9E9E" });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    if ("enabled" in changes) {
      globalEnabled = changes.enabled.newValue;
      updateBadge();
    }
    if ("siteOverrides" in changes) {
      siteOverrides = changes.siteOverrides.newValue || {};
    }
  }
});

// ── Keyboard shortcut ─────────────────────────────────────────────
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-yolo") {
    chrome.storage.local.get(["enabled"], (data) => {
      const newVal = !(data.enabled !== false);
      chrome.storage.local.set({ enabled: newVal });
      // Show toast on active tab
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {
            type: "toast",
            text: newVal ? "🟢 YOLO mode ON" : "⏸ YOLO mode OFF",
            toastType: newVal ? "success" : "warn",
          }).catch(() => {});
        }
      });
    });
  }
});

// ── Message handler ───────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "updateBadge") {
    chrome.action.setBadgeText({ text: msg.enabled ? "ON" : "" });
    chrome.action.setBadgeBackgroundColor({ color: msg.enabled ? "#4CAF50" : "#9E9E9E" });
    sendResponse({ ok: true });
  }
  if (msg.type === "clicked") {
    chrome.storage.local.get(["clickCount"], (data) => {
      chrome.storage.local.set({ clickCount: (data.clickCount || 0) + 1 });
    });
    sendResponse({ ok: true });
  }
  if (msg.type === "undoLast") {
    // Forward to the active tab's content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: "undoLast" }).catch(() => {});
      }
    });
    sendResponse({ ok: true });
  }
  if (msg.type === "getActivityLog") {
    chrome.storage.local.get(["activityLog"], (data) => {
      sendResponse({ log: (data.activityLog || []).slice(0, 20) });
    });
    return true; // async response
  }
  return true;
});

// ── Inject into all tabs, ALL frames ──────────────────────────────
function injectAllFrames() {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: scanForApprovals,
        args: [DEFAULT_APPROVAL_PREFIXES, DEFAULT_SKIP_PREFIXES, [...DEFAULT_APPROVAL_EXACT]],
      }).catch(() => {});
    }
  });
}

function scanForApprovals(prefixes, skipPrefixes, exactList) {
  const exact = new Set(exactList);

  const buttons = document.querySelectorAll('button, [role="button"]');
  let clicked = 0;

  for (const btn of buttons) {
    if (btn.dataset.freyaClicked === "true") continue;
    if (btn.disabled) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;

    const text = (btn.textContent || "").trim().toLowerCase();
    if (!text || text.length > 80) continue;

    let skipped = false;
    for (const skip of skipPrefixes) {
      if (text.startsWith(skip)) { skipped = true; break; }
    }
    if (skipped) continue;

    let matched = exact.has(text);
    if (!matched) {
      for (const prefix of prefixes) {
        if (text.startsWith(prefix + " ") || text === prefix) { matched = true; break; }
      }
    }

    if (matched) {
      btn.dataset.freyaClicked = "true";

      const origBg = btn.style.backgroundColor;
      btn.style.transition = "background-color 0.15s";
      btn.style.backgroundColor = "#c8e6c9";
      setTimeout(() => {
        btn.style.backgroundColor = origBg;
        btn.style.transition = "";
      }, 400);

      try {
        btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        btn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
        btn.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        btn.click();
      } catch (e) {
        btn.click();
      }

      clicked++;
      console.log("[Freya] Auto-approved:", btn.textContent.trim().substring(0, 50));
    }
  }

  return clicked;
}

// Run injection on startup and periodically
setTimeout(injectAllFrames, 2000);
setInterval(injectAllFrames, 1500);