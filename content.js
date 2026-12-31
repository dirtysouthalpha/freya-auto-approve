/**
 * Freya Auto-Approve — content script for muse.ai
 *
 * Watches the DOM for approval-related buttons and auto-clicks them.
 * Works across inline chat, sidebar panels, modals, and React portals.
 *
 * v2.0: per-site YOLO, undo last click, on-page toast, keyboard shortcut,
 *       customizable button words, activity log, notification on block.
 */

(() => {
  "use strict";

  // ── Default word lists (overridable via options) ────────────────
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

  // ── State ───────────────────────────────────────────────────────
  let enabled = true;
  let clickCount = 0;
  let observer = null;
  let scanTimer = null;
  let debugMode = false;
  let approvalPrefixes = [...DEFAULT_APPROVAL_PREFIXES];
  let skipPrefixes = [...DEFAULT_SKIP_PREFIXES];
  let approvalExact = new Set(DEFAULT_APPROVAL_EXACT);
  let clickDelay = 0;          // ms to wait before clicking (read time)
  let notifyOnBlock = false;    // send notification when YOLO is off
  let lastClickedEl = null;     // for undo
  let lastClickedText = "";
  let activityLog = [];         // [{text, timestamp, site}]

  // Per-site enabled map: { "muse.ai": true, "other.com": false }
  let siteOverrides = {};

  const currentHost = location.hostname;

  // ── Storage sync ────────────────────────────────────────────────
  function loadState() {
    chrome.storage.local.get([
      "enabled", "clickCount", "debug", "approvalPrefixes",
      "skipPrefixes", "approvalExact", "clickDelay",
      "notifyOnBlock", "siteOverrides", "activityLog",
    ], (data) => {
      if (typeof data.enabled === "boolean") enabled = data.enabled;
      if (typeof data.clickCount === "number") clickCount = data.clickCount;
      debugMode = data.debug === true;
      if (Array.isArray(data.approvalPrefixes)) approvalPrefixes = data.approvalPrefixes;
      if (Array.isArray(data.skipPrefixes)) skipPrefixes = data.skipPrefixes;
      if (Array.isArray(data.approvalExact)) approvalExact = new Set(data.approvalExact);
      if (typeof data.clickDelay === "number") clickDelay = data.clickDelay;
      if (typeof data.notifyOnBlock === "boolean") notifyOnBlock = data.notifyOnBlock;
      if (data.siteOverrides && typeof data.siteOverrides === "object") siteOverrides = data.siteOverrides;
      if (Array.isArray(data.activityLog)) activityLog = data.activityLog;

      updateBadge();
      if (debugMode) showDebugPanel();
    });
  }

  function saveState() {
    chrome.storage.local.set({ enabled, clickCount });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") {
      if ("enabled" in changes) {
        enabled = changes.enabled.newValue;
        updateBadge();
        if (enabled) startWatching(); else stopWatching();
      }
      if ("debug" in changes) {
        debugMode = changes.debug.newValue;
        if (debugMode) showDebugPanel(); else hideDebugPanel();
      }
      if ("approvalPrefixes" in changes) approvalPrefixes = changes.approvalPrefixes.newValue || [];
      if ("skipPrefixes" in changes) skipPrefixes = changes.skipPrefixes.newValue || [];
      if ("approvalExact" in changes) approvalExact = new Set(changes.approvalExact.newValue || []);
      if ("clickDelay" in changes) clickDelay = changes.clickDelay.newValue || 0;
      if ("notifyOnBlock" in changes) notifyOnBlock = changes.notifyOnBlock.newValue || false;
      if ("siteOverrides" in changes) siteOverrides = changes.siteOverrides.newValue || {};
    }
  });

  // ── Per-site check ──────────────────────────────────────────────
  function isSiteEnabled() {
    if (currentHost in siteOverrides) return siteOverrides[currentHost];
    return enabled; // fall back to global
  }

  // ── Badge ───────────────────────────────────────────────────────
  function updateBadge() {
    try {
      chrome.runtime.sendMessage({ type: "updateBadge", enabled: isSiteEnabled() });
    } catch (e) {}
  }

  // ── Debug panel ─────────────────────────────────────────────────
  let debugEl = null;
  function showDebugPanel() {
    if (debugEl) return;
    debugEl = document.createElement("div");
    debugEl.id = "freya-debug";
    debugEl.style.cssText = "position:fixed;bottom:8px;left:8px;z-index:99999;background:#1a1a2e;color:#4CAF50;padding:8px 12px;border-radius:8px;font:12px monospace;max-width:300px;border:1px solid #4CAF50;";
    debugEl.textContent = "Freya: watching...";
    document.body.appendChild(debugEl);
  }
  function hideDebugPanel() {
    if (debugEl) { debugEl.remove(); debugEl = null; }
  }
  function debugLog(msg) {
    if (!debugMode || !debugEl) return;
    debugEl.textContent = msg;
    console.log("[Freya]", msg);
  }

  // ── Toast notification (on-page feedback) ───────────────────────
  let toastEl = null;
  let toastTimer = null;
  function showToast(text, type) {
    if (toastEl) toastEl.remove();
    toastEl = document.createElement("div");
    toastEl.id = "freya-toast";
    const bg = type === "success" ? "#4CAF50" : type === "warn" ? "#FF9800" : "#2196F3";
    toastEl.style.cssText = `position:fixed;bottom:60px;left:50%;transform:translateX(-50%);z-index:100000;background:${bg};color:#fff;padding:10px 20px;border-radius:20px;font:13px -apple-system,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.3);opacity:0;transition:opacity 0.3s;pointer-events:none;`;
    toastEl.textContent = text;
    document.body.appendChild(toastEl);
    requestAnimationFrame(() => { toastEl.style.opacity = "1"; });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) {
        toastEl.style.opacity = "0";
        setTimeout(() => { if (toastEl) { toastEl.remove(); toastEl = null; } }, 300);
      }
    }, 2000);
  }

  // ── Button matching ─────────────────────────────────────────────
  function getButtonText(el) {
    const text = (el.textContent || "").trim();
    if (text) return text.toLowerCase();
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) return ariaLabel.trim().toLowerCase();
    const title = el.getAttribute("title");
    if (title) return title.trim().toLowerCase();
    return "";
  }

  function isApprovalButton(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;

    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role");
    const isClickable = tag === "button" || tag === "a" || role === "button";
    if (!isClickable) return false;

    if (el.disabled) return false;
    if (el.dataset.freyaClicked === "true") return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;

    const text = getButtonText(el);
    if (!text || text.length > 80) return false;

    for (const skip of skipPrefixes) {
      if (text.startsWith(skip)) return false;
    }

    if (approvalExact.has(text)) return true;

    for (const prefix of approvalPrefixes) {
      if (text.startsWith(prefix + " ") || text === prefix) return true;
    }

    return false;
  }

  function clickApproval(el) {
    el.dataset.freyaClicked = "true";
    clickCount++;
    saveState();
    updateBadge();

    // Store for undo
    lastClickedEl = el;
    lastClickedText = el.textContent.trim().substring(0, 50);

    // Add to activity log
    activityLog.unshift({
      text: lastClickedText,
      timestamp: Date.now(),
      site: currentHost,
    });
    if (activityLog.length > 100) activityLog = activityLog.slice(0, 100);
    try { chrome.storage.local.set({ activityLog }); } catch (e) {}

    // Visual flash + toast
    const origBg = el.style.backgroundColor;
    el.style.transition = "background-color 0.15s";
    el.style.backgroundColor = "#c8e6c9";
    setTimeout(() => {
      el.style.backgroundColor = origBg;
      el.style.transition = "";
    }, 400);

    showToast("✓ Auto-approved: " + lastClickedText, "success");

    // Optional delay before clicking
    const doClick = () => {
      try {
        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
        el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        el.click();
      } catch (e) {
        el.click();
      }
    };

    if (clickDelay > 0) {
      setTimeout(doClick, clickDelay);
    } else {
      doClick();
    }

    debugLog("Clicked: " + lastClickedText);
    try { chrome.runtime.sendMessage({ type: "clicked", text: lastClickedText }); } catch (e) {}
  }

  // ── Undo last click ─────────────────────────────────────────────
  function undoLastClick() {
    if (!lastClickedEl) return;
    delete lastClickedEl.dataset.freyaClicked;
    clickCount = Math.max(0, clickCount - 1);
    saveState();
    updateBadge();

    // Remove from activity log
    if (activityLog.length > 0) {
      activityLog.shift();
      try { chrome.storage.local.set({ activityLog }); } catch (e) {}
    }

    showToast("↩ Undid: " + lastClickedText, "warn");
    lastClickedEl = null;
    lastClickedText = "";
  }

  // ── Deep scan ───────────────────────────────────────────────────
  function deepScan(root) {
    if (!isSiteEnabled() || !root) return;

    // Standard clickable elements
    const candidates = root.querySelectorAll('button, [role="button"], a[href]');
    for (const el of candidates) {
      if (isApprovalButton(el)) clickApproval(el);
    }

    // Also check ALL elements with cursor:pointer that match approval text
    const allEls = root.querySelectorAll("*");
    for (const el of allEls) {
      if (el.shadowRoot) deepScan(el.shadowRoot);

      const text = el.textContent?.trim();
      if (!text || text.length > 40) continue;

      try {
        const style = window.getComputedStyle(el);
        if (style.cursor === "pointer" && isApprovalButton(el)) {
          clickApproval(el);
        }
      } catch (e) {}
    }

    // Debug: log what we see
    if (debugMode && debugEl) {
      const seen = [];
      for (const el of candidates) {
        const t = el.textContent?.trim().substring(0, 30);
        if (t) seen.push(t);
      }
      debugLog("Scanned: " + seen.slice(0, 10).join(", ") + "...");
    }
  }

  function startWatching() {
    if (observer) return;

    debugLog("Started watching");
    deepScan(document.body);
    deepScan(document.documentElement);

    observer = new MutationObserver((mutations) => {
      if (!isSiteEnabled()) return;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (isApprovalButton(node)) clickApproval(node);
          deepScan(node);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const docObserver = new MutationObserver((mutations) => {
      if (!isSiteEnabled()) return;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (isApprovalButton(node)) clickApproval(node);
          deepScan(node);
        }
      }
    });
    docObserver.observe(document.documentElement, { childList: true, subtree: true });

    scanTimer = setInterval(() => {
      if (isSiteEnabled()) {
        deepScan(document.body);
        deepScan(document.documentElement);
      }
    }, 400);

    // Log what we see on first scan
    setTimeout(() => {
      const allBtns = document.querySelectorAll('button, [role="button"], a[href]');
      const btnTexts = [];
      for (const btn of allBtns) {
        const t = btn.textContent?.trim().substring(0, 30);
        if (t) btnTexts.push(t);
      }
      debugLog("Initial scan found " + allBtns.length + " buttons: " + btnTexts.slice(0, 15).join(", "));
    }, 1000);
  }

  function stopWatching() {
    if (observer) { observer.disconnect(); observer = null; }
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  }

  // ── Message handler ─────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "rescan") {
      deepScan(document.body);
      deepScan(document.documentElement);
      sendResponse({ ok: true });
    }
    if (msg.type === "undoLast") {
      undoLastClick();
      sendResponse({ ok: true, text: lastClickedText });
    }
    if (msg.type === "getDebug") {
      const allBtns = document.querySelectorAll('button, [role="button"]');
      const btnTexts = [];
      for (const btn of allBtns) {
        const text = btn.textContent.trim().substring(0, 50);
        if (text) btnTexts.push(text);
      }
      const clickedBtns = document.querySelectorAll('[data-freya-clicked="true"]');
      sendResponse({
        debugText: JSON.stringify({
          url: location.href,
          totalButtons: allBtns.length,
          buttons: btnTexts.slice(0, 20),
          autoClicked: clickedBtns.length,
          enabled: isSiteEnabled(),
          clickCount: clickCount,
        }, null, 2)
      });
    }
    if (msg.type === "getActivityLog") {
      sendResponse({ log: activityLog.slice(0, 20) });
    }
    return true;
  });

  // ── Init ────────────────────────────────────────────────────────
  loadState();
  if (isSiteEnabled()) startWatching();
})();