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
const newSiteEl = document.getElementById("new-site");
const addSiteBtn = document.getElementById("add-site-btn");
const siteMsg = document.getElementById("site-msg");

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

// ── Per-site list ─────────────────────────────────────────────────
// muse.ai is always listed. Any other site needs Chrome's permission, so a
// site that was imported but never allowed shows as off.
const MUSE = "muse.ai";
const originsFor = (site) => ({ origins: [`https://${site}/*`, `https://www.${site}/*`] });

async function renderSiteList(overrides) {
  const others = Object.keys(overrides).filter((s) => s !== MUSE && cleanHost(s) === s).sort();
  const rows = [{ site: MUSE, on: overrides[MUSE] !== false }];
  for (const site of others) {
    rows.push({ site, on: overrides[site] === true && await chrome.permissions.contains(originsFor(site)) });
  }
  siteList.innerHTML = rows.map(({ site, on }) => `<li class="site-item">
      <span class="site-name">${escapeHtml(site)}</span>
      ${site === MUSE ? "" : `<button class="site-remove" data-remove="${escapeHtml(site)}">Remove</button>`}
      <label class="site-toggle">
        <input type="checkbox" data-site="${escapeHtml(site)}" aria-label="Auto-click on ${escapeHtml(site)}" ${on ? "checked" : ""}>
        <span class="site-slider"></span>
      </label>
    </li>`).join("");
}

function collectSites() {
  const sites = {};
  siteList.querySelectorAll("input[data-site]").forEach((cb) => { sites[cb.dataset.site] = cb.checked; });
  return sites;
}

// "https://www.Example.com/page" and "example.com" both become "example.com"
function cleanHost(value) {
  const host = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#:].*$/, "").replace(/^www\./, "");
  return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(host) ? host : "";
}

async function saveSites(sites) {
  await chrome.storage.local.set({ siteOverrides: sites });
  await renderSiteList(sites);
}

addSiteBtn.addEventListener("click", async () => {
  const site = cleanHost(newSiteEl.value);
  if (!site) return showStatus("Enter a site like example.com", "error", siteMsg);
  if (/(^|\.)muse\.ai$/.test(site)) return showStatus("muse.ai is already on the list", "error", siteMsg);
  const granted = await chrome.permissions.request(originsFor(site));
  if (!granted) return showStatus(`Chrome wasn't given access to ${site}, so it wasn't added`, "error", siteMsg);
  await saveSites({ ...collectSites(), [site]: true });
  newSiteEl.value = "";
  showStatus(`Added ${site}. Reload any tab that has it open.`, "success", siteMsg);
});

siteList.addEventListener("change", async (e) => {
  const cb = e.target;
  if (cb.checked && cb.dataset.site !== MUSE) {
    cb.checked = await chrome.permissions.request(originsFor(cb.dataset.site));
  }
  await chrome.storage.local.set({ siteOverrides: collectSites() });
});

siteList.addEventListener("click", async (e) => {
  const site = e.target.dataset.remove;
  if (!site) return;
  const sites = collectSites();
  delete sites[site];
  await saveSites(sites);
  await chrome.permissions.remove(originsFor(site)).catch(() => {});
});

// ── Save settings ─────────────────────────────────────────────────
saveBtn.addEventListener("click", () => {
  const approvalPrefixes = parseWords(approvalWordsEl.value);
  const skipPrefixes = parseWords(skipWordsEl.value);
  const approvalExact = parseWords(exactWordsEl.value);
  const clickDelay = parseInt(delaySlider.value) || 0;
  const notifyOnBlock = notifyCheck.checked;

  const siteOverrides = collectSites();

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

function showStatus(msg, type, el = statusMsg) {
  el.textContent = msg;
  el.className = "status-msg " + type;
  setTimeout(() => { el.className = "status-msg"; }, 3000);
}
