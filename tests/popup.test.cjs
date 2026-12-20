const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8");
const settle = () => new Promise(setImmediate);

async function popup(initialState, url = "https://www.payback.de/coupons", stored = {}) {
  const elements = new Map();
  const polls = new Map();
  let timerId = 0;
  const fixture = {
    state: initialState, loading: false, polls, messages: [], stored,
    element(id) {
      if (!elements.has(id)) elements.set(id, {
        setAttribute(name, val) { this[name] = String(val); }, focus() { fixture.focus = id; }, replaceChildren(...rows) { this.rows = rows; },
        style: {}, classList: { toggle() {} }, addEventListener(type, cb) { this[type] = cb; }, textContent: ""
      });
      return elements.get(id);
    },
    async poll() {
      for (const callback of [...polls.values()]) await callback();
    }
  };
  vm.runInNewContext(source, {
    document: { createElement: () => ({}), getElementById: (id) => fixture.element(id) },
    window: { matchMedia: () => ({ matches: false }), addEventListener(type, cb) { fixture[type] = cb; } },
    setInterval(callback) { const id = ++timerId; polls.set(id, callback); return id; },
    clearInterval: (id) => polls.delete(id),
    browser: {
      runtime: { onMessage: { addListener(cb) { fixture.progress = cb; } } },
      storage: { local: { get: async () => stored, remove: async key => delete stored[key], set: async patch => Object.assign(stored, patch) },
        onChanged: { addListener(cb) { fixture.change = cb; } } },
      tabs: {
        query: async () => [{ id: 42, url }],
        sendMessage: async (id, message) => {
          fixture.messages.push(message);
          if (fixture.loading) throw new Error("Content script unloaded");
          return fixture.state;
        }
      },
      scripting: { executeScript: async () => { throw new Error("Page is reloading"); } }
    }, console
  });
  await settle();
  return fixture;
}

test("popup remains connected through a pending reload and becomes usable on the fresh page", async () => {
  const fixture = await popup({ phase: "idle", message: "Bereit." });
  fixture.state = { phase: "success", reloadPending: true, message: "Die Seite wird neu geladen." };
  await fixture.poll();
  assert.equal(fixture.element("startButton").disabled, true);
  assert.equal(fixture.element("startButton").textContent, "Seite wird neu geladen …");
  assert.equal(fixture.polls.size, 1);
  fixture.loading = true;
  await fixture.poll();
  assert.equal(fixture.element("statusTitle").textContent, "Fertig");
  assert.equal(fixture.polls.size, 1);
  fixture.loading = false;
  fixture.state = { phase: "idle", reloadPending: false, message: "Bereit." };
  await fixture.poll();
  assert.equal(fixture.element("statusTitle").textContent, "Bereit");
  assert.equal(fixture.element("startButton").disabled, false);
  assert.equal(fixture.element("startButton").textContent, "Coupons aktivieren");
});

test("opening the popup during a scheduled reload starts polling; failed reloads restore the button", async () => {
  const fixture = await popup({ phase: "success", reloadPending: true });
  assert.equal(fixture.polls.size, 1);
  assert.equal(fixture.element("startButton").disabled, true);
  fixture.state = { phase: "success", reloadPending: false, message: "Bitte mit Strg + F5 neu laden." };
  await fixture.poll();
  assert.equal(fixture.polls.size, 0);
  assert.equal(fixture.element("startButton").disabled, false);
  assert.equal(fixture.element("startButton").textContent, "Erneut prüfen");
});

test("only the coupon page enables activation", async () => {
  const account = await popup({ phase: "idle" }, "https://www.payback.de/konto");
  assert.equal(account.element("startButton").disabled, true);
  assert.equal(account.polls.size, 0);
  const coupons = await popup({ phase: "idle" }, "https://payback.de/coupons?filter=all");
  assert.equal(coupons.element("startButton").disabled, false);
});

test("manual offers remain visible after automatic work completes", async () => {
  const fixture = await popup({ phase: "already_done", codeEntryRequired: 1 });
  assert.equal(fixture.element("statusTitle").textContent, "Code-Eingabe offen");
});

