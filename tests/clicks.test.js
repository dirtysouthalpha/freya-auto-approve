/**
 * Loads the real content.js and background.js into made-up pages and checks
 * what gets clicked.   cd tests && npm install && npm test
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { JSDOM } = require("jsdom");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = { ...console, log() {} };
const openPages = [];
test.afterEach(() => { while (openPages.length) openPages.pop().close(); });

function makeStorage(initial) {
  const data = structuredClone(initial);
  const listeners = [];
  return {
    data,
    onChanged: { addListener: (f) => listeners.push(f) },
    local: {
      get(keys, cb) {
        const out = Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
        if (!cb) return Promise.resolve(out);
        setTimeout(() => cb(out), 30); // slow on purpose, like a cold start
      },
      async set(values) {
        const changes = {};
        for (const k in values) { changes[k] = { newValue: values[k] }; data[k] = values[k]; }
        listeners.forEach((f) => f(changes, "local"));
      },
    },
  };
}

/** Open a page, optionally run content.js inside `frame`, and count clicks per button id. */
async function open(url, html, settings = {}, { setup, frame, source } = {}) {
  const dom = new JSDOM(html, { url, runScripts: "outside-only", pretendToBeVisual: true });
  openPages.push(dom.window);
  const storage = makeStorage(settings);
  const clicks = {};
  const prepare = (w) => {
    w.Element.prototype.getBoundingClientRect = function () {
      return this.hasAttribute("data-hidden") ? { width: 1, height: 1 } : { width: 120, height: 40 };
    };
    w.PointerEvent = w.MouseEvent;
    w.console = quiet;
    w.document.addEventListener("click", (e) => {
      const id = e.composedPath()[0].id;
      clicks[id] = (clicks[id] || 0) + 1;
    }, true);
  };
  prepare(dom.window);
  setup?.(dom.window.document);
  const w = frame ? dom.window.document.querySelector(frame).contentWindow : dom.window;
  if (frame) prepare(w);
  const copy = await addCopy(w, storage, source);
  return { clicks, storage, copy, w, doc: w.document, toast: () => w.document.getElementById("freya-note")?.textContent || "" };
}

/** Run a content script with its own private chrome object, the way each extension copy has one. */
async function addCopy(w, storage, source = read("content.js")) {
  const reads = [];
  let gone = false;
  const local = Object.fromEntries(["get", "set"].map((k) => [k, (...a) => {
    if (gone) throw new Error("Extension context invalidated.");
    if (k === "get") reads.push(1);
    return storage.local[k](...a);
  }]));
  const chrome = {
    storage: { local, onChanged: { addListener: (f) => storage.onChanged.addListener((...a) => gone || f(...a)) } },
    runtime: { get id() { return gone ? undefined : "freya"; }, sendMessage() {}, onMessage: { addListener() {} } },
  };
  w.nextChrome = chrome;
  w.eval(`(function (chrome) {${source}\n})(window.nextChrome)`);
  await sleep(550);
  return { started: reads.length > 0, orphan: () => { gone = true; } }; // what an update or removal does to it
}

