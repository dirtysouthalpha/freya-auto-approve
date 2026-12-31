/**
 * Freya Auto-Approve — background service worker
 *
 * Handles badge state, the keyboard shortcut, and which sites
 * content.js runs on. It never clicks anything itself.
 *
 * v2.1.1: starts content.js in tabs that are already open.
 * v2.1: stopped scanning every open tab. Freya now stays on muse.ai
 *       unless the user adds another site.
 */

// ── State ─────────────────────────────────────────────────────────
let globalEnabled = true;

// ── Install / startup ─────────────────────────────────────────────
function refresh() {
  chrome.storage.local.get(["enabled"], (data) => {
    globalEnabled = data.enabled !== false;
    updateBadge();
  });
  return syncSites();
}
chrome.runtime.onInstalled.addListener(async () => {
  await refresh();
  const added = await chrome.scripting.getRegisteredContentScripts();
  startInOpenTabs([chrome.runtime.getManifest().content_scripts[0], ...added].flatMap((s) => s.matches));
});
chrome.runtime.onStartup.addListener(refresh);

// ── Tabs that are already open ────────────────────────────────────
// Chrome only runs content scripts on pages loaded after an install or
// update. content.js checks for a running copy, so this never doubles up.
async function startInOpenTabs(matches) {
  const tabs = await chrome.tabs.query({ url: matches });
  for (const tab of tabs) {
    if (tab.discarded) continue; // loads content.js itself when it wakes
    chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["content.js"] })
      .catch(() => {}); // closed meanwhile, or a page Chrome keeps off limits
  }
}

// ── Sites the user added ──────────────────────────────────────────
// muse.ai is covered by the manifest. content.js runs on any other site
// only after the user adds it on the options page and grants access.
const SITE_ID = "site:";
let syncing = Promise.resolve();

function syncSites() {
  syncing = syncing.then(async () => {
    const { siteOverrides = {} } = await chrome.storage.local.get(["siteOverrides"]);
    const wanted = [];
    for (const [host, on] of Object.entries(siteOverrides)) {
      if (on !== true || !/^[a-z0-9.-]+$/.test(host) || /(^|\.)muse\.ai$/.test(host)) continue;
      const origins = [`https://${host}/*`, `https://www.${host}/*`];
      if (await chrome.permissions.contains({ origins })) wanted.push({ host, origins });
    }

    const current = (await chrome.scripting.getRegisteredContentScripts())
      .map((s) => s.id).filter((id) => id.startsWith(SITE_ID));
    const stale = current.filter((id) => !wanted.some((w) => SITE_ID + w.host === id));
    if (stale.length) await chrome.scripting.unregisterContentScripts({ ids: stale });

    const fresh = wanted.filter((w) => !current.includes(SITE_ID + w.host));
    if (fresh.length) {
      await chrome.scripting.registerContentScripts(fresh.map((w) => ({
        id: SITE_ID + w.host,
        matches: w.origins,
        js: ["content.js"],
        runAt: "document_idle",
        allFrames: true,
        matchOriginAsFallback: true,
      })));
      startInOpenTabs(fresh.flatMap((w) => w.origins));
    }
  }).catch((e) => console.warn("[Freya] Could not update the site list:", e));
  return syncing;
}
chrome.permissions.onAdded.addListener(syncSites);
chrome.permissions.onRemoved.addListener(syncSites);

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
      syncSites();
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
    // content.js keeps the count; the popup listens for this one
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
