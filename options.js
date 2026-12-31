/**
 * Freya Auto-Approve — options page script
 *
 * v2.0: custom word lists, per-site overrides, click delay,
 *       notification toggle, export/import settings.
 */

const DEFAULTS = {
  approvalPrefixes: [
    "allow", "approve", "yes", "got it", "continue",
    "sure", "ok", "okay", "do it", "proceed", "confirm",
    "let's go", "sounds good", "perfect", "great",
    "yep", "alright", "go ahead", "accept", "run it",
    "execute", "enable", "retry", "resume", "review",
  ],
  skipPrefixes: [
    "deny", "reject", "skip", "cancel", "no ", "nah",
    "stop", "later", "not now", "dismiss", "delete",
  ],
  approvalExact: [
    "allow", "approve", "yes", "got it", "continue",
    "sure", "ok", "okay", "do it", "proceed", "confirm",
    "let's go", "sounds good", "perfect", "great",
    "yep", "alright", "go ahead", "accept", "run it",
    "execute", "enable", "review",
  ],
  clickDelay: 0,
  notifyOnBlock: false,
};

const approvalWordsEl = document.getElementById("approval-words");
const skipWordsEl = document.getElementById("skip-words");
const exactWordsEl = document.getElementById("exact-words");
const delaySlider = document.getElementById("click-delay");
const delayValue = document.getElementById("delay-value");
const notifyCheck = document.getElementById("notify-on-block");
const siteList = document.getElementById("site-list");
const saveBtn = document.getElementById("save-btn");
const exportBtn = document.getElementById("export-btn");
const importBtn = document.getElementById("import-btn");
const importFile = document.getElementById("import-file");
const resetBtn = document.getElementById("reset-btn");
const statusMsg = document.getElementById("status-msg");

// ── Load current settings ─────────────────────────────────────────
chrome.storage.local.get([
  "approvalPrefixes", "skipPrefixes", "approvalExact",
  "clickDelay", "notifyOnBlock", "siteOverrides",
], (data) => {
  approvalWordsEl.value = (data.approvalPrefixes || DEFAULTS.approvalPrefixes).join(", ");
  skipWordsEl.value = (data.skipPrefixes || DEFAULTS.skipPrefixes).join(", ");
  exactWordsEl.value = (data.approvalExact || DEFAULTS.approvalExact).join(", ");

  const delay = data.clickDelay || 0;
  delaySlider.value = delay;
  delayValue.textContent = delay + "ms";

  notifyCheck.checked = data.notifyOnBlock === true;

  renderSiteList(data.siteOverrides || {});
});

// ── Delay slider ──────────────────────────────────────────────────
delaySlider.addEventListener("input", () => {
  delayValue.textContent = delaySlider.value + "ms";
});

// ── Render per-site list ──────────────────────────────────────────
function renderSiteList(overrides) {
  const sites = Object.keys(overrides);
  if (sites.length === 0) {
    siteList.innerHTML = '<li class="site-item" style="color:#555;font-size:12px">No sites recorded yet — visit muse.ai first.</li>';
    return;
  }

  siteList.innerHTML = sites.map((site) => {
    const checked = overrides[site] !== false;
    return `<li class="site-item">
      <span class="site-name">${escapeHtml(site)}</span>
      <label class="site-toggle">
        <input type="checkbox" data-site="${escapeHtml(site)}" ${checked ? "checked" : ""}>
        <span class="site-slider"></span>
      </label>
    </li>`;
  }).join("");
}

// ── Save settings ─────────────────────────────────────────────────
saveBtn.addEventListener("click", () => {
  const approvalPrefixes = parseWords(approvalWordsEl.value);
  const skipPrefixes = parseWords(skipWordsEl.value);
  const approvalExact = parseWords(exactWordsEl.value);
  const clickDelay = parseInt(delaySlider.value) || 0;
  const notifyOnBlock = notifyCheck.checked;

  // Collect per-site overrides from checkboxes
  const siteOverrides = {};
  siteList.querySelectorAll('input[data-site]').forEach((cb) => {
    siteOverrides[cb.dataset.site] = cb.checked;
  });

  chrome.storage.local.set({
    approvalPrefixes,
    skipPrefixes,
    approvalExact,
    clickDelay,
    notifyOnBlock,
    siteOverrides,
  }, () => {
    showStatus("Settings saved!", "success");
  });
});

// ── Export settings ───────────────────────────────────────────────
exportBtn.addEventListener("click", () => {
  chrome.storage.local.get([
    "approvalPrefixes", "skipPrefixes", "approvalExact",
    "clickDelay", "notifyOnBlock", "siteOverrides", "enabled",
  ], (data) => {
    const exportData = {
      version: 2,
      exported: new Date().toISOString(),
      enabled: data.enabled !== false,
      approvalPrefixes: data.approvalPrefixes || DEFAULTS.approvalPrefixes,
      skipPrefixes: data.skipPrefixes || DEFAULTS.skipPrefixes,
      approvalExact: data.approvalExact || DEFAULTS.approvalExact,
      clickDelay: data.clickDelay || 0,
      notifyOnBlock: data.notifyOnBlock || false,
      siteOverrides: data.siteOverrides || {},
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "freya-auto-approve-settings.json";
    a.click();
    URL.revokeObjectURL(url);
    showStatus("Settings exported!", "success");
  });
});

// ── Import settings ───────────────────────────────────────────────
importBtn.addEventListener("click", () => {
  importFile.click();
});

importFile.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      chrome.storage.local.set({
        enabled: data.enabled !== false,
        approvalPrefixes: data.approvalPrefixes || DEFAULTS.approvalPrefixes,
        skipPrefixes: data.skipPrefixes || DEFAULTS.skipPrefixes,
        approvalExact: data.approvalExact || DEFAULTS.approvalExact,
        clickDelay: data.clickDelay || 0,
        notifyOnBlock: data.notifyOnBlock || false,
        siteOverrides: data.siteOverrides || {},
      }, () => {
        showStatus("Settings imported!", "success");
        // Reload the page to reflect imported settings
        setTimeout(() => location.reload(), 500);
      });
    } catch (err) {
      showStatus("Invalid JSON file: " + err.message, "error");
    }
  };
  reader.readAsText(file);
  importFile.value = ""; // reset so same file can be re-imported
});

// ── Reset to defaults ─────────────────────────────────────────────
resetBtn.addEventListener("click", () => {
  chrome.storage.local.set({
    approvalPrefixes: DEFAULTS.approvalPrefixes,
    skipPrefixes: DEFAULTS.skipPrefixes,
    approvalExact: DEFAULTS.approvalExact,
    clickDelay: DEFAULTS.clickDelay,
    notifyOnBlock: DEFAULTS.notifyOnBlock,
  }, () => {
    // Update the form fields
    approvalWordsEl.value = DEFAULTS.approvalPrefixes.join(", ");
    skipWordsEl.value = DEFAULTS.skipPrefixes.join(", ");
    exactWordsEl.value = DEFAULTS.approvalExact.join(", ");
    delaySlider.value = DEFAULTS.clickDelay;
    delayValue.textContent = DEFAULTS.clickDelay + "ms";
    notifyCheck.checked = DEFAULTS.notifyOnBlock;
    showStatus("Reset to defaults!", "success");
  });
});

// ── Helpers ───────────────────────────────────────────────────────
function parseWords(str) {
  return str.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function showStatus(msg, type) {
  statusMsg.textContent = msg;
  statusMsg.className = "status-msg " + type;
  setTimeout(() => { statusMsg.className = "status-msg"; }, 3000);
}