/** An already released content.js, or null outside a full clone. */
function released(commit) {
  try {
    return execFileSync("git", ["show", `${commit}:content.js`], { cwd: __dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (e) { return null; }
}

const MUSE = "https://muse.ai/chat/abc123";
const allow = '<button id="b">Allow for this task</button><button id="no">Deny</button>';

test("Muse: clicks Allow once, leaves Deny, counts and logs it", async () => {
  const p = await open(MUSE, `<p>Freya wants to run a command in order to test it: git checkout main</p>${allow}`);
  assert.deepEqual(p.clicks, { b: 1 });
  assert.equal(p.storage.data.clickCount, 1);
  assert.equal(p.storage.data.activityLog.length, 1);
  assert.match(p.toast(), /Auto-approved/);
});

test("Muse: three approvals at once are all counted", async () => {
  const p = await open(MUSE, "<button id=a>Allow</button><button id=b>Yes</button><button id=c>OK</button>", { clickCount: 4 });
  assert.equal(p.storage.data.clickCount, 7);
});

test("Muse: a button added later, and one in a shadow root, get clicked", async () => {
  const p = await open(MUSE, "<div id=host></div>");
  p.doc.body.insertAdjacentHTML("beforeend", '<button id="late">Approve</button>');
  p.doc.getElementById("host").attachShadow({ mode: "open" }).innerHTML = '<button id="deep">Yes</button>';
  await sleep(500);
  assert.deepEqual(p.clicks, { late: 1, deep: 1 });
});

test("Muse subdomains count as Muse; lookalikes do not", async () => {
  assert.deepEqual((await open("https://app.muse.ai/", allow)).clicks, { b: 1 });
  assert.deepEqual((await open("https://notmuse.ai/", allow)).clicks, {});
  assert.deepEqual((await open("https://muse.ai.example.com/", allow)).clicks, {});
});

test("YOLO off: nothing is clicked as the page loads, and the switch stays off", async () => {
  const p = await open(MUSE, allow, { enabled: false });
  assert.deepEqual(p.clicks, {});
  assert.equal(p.storage.data.enabled, false);
});

test("YOLO off beats a site that is switched on", async () => {
  const p = await open("https://example.com/", allow, { enabled: false, siteOverrides: { "example.com": true } });
  assert.deepEqual(p.clicks, {});
});

test("YOLO off, then on, then off again", async () => {
  const p = await open(MUSE, allow, { enabled: false });
  await p.storage.local.set({ enabled: true });
  await sleep(100);
  assert.deepEqual(p.clicks, { b: 1 });
  await p.storage.local.set({ enabled: false });
  p.doc.body.insertAdjacentHTML("beforeend", '<button id="c">Allow</button>');
  await sleep(600);
  assert.deepEqual(p.clicks, { b: 1 });
});

test("Muse can be switched off on its own, www and subdomains too", async () => {
  for (const url of [MUSE, "https://www.muse.ai/", "https://app.muse.ai/"]) {
    assert.deepEqual((await open(url, allow, { siteOverrides: { "muse.ai": false } })).clicks, {}, url);
  }
});

test("Other sites: off by default, on only when added", async () => {
  assert.deepEqual((await open("https://example.com/", allow)).clicks, {});
  assert.deepEqual((await open("https://example.com/", allow, { siteOverrides: { "example.com": false } })).clicks, {});
  assert.deepEqual((await open("https://www.example.com/", allow, { siteOverrides: { "example.com": true } })).clicks, { b: 1 });
});

test("Click delay: waits, and switching YOLO off during the wait cancels it", async () => {
  const p = await open(MUSE, allow, { clickDelay: 900 });
  assert.deepEqual(p.clicks, {});
  await sleep(700);
  assert.deepEqual(p.clicks, { b: 1 });
  const q = await open(MUSE, allow, { clickDelay: 900 });
  await q.storage.local.set({ enabled: false });
  await sleep(700);
  assert.deepEqual(q.clicks, {});
  assert.equal(q.storage.data.clickCount, undefined);
});

// ── Payments, on Muse and on a site that was switched on ────────────
const shop = { siteOverrides: { "shop.example": true } };
const PAYMENT_PAGES = {
  "button that says so": "<button id=b>Confirm payment</button><button id=c>Continue to checkout</button><button id=d>Accept and pay</button>",
  "amount on the button": "<button id=b>Confirm $49.00</button>",
  "label only in aria-label": '<button id=b aria-label="Confirm purchase">Confirm</button>',
  "card field by autocomplete": '<input autocomplete="cc-number"><button id=b>Continue</button>',
  "card field by name": '<input name="cardNumber"><input name="cvv"><button id=b>Confirm</button>',
  "amount in the same dialog": '<div role="dialog"><h2>Freya wants to continue</h2><p>Total 25.00 USD</p><button id=b>Allow</button></div>',
  "agent asking to buy": "<div><p>Freya wants to buy running shoes</p><button id=b>Allow</button></div>",
  "saved card": "<form><p>Card ending in 0000</p><button id=b type=button>Confirm</button></form>",
  "payment company frame": '<iframe title="Secure card number input" src="about:blank"></iframe><button id=b>Continue</button>',
};
for (const [name, html] of Object.entries(PAYMENT_PAGES)) {
  test(`Payment, ${name}: left alone`, async () => {
    for (const [url, set] of [[MUSE, {}], ["https://shop.example/step", shop]]) {
      const p = await open(url, html, set);
      assert.deepEqual(p.clicks, {}, url);
      assert.match(p.toast(), /yours to press/);
    }
  });
}

test("Payment, address says checkout: left alone", async () => {
  for (const u of ["/checkout", "/account/billing/", "/#/payment", "/en/cart"]) {
    assert.deepEqual((await open("https://shop.example" + u, "<button id=b>Continue</button>", shop)).clicks, {}, u);
  }
});

test("Payment, card field inside a shadow root: left alone", async () => {
  const p = await open(MUSE, "<div id=h></div><button id=b>Continue</button>", {}, {
    setup: (d) => { d.getElementById("h").attachShadow({ mode: "open" }).innerHTML = '<input autocomplete="cc-number">'; },
  });
  assert.deepEqual(p.clicks, {});
});

test("Payment, card field in a frame, button outside it: left alone", async () => {
  const p = await open(MUSE, "<iframe></iframe><button id=b>Continue</button>", {}, {
    setup: (d) => { d.querySelector("iframe").contentDocument.body.innerHTML = '<input autocomplete="cc-number">'; },
  });
  assert.deepEqual(p.clicks, {});
});

test("Payment, button in a frame, card field outside it: left alone", async () => {
  const fill = (d) => { d.querySelector("iframe").contentDocument.body.innerHTML = "<button id=b>Continue</button>"; };
  const pay = await open(MUSE, '<input autocomplete="cc-number"><iframe id=f></iframe>', {}, { setup: fill, frame: "#f" });
  assert.deepEqual(pay.clicks, {});
  const plain = await open(MUSE, "<iframe id=f></iframe>", {}, { setup: fill, frame: "#f" });
  assert.deepEqual(plain.clicks, { b: 1 }, "a plain frame inside Muse still works");
});

test("Payment words can't be switched on through the word lists", async () => {
  const p = await open(MUSE, "<button id=b>Pay now</button>", { approvalExact: ["pay now"], approvalPrefixes: ["pay"], skipPrefixes: [] });
  assert.deepEqual(p.clicks, {});
});

test("A payment that shows up during the click delay stops the click", async () => {
  const p = await open(MUSE, "<button id=b>Continue</button>", { clickDelay: 900 });
  p.doc.body.insertAdjacentHTML("afterbegin", '<input autocomplete="cc-number">');
  await sleep(700);
  assert.deepEqual(p.clicks, {});
});

test("Hidden payment-company frames don't block normal approvals", async () => {
  const p = await open(MUSE, `<iframe data-hidden title="card" src="about:blank"></iframe>${allow}`);
  assert.deepEqual(p.clicks, { b: 1 });
});

// ── More than one copy in a page ────────────────────────────────────
const addButton = (p, id, text = "Allow") => p.doc.body.insertAdjacentHTML("beforeend", `<button id="${id}">${text}</button>`);

test("Copies: a second copy leaves while the first one works", async () => {
  const p = await open(MUSE, allow);
  const second = await addCopy(p.w, p.storage);
  assert.equal(second.started, false);
  addButton(p, "c");
  await sleep(500);
  assert.deepEqual(p.clicks, { b: 1, c: 1 });
  assert.equal(p.storage.data.clickCount, 2);
});

test("Copies: after an update the old copy stops and the new one takes over", async () => {
  const p = await open(MUSE, allow);
  p.copy.orphan();
  const second = await addCopy(p.w, p.storage);
  assert.equal(second.started, true);
  addButton(p, "c");
  await sleep(500);
  assert.deepEqual(p.clicks, { b: 1, c: 1 }, "the button from before the update is not clicked again");
  await p.storage.local.set({ enabled: false });
  addButton(p, "d");
  await sleep(500);
  assert.deepEqual(p.clicks, { b: 1, c: 1 }, "the switch stops everything");
});

test("Copies: a removed extension stops clicking, a counting click included", async () => {
  const p = await open(MUSE, allow, { clickDelay: 900 });
  p.copy.orphan();
  addButton(p, "c");
  await sleep(1300);
  assert.deepEqual(p.clicks, {});
});

test("Copies: a click counting down in an old copy is made once by the new one", async () => {
  const p = await open(MUSE, allow, { clickDelay: 900 });
  p.copy.orphan();
  await addCopy(p.w, p.storage);
  await sleep(1300);
  assert.deepEqual(p.clicks, { b: 1 });
});

for (const [name, commit] of [["2.0", "458885a"], ["2.1.0", "1cb6a9b"]]) {
  test(`Copies: a left-behind ${name} can't click, block or double up`, async (t) => {
    const old = released(commit);
    if (!old) return t.skip("needs the full git history");
    const p = await open(MUSE, allow, { enabled: true }, { source: old });
    assert.deepEqual(p.clicks, { b: 1 });
    p.copy.orphan();
    const second = await addCopy(p.w, p.storage);
    assert.equal(second.started, true);
    for (const id of ["c", "d", "e"]) { addButton(p, id); await sleep(450); }
    assert.deepEqual(p.clicks, { b: 1, c: 1, d: 1, e: 1 });
    await p.storage.local.set({ enabled: false });
    for (const id of ["f", "g"]) { addButton(p, id); await sleep(450); }
    assert.deepEqual(p.clicks, { b: 1, c: 1, d: 1, e: 1 }, "the switch stops the old copy too");
  });
}

test("Copies: the stop sign for 2.1.0 doesn't hide a real card field", async () => {
  const p = await open(MUSE, "<p></p>");
  p.doc.body.insertAdjacentHTML("beforeend", '<select data-testid="freya-stops-old-copies card-number"><option>1</option></select>');
  addButton(p, "c", "Continue");
  await sleep(500);
  assert.deepEqual(p.clicks, {});
});

// ── Background worker ───────────────────────────────────────────────
function background(settings, granted = [], tabs = []) {
  const storage = makeStorage(settings);
  const registered = [];
  const events = {};
  const ev = (n) => ({ addListener: (f) => (events[n] = f) });
  const calls = { queries: [], ran: [], badge: [] };
  const chrome = {
    storage: { local: storage.local, onChanged: storage.onChanged },
    runtime: { getManifest: () => JSON.parse(read("manifest.json")), onInstalled: ev("installed"), onStartup: ev("startup"), onMessage: ev("message") },
    commands: { onCommand: ev("command") },
    action: { setBadgeText: (b) => calls.badge.push(b.text), setBadgeBackgroundColor() {} },
    permissions: { contains: async ({ origins }) => origins.every((o) => granted.includes(o)), onAdded: ev("added"), onRemoved: ev("removed") },
    tabs: { query: async (q) => { calls.queries.push(q); return tabs; } },
    scripting: {
      executeScript: async (o) => { calls.ran.push(o); if (o.target.tabId === 3) throw new Error("tab closed"); },
      getRegisteredContentScripts: async () => [...registered],
      registerContentScripts: async (s) => { registered.push(...s); },
      unregisterContentScripts: async ({ ids }) => { for (const i of ids) registered.splice(registered.findIndex((r) => r.id === i), 1); },
    },
  };
  vm.runInNewContext(read("background.js"), { chrome, console, setTimeout, setInterval });
  return { events, registered, calls, storage };
}

test("Background: installing starts Freya in open Muse and added tabs, once", async () => {
  const ok = ["https://good.example/*", "https://www.good.example/*"];
  const b = background({ siteOverrides: { "good.example": true, "off.example": false } }, ok,
    [{ id: 1 }, { id: 2, discarded: true }, { id: 3 }]);
  await b.events.installed();
  await sleep(60);
  const all = b.calls.queries.at(-1).url;
  assert.deepEqual([...all], ["https://muse.ai/*", "https://*.muse.ai/*", ...ok]);
  assert.ok(b.calls.queries.every((q) => q.url.every((u) => all.includes(u))), "asks for no other site");
  assert.ok(b.calls.ran.every((o) => o.files[0] === "content.js" && o.target.allFrames));
  assert.ok(!b.calls.ran.some((o) => o.target.tabId === 2), "sleeping tabs are left asleep");
  const { ran, queries } = b.calls;
  const before = [ran.length, queries.length];
  await sleep(2600);
  assert.deepEqual([ran.length, queries.length], before, "no repeating scan");
});

test("Background: a browser start or a settings change leaves open tabs alone", async () => {
  const b = background({});
  b.events.startup();
  await b.storage.local.set({ enabled: false, siteOverrides: { "new.example": true } }); // not allowed by Chrome
  await sleep(60);
  assert.equal(b.calls.queries.length, 0);
});

test("Background: adding a site starts Freya in its open tabs only", async () => {
  const ok = ["https://good.example/*", "https://www.good.example/*"];
  const b = background({}, ok, [{ id: 1 }]);
  await b.storage.local.set({ siteOverrides: { "good.example": true } });
  await sleep(60);
  assert.deepEqual(b.calls.queries.map((q) => [...q.url]), [ok]);
});

test("Background: runs only on added sites that Chrome was allowed to reach", async () => {
  const ok = ["https://good.example/*", "https://www.good.example/*"];
  const b = background({ siteOverrides: { "good.example": true, "off.example": false, "notallowed.example": true, "muse.ai": true, "bad/*": true } }, ok);
  b.events.startup();
  await sleep(60);
  assert.deepEqual(b.registered.map((r) => r.id), ["site:good.example"]);
  await b.storage.local.set({ siteOverrides: { "good.example": false } });
  await sleep(60);
  assert.deepEqual(b.registered, []);
});

test("Manifest: Chrome only grants Muse up front", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.deepEqual(m.host_permissions, ["https://muse.ai/*", "https://*.muse.ai/*"]);
  assert.deepEqual(m.permissions, ["storage", "scripting"]);
  assert.deepEqual(m.content_scripts[0].matches, m.host_permissions);
});
