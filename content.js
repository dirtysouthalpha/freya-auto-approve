/**
 * Freya Auto-Approve — content script for muse.ai and sites the user adds
 *
 * Watches the DOM for approval-related buttons and auto-clicks them.
 * Works across inline chat, sidebar panels, modals, and React portals.
 *
 * v2.0: per-site YOLO, undo last click, on-page toast, keyboard shortcut,
 *       customizable button words, activity log, notification on block.
 * v2.1: does nothing until the saved settings are read, always obeys the
 *       YOLO switch, and never clicks payment buttons or on payment pages.
 * v2.1.1: one copy per page. Copies left behind by an update, a reload or a
 *       removal switch themselves off.
 */

(() => {
  "use strict";

  // ── One copy per page ───────────────────────────────────────────
  // A removed or updated extension leaves its old content script running in
  // open pages. Every copy listens for HELLO: a working one answers it, so the
  // newcomer leaves, and one that lost its extension switches itself off.
  const HELLO = "freya-auto-approve:hello";
  const hasExtension = () => {
    try { return Boolean(chrome.runtime?.id); } catch (e) { return false; }
  };
  if (!document.dispatchEvent(new CustomEvent(HELLO, { cancelable: true }))) return;

  function onHello(e) {
    if (hasExtension()) e.preventDefault(); else shutDown();
  }
  document.addEventListener(HELLO, onHello);

  function shutDown() {
    enabled = false; // also cancels a click that is waiting on the delay
    stopWatching();
    hideDebugPanel();
    document.removeEventListener(HELLO, onHello);
  }

  // 2.1.0 doesn't know HELLO, but it holds back while the page has a card
  // field. This empty, hidden one keeps a left-behind 2.1.0 from clicking.
  const STOP_OLD = "freya-stops-old-copies card-number";
  const isStopper = (el) => el.tagName === "SELECT" && el.dataset.testid === STOP_OLD && el.hidden
    && el.options.length === 0 && el.parentElement === el.ownerDocument.documentElement;
  function stopOldCopies() {
    if ([...document.documentElement.children].some((el) => el.tagName === "SELECT" && isStopper(el))) return;
    const el = document.createElement("select");
    el.hidden = true;
    el.dataset.testid = STOP_OLD;
    document.documentElement.append(el);
  }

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
  let enabled = false;         // stays off until storage says otherwise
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
  const waiting = new WeakSet(); // buttons counting down their click delay
  let oldMarks = new WeakSet(); // buttons an older version had already handled
  let lastClickedText = "";
  let activityLog = [];         // [{text, timestamp, site}]

  // Per-site enabled map: { "muse.ai": true, "other.com": false }
  let siteOverrides = {};

  // about:blank and srcdoc frames have no hostname, so use the frame's origin
  const currentHost = (location.hostname
    || (self.origin || "").replace(/^\w+:\/\/([^:/]*).*$/, "$1").replace("null", "")
    || (location.ancestorOrigins?.[0] || "").replace(/^\w+:\/\//, "").replace(/:\d+$/, "")
  ).replace(/^www\./, "");
  const isMuse = /(^|\.)muse\.ai$/.test(currentHost);

  // ── Storage sync ────────────────────────────────────────────────
  function loadState() {
    chrome.storage.local.get([
      "enabled", "clickCount", "debug", "approvalPrefixes",
      "skipPrefixes", "approvalExact", "clickDelay",
      "notifyOnBlock", "siteOverrides", "activityLog",
    ], (data) => {
      enabled = data.enabled !== false;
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
      applyState();
    });
  }

  function applyState() {
    if (isSiteEnabled()) startWatching(); else stopWatching();
  }

  let countChange = 0;
  function addToCount(n) {
    countChange += n;
    if (countChange !== n) return; // a read is already on its way
    chrome.storage.local.get(["clickCount"], (data) => {
      clickCount = Math.max(0, (data.clickCount || 0) + countChange);
      countChange = 0;
      chrome.storage.local.set({ clickCount });
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") {
      if ("enabled" in changes) {
        enabled = changes.enabled.newValue;
        updateBadge();
        applyState();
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
      if ("siteOverrides" in changes) {
        siteOverrides = changes.siteOverrides.newValue || {};
        applyState();
      }
    }
  });

  // ── Per-site check ──────────────────────────────────────────────
  function isSiteEnabled() {
    if (!enabled) return false; // the YOLO switch always wins
    const key = isMuse ? "muse.ai" : currentHost;
    const own = Object.hasOwn(siteOverrides, key) ? siteOverrides[key] : undefined;
    return isMuse ? own !== false : own === true;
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
    toastEl.id = "freya-note";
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
    if (el.dataset.freyaApproved === "true" || waiting.has(el) || oldMarks.has(el)) return false;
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

  // ── Payment guard ───────────────────────────────────────────────
  // Runs before every click and can't be switched off by the word lists.
  // When in doubt it leaves the button for the person to press.
  const PAY_WORDS = /\b(pay|pays|paying|payments?|purchas\w*|buy|buying|(?<!in )orders?|ordering|(?<!git )check ?-?out|subscri\w*|donat\w*|transfers?|transferring|wire|deposit|withdraw\w*|send (money|funds)|billing|invoice|charge|renew\w*|upgrade|bid|bet|tip)\b/i;
  const MONEY = /[$€£¥₹]\s?\d|\b\d[\d,.]*\s?(usd|eur|gbp|cad|aud|dollars?|euros?|pounds?)\b|\b(usd|eur|gbp|cad|aud)\s?\d/i;
  const PAY_CONTEXT = /\b(payment method|place (your |the )?order|order total|total due|amount due|billing address|card number|card ending|credit card|debit card|purchas\w*|buy|buying|pay|paying|payments?|(?<!git )checkout|check out|subscription|donat\w*|send (money|funds)|bank transfer|wire transfer)\b/i;
  const PAY_URL = /(^|[/._#?-])(checkout|payments?|pay|billing|purchase|buy|cart|donate|subscribe|invoices?)([/._#?=&-]|$)/i;
  const PAY_FRAME = /stripe\.com|paypal|braintree|squareup|squarecdn|adyen|checkout\.com|authorize\.net|pay\.google|klarna|affirm|afterpay|worldpay|cybersource|recurly|chargebee|paddle\.com|shop\.app|(^|[^a-z])(card|payment|checkout|cvc|cvv)([^a-z]|$)/i;
  const CARD_FIELD = /card.?(num|no\b)|cc.?(num|exp|csc|cvc|cvv)|\bcvc\b|\bcvv2?\b|security.?code|(credit|debit).?card|\biban\b|routing.?num|account.?num/i;

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    return r.width > 10 && r.height > 10;
  }

  // Everything matching the selector, open shadow roots included
  function deepQuery(root, selector) {
    const found = [...root.querySelectorAll(selector)];
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) found.push(...deepQuery(el.shadowRoot, selector));
    }
    return found;
  }

  function hasPaymentFields(doc) {
    for (const f of deepQuery(doc, "input, select")) {
      if (isStopper(f)) continue;
      if (/(^|\s)cc-/.test(f.getAttribute("autocomplete") || "")) return true;
      const label = ["name", "id", "placeholder", "aria-label", "data-testid"]
        .map((a) => f.getAttribute(a) || "").join(" ");
      if (CARD_FIELD.test(label)) return true;
    }
    for (const frame of deepQuery(doc, "iframe")) {
      if (!isVisible(frame)) continue; // hidden fraud-check frames are common
      const label = ["src", "name", "id", "title"].map((a) => frame.getAttribute(a) || "").join(" ");
      if (PAY_FRAME.test(label)) return true;
      try {
        if (frame.contentDocument && hasPaymentFields(frame.contentDocument)) return true;
      } catch (e) {}
    }
    return false;
  }

  function isPaymentPage() {
    // This frame, then every parent frame we are allowed to read
    for (let w = window; ; w = w.parent) {
      try {
        const l = w.location;
        if (/^https?:$/.test(l.protocol) && PAY_URL.test(l.hostname + l.pathname + l.hash)) return true;
        if (hasPaymentFields(w.document)) return true;
      } catch (e) {
        if (PAY_URL.test(document.referrer.replace(/^https?:\/\//, "").split("?")[0])) return true;
        return false;
      }
      if (w === w.parent) return false;
    }
  }

  // Text with a space between pieces, so "$25 USD" + "Allow" doesn't run together
  function spacedText(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walk.nextNode()) parts.push(walk.currentNode.nodeValue.trim());
    return parts.filter(Boolean).join(" ");
  }

  function isPaymentButton(el) {
    const label = [spacedText(el), el.textContent, el.getAttribute("aria-label"), el.getAttribute("title")].join(" ");
    if (PAY_WORDS.test(label) || MONEY.test(label)) return true;

    // What the button is asking about: its dialog or form, or the few boxes around it
    const box = el.closest("form, dialog, [role=dialog], [role=alertdialog]");
    const around = box ? [box] : [];
    for (let p = el.parentElement, i = 0; p && p !== document.body && i < 4; p = p.parentElement, i++) around.push(p);
    return around.some((b) => {
      const t = spacedText(b);
      return (b === box || t.length <= 600) && (MONEY.test(t) || PAY_CONTEXT.test(t));
    });
  }

  const heldBack = new WeakSet();
  function isPayment(el) {
    if (!isPaymentButton(el) && !isPaymentPage()) return false;
    if (!heldBack.has(el)) {
      heldBack.add(el);
      showToast("Looks like a payment, so this one is yours to press", "warn");
      debugLog("Left for you: " + el.textContent.trim().substring(0, 50));
    }
    return true;
  }

  function clickApproval(el) {
    if (isPayment(el)) return;
    if (clickDelay <= 0) return approveNow(el);
    waiting.add(el);

    showToast(`Clicking in ${clickDelay / 1000}s: ` + el.textContent.trim().substring(0, 50), "info");
    setTimeout(() => {
      // Things may have changed during the wait
      waiting.delete(el);
      if (!hasExtension()) return shutDown();
      if (el.isConnected && isApprovalButton(el) && isSiteEnabled() && !isPayment(el)) approveNow(el);
    }, clickDelay);
  }

  function approveNow(el) {
    el.dataset.freyaApproved = "true";
    addToCount(1);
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

    try {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    } catch (e) {}
    el.click();

    debugLog("Clicked: " + lastClickedText);
    try { chrome.runtime.sendMessage({ type: "clicked", text: lastClickedText }); } catch (e) {}
  }

  // ── Undo last click ─────────────────────────────────────────────
  function undoLastClick() {
    if (!lastClickedEl) return;
    delete lastClickedEl.dataset.freyaApproved;
    addToCount(-1);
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
    deepScan(document.documentElement);

    observer = new MutationObserver((mutations) => {
      if (!hasExtension()) return shutDown();
      if (!isSiteEnabled()) return;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.id === "freya-toast") { node.remove(); continue; } // from a 2.0 or 2.1.0 copy
          if (isApprovalButton(node)) clickApproval(node);
          deepScan(node);
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    scanTimer = setInterval(() => {
      if (!hasExtension()) return shutDown();
      stopOldCopies();
      if (isSiteEnabled()) {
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
      const clickedBtns = document.querySelectorAll('[data-freya-approved="true"]');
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
  stopOldCopies();
  oldMarks = new WeakSet(deepQuery(document, '[data-freya-clicked="true"]'));
  document.querySelectorAll("#freya-toast, #freya-debug").forEach((el) => el.remove());
  loadState(); // starts watching once the settings are in
})();