test("one status read, tab-specific progress and saved preferences", async () => {
  const fixture = await popup({ phase: "idle" }, undefined, { settings: { participation: false } });
  assert.equal(fixture.messages.length, 1);
  assert.equal(fixture.element("participation").checked, false);
  fixture.element("autoReload").checked = false;
  await fixture.element("autoReload").change();
  assert.equal(fixture.stored.settings.autoReload, false);
  await fixture.element("startButton").click();
  assert.equal(fixture.messages.at(-1).settings.participation, false);
  const event = { type: "PAYBACK_PROGRESS", state: { phase: "running", activated: 4 } };
  fixture.progress(event, { tab: { id: 12 } });
  assert.equal(fixture.element("activated").textContent, "0");
  fixture.progress(event, { tab: { id: 42 } });
  assert.equal(fixture.element("activated").textContent, "4");
  await fixture.poll();
  assert.equal(fixture.messages.length, 2);
});

test("last result remains separate from fresh counters", async () => {
  const lastRun = { phase: "success", time: 10000, activated: 9, failed: 0, remaining: 0 };
  const fixture = await popup({ phase: "idle" }, undefined, { lastRun });
  assert.match(fixture.element("lastResult").textContent, /9 neu aktiviert/);
  assert.equal(fixture.element("activated").textContent, "0");
});

test("overview and run show the corresponding denominator and single action", async () => {
  const p = await popup({ phase: "idle", pageActivatedTotal: 411, pageInactiveTotal: 16 });
  assert.equal(p.element("track")["aria-valuenow"], "96");
  assert.equal(p.element("startButton").textContent, "16 Coupons aktivieren");
  p.progress({ type: "PAYBACK_PROGRESS", state: {
    phase: "running", pageActivatedTotal: 415, activated: 4, activationTarget: 16, remaining: 12
  } }, { tab: { id: 42 } });
  assert.equal(p.element("track")["aria-valuenow"], "25");
  assert.equal(p.element("startButton").hidden, true);
  assert.equal(p.element("cancelButton").hidden, false);
  assert.equal(p.element("activated").textContent, "415");
  await p.element("cancelButton").click();
  assert.equal(p.messages.at(-1).type, "PAYBACK_CANCEL");
});

test("settings return focus and clearing history leaves preferences alone", async () => {
  const p = await popup({ phase: "idle" }, undefined, {
    settings: { openCodes: false }, lastRun: { time: 100, phase: "success", activated: 3 }
  });
  p.element("preferences").click();
  assert.equal(p.element("home").hidden, true);
  assert.equal(p.focus, "goBack");
  p.keydown({ key: "Escape", preventDefault() {} });
  assert.equal(p.element("options").hidden, true);
  assert.equal(p.focus, "preferences");
  await p.element("clearLast").click();
  assert.equal(p.element("lastRun").hidden, true);
  assert.deepEqual(p.stored, { settings: { openCodes: false } });
});

test("retry view distinguishes click errors and missing confirmations", async () => {
  const p = await popup({ phase: "error", failed: 2, retryCount: 2, clickErrors: 1,
    remaining: 2, failedLabels: ["A", "B"] });
  assert.match(p.element("failureSummary").textContent, /1 Klick fehlgeschlagen.*1 Coupon fehlt/);
  assert.equal(p.element("retryButton").textContent, "2 Coupons erneut aktivieren");
  assert.equal(p.element("failedList").rows.length, 2);
  assert.equal(p.element("retryButton").hidden, false);
  await p.element("retryButton").click();
  assert.equal(p.messages.at(-1).type, "PAYBACK_RETRY");
});

test("login and empty results have distinct guidance without misleading counts", async () => {
  const login = await popup({ phase: "idle", needsLogin: true, pageTotal: 0 });
  assert.equal(login.element("statusTitle").textContent, "Anmeldung erforderlich");
  assert.equal(login.element("numbers").hidden, true);
  const empty = await popup({ phase: "error", empty: true });
  assert.equal(empty.element("statusTitle").textContent, "Keine Coupons erkannt");
  assert.equal(empty.element("numbers").hidden, true);
});
