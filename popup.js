/**
 * Freya Auto-Approve — popup script
 *
 * v2.0: undo button, session counter, activity log, options link.
 */

const toggle = document.getElementById("toggle");
const debugToggle = document.getElementById("debug-toggle");
const countEl = document.getElementById("count");
const sessionCountEl = document.getElementById("session-count");
const undoBtn = document.getElementById("undo-btn");
const optionsBtn = document.getElementById("options-btn");
const activityList = document.getElementById("activity-list");
const activityCount = document.getElementById("activity-count");
const debugOutput = document.getElementById("debug-output");

let sessionClicks = 0;
let canUndo = false;

// ── Load current state ────────────────────────────────────────────
chrome.storage.local.get(["enabled", "clickCount", "debug", "activityLog"], (data) => {
  toggle.checked = data.enabled !== false;
  debugToggle.checked = data.debug === true;
  countEl.textContent = data.clickCount || 0;
  if (debugToggle.checked) debugOutput.style.display = "block";

  // Render activity log
  renderActivityLog(data.activityLog || []);
});

// ── Toggle YOLO mode ──────────────────────────────────────────────
toggle.addEventListener("change", () => {
  chrome.storage.local.set({ enabled: toggle.checked });
});

// ── Toggle debug mode ─────────────────────────────────────────────
debugToggle.addEventListener("change", () => {
  chrome.storage.local.set({ debug: debugToggle.checked });
  debugOutput.style.display = debugToggle.checked ? "block" : "none";
});

// ── Undo last click ───────────────────────────────────────────────
undoBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "undoLast" }, (resp) => {
    if (resp && resp.ok) {
      canUndo = false;
      undoBtn.disabled = true;
      sessionClicks = Math.max(0, sessionClicks - 1);
      sessionCountEl.textContent = sessionClicks;
      // Refresh activity log
      refreshActivityLog();
    }
  });
});

// ── Options page ──────────────────────────────────────────────────
optionsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

// ── Listen for messages from content script / background ──────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "debug" && debugToggle.checked) {
    debugOutput.style.display = "block";
    debugOutput.textContent = msg.text;
    debugOutput.scrollTop = debugOutput.scrollHeight;
  }
  if (msg.type === "clicked") {
    sessionClicks++;
    sessionCountEl.textContent = sessionClicks;
    countEl.textContent = parseInt(countEl.textContent || "0") + 1;
    canUndo = true;
    undoBtn.disabled = false;
    // Refresh activity log after a short delay (content script saves async)
    setTimeout(refreshActivityLog, 200);
  }
});

// ── Render activity log ───────────────────────────────────────────
function renderActivityLog(log) {
  if (!log || log.length === 0) {
    activityList.innerHTML = '<div class="activity-empty">No approvals yet</div>';
    activityCount.textContent = "";
    return;
  }

  activityCount.textContent = log.length + " total";
  const html = log.slice(0, 10).map((entry) => {
    const time = formatTime(entry.timestamp);
    return `<div class="activity-item">
      <span class="text">✓ ${escapeHtml(entry.text)}</span>
      <span class="time">${time}</span>
    </div>`;
  }).join("");
  activityList.innerHTML = html;
}

function refreshActivityLog() {
  chrome.runtime.sendMessage({ type: "getActivityLog" }, (resp) => {
    if (resp && resp.log) {
      renderActivityLog(resp.log);
    }
  });
}

// ── Helpers ───────────────────────────────────────────────────────
function formatTime(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return diffMin + "m ago";
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + "h ago";
  return d.toLocaleDateString();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ── Poll debug info from active tab ───────────────────────────────
function pollDebug() {
  if (!debugToggle.checked) return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { type: "getDebug" }, (resp) => {
      if (chrome.runtime.lastError) return;
      if (resp && resp.debugText) {
        debugOutput.style.display = "block";
        debugOutput.textContent = resp.debugText;
      }
    });
  });
}
setInterval(pollDebug, 1000);
pollDebug();

// ── Initial activity log load ─────────────────────────────────────
refreshActivityLog();