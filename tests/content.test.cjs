const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = require("../manifest.json").content_scripts[0].js
  .map(file => fs.readFileSync(path.join(__dirname, "..", file), "utf8")).join("\n");

// Minimal page fixture exercising the unmodified content script through its
// public extension messages, including activation, scrolling and stale tabs.
function page({ inactive, active = 0, counter = "explicit", pathname = "/coupons", privateMode = false, lazy, reloadError } = {}) {
  let listener;
  let now = 0;
  const scrolls = [];
  const clicks = [];
  const reloads = [];
  const reloadTimers = new Map();
  const observers = new Map();
  let timerId = 0;

  class Element {
    constructor(tagName = "div") {
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.attributes = {};
      this.style = {};
      this.id = "";
      this.className = "";
      this.text = "";
      this.scrollHeight = 2000;
    }
    attachShadow() { return this.shadow = new Element("shadow"); }
    addEventListener(name, callback) { this[name + "Handler"] = callback; }
    get textContent() { return [this.text, ...this.children.map((child) => child.textContent)].join(" "); }
    set textContent(value) { this.text = String(value); this.children = []; }
    get innerText() { return this.textContent; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    hasAttribute(name) { return name in this.attributes; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    append(...children) { children.forEach((child) => this.appendChild(child)); }
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    replaceChildren(...children) { this.children.forEach((child) => { child.parentElement = null; }); this.children = []; this.append(...children); }
    contains(other) { return this === other || this.children.some((child) => child.contains(other)); }
    remove() { this.parentElement.children = this.parentElement.children.filter((child) => child !== this); this.parentElement = null; }
    getBoundingClientRect() { return { width: 200, height: 40 }; }
    scrollIntoView() {}
    click() { clicks.push(this); this.onClick?.(); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector) {
      const selectors = selector.split(",").map((part) => part.trim());
      const matches = (el, part) => {
        if (part === "*") return true;
        if (/^\[[\w-]+\]$/.test(part)) return el.hasAttribute(part.slice(1, -1));
        if (part === '[role="button"]') return el.getAttribute("role") === "button";
        if (part.startsWith('input[type="')) return el.tagName === "INPUT" && el.getAttribute("type") === part.split('"')[1];
        if (part.startsWith('a[href*="')) return el.tagName === "A" && (el.href || "").includes(part.split('"')[1]);
        return el.tagName.toLowerCase() === part;
      };
      const found = [];
      const visit = (node) => node.children.forEach((child) => {
        if (selectors.some((part) => matches(child, part))) found.push(child);
        visit(child);
      });
      visit(this);
      return found;
    }
  }
  class Input extends Element {}
  class Anchor extends Element {}
  const root = new Element("html");
  const body = root.appendChild(new Element("body"));
  const labels = body.appendChild(new Element("p"));
  if (counter === "explicit") labels.textContent = `Aktiviert (${active}) Nicht aktiviert (${inactive})`;
  if (counter === "total") labels.textContent = `Aktiviert (${active}) Alle Coupons (${active + inactive})`;
  if (counter === "tab") labels.textContent = `Aktiviert (${active}) Coupons (${active + inactive})`;
  const cards = body.appendChild(new Element("section"));
  const document = {
    body, documentElement: root,
    contains: (el) => root.contains(el),
    querySelectorAll: (selector) => { fixture.scans++; return root.querySelectorAll(selector); },
    createElement: (tag) => tag === "a" ? new Anchor(tag) : new Element(tag)
  };
  const window = {
    scrollY: 0, innerHeight: 800,
    scrollTo({ top }) { this.scrollY = top; },
    scrollBy({ top }) {
      scrolls.push(top);
      this.scrollY += top;
      lazy?.(fixture);
      lazy = null;
    }
  };
  function card(text, { succeeds = true, marker = true, tag = "button", aria, nested = false } = {}) {
    const container = cards.appendChild(new Element("article"));
    if (marker) container.className = "coupon-card";
    container.text = "PAYBACK Gewinnspiel oder Einkauf mit Punkten";
    const button = tag === "a" ? new Anchor(tag) : new Element(tag);
    button.textContent = text;
    if (aria) button.setAttribute("aria-label", aria);
    if (nested) {
      const wrapper = container.appendChild(new Element("div"));
      wrapper.setAttribute("role", "button");
      wrapper.appendChild(button);
    } else container.appendChild(button);
    // Opening code entry leaves the offer's CTA unchanged; normal coupons
    // switch to the activated badge after a successful click.
    if (succeeds && !(text || aria || "").includes("Code")) button.onClick = () => { button.textContent = "Aktiviert"; };
    return button;
  }
  const storage = {};
  const fixture = {
    storage, scans: 0, progress: [], elapsed: () => now, observers,
    overlay: () => root.children.find(node => node.id === "payback-coupon-activator-overlay")?.shadow,
    card, clicks, scrolls, reloads, reloadTimers,
    advance(ms) { now += ms; },
    create: (tag) => new Element(tag),
    send: (type, settings) => listener({ type, settings }),
    async flushReload() {
      const callbacks = [...reloadTimers.values()];
      reloadTimers.clear();
      for (const callback of callbacks) await callback();
    }
  };
  vm.runInNewContext(source, {
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(card, options) { observers.set(this, { card, options }); }
      disconnect() { observers.delete(this); }
    },
    window, document, location: { pathname },
    Element, HTMLElement: Element, HTMLInputElement: Input, HTMLAnchorElement: Anchor,
    getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    Date: class extends Date { static now() { return now; } },
    setTimeout(callback, ms) {
      if (observers.size === 5 && fixture.onWait) {
        const change = fixture.onWait;
        fixture.onWait = null;
        queueMicrotask(change);
        return ++timerId;
      }
      if (ms === 6500) return; // Overlay cleanup has no bearing on the run.
      if (ms === 1500) {
        const id = ++timerId;
        reloadTimers.set(id, callback);
        return id;
      }
      now += ms;
      queueMicrotask(callback);
    },
    clearTimeout: (id) => reloadTimers.delete(id),
    browser: { extension: { inIncognitoContext: privateMode }, storage: { local: { set: async patch => Object.assign(storage, patch) } }, runtime: {
      getURL: path => `moz-extension://fixture/${path}`,
      sendMessage: (message) => {
        if (message.type === "PAYBACK_PROGRESS") fixture.progress.push(message.state);
        if (message.type !== "PAYBACK_FORCE_RELOAD") return Promise.resolve();
        reloads.push(message);
        return reloadError ? Promise.reject(new Error(reloadError)) : Promise.resolve({ reloaded: true });
      },
      onMessage: { addListener(fn) { listener = fn; } }
    } },
    console: { ...console, warn() {} }
  });
  return fixture;
}

test("confirmed counts reach the overlay and popup before the next click even with a pending card", async () => {
  const p = page({ inactive: 3, active: 8 });
  p.card("Aktivieren", { succeeds: false });
  p.card("Aktivieren");
  const last = p.card("Aktivieren");
  let snapshot, label;
  last.onClick = () => {
    snapshot = p.progress.at(-1);
    label = p.overlay().querySelector("span").textContent;
    last.textContent = "Aktiviert";
  };
  const result = await p.send("PAYBACK_START");
  assert.equal(snapshot.activated, 1);
  assert.equal(snapshot.pageActivatedTotal, 9);
  assert.equal(snapshot.remaining, 2);
  assert.equal(snapshot.failed, 0);
  assert.match(label, /1 von 3/);
  assert.equal(result.activated, 2);
  assert.equal(result.failed, 1);
});

test("the sixth click does not wait for a single slow coupon", async () => {
  const p = page({ inactive: 6 });
  const slow = p.card("Aktivieren", { succeeds: false });
  for (let i = 0; i < 4; i++) p.card("Aktivieren");
  const last = p.card("Aktivieren");
  last.onClick = () => {
    slow.textContent = last.textContent = "Aktiviert";
  };
  const result = await p.send("PAYBACK_START");
  assert.equal(result.activated, 6);
  assert.ok(p.elapsed() < 2000);
  assert.equal(p.observers.size, 0);
});

test("five pending cards block the sixth until a card mutation frees a slot", async () => {
  const p = page({ inactive: 6 });
  const cards = Array.from({ length: 5 }, () => p.card("Aktivieren", { succeeds: false }));
  const last = p.card("Aktivieren");
  let atSixthClick;
  last.onClick = () => {
    atSixthClick = p.progress.at(-1);
    last.textContent = "Aktiviert";
  };
  p.onWait = () => {
    assert.equal(p.clicks.length, 5);
    assert.equal(p.observers.size, 5);
    const [observer, { card, options }] = p.observers.entries().next().value;
    assert.equal(card, cards[0].parentElement);
    assert.ok(options.subtree && options.childList && options.characterData && options.attributes);
    cards[0].textContent = "Aktiviert";
    observer.callback();
  };
  const result = await p.send("PAYBACK_START");
  assert.equal(atSixthClick.activated, 1);
  assert.equal(atSixthClick.failed, 0);
  assert.equal(result.failed, 4);
  assert.equal(p.observers.size, 0);
});

test("ten immediate confirmations report every count without extra pauses", async () => {
  const p = page({ inactive: 10 });
  for (let i = 0; i < 10; i++) p.card("Aktivieren");
  const result = await p.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.deepEqual([...new Set(p.progress.map(s => s.activated))], Array.from({ length: 11 }, (_, i) => i));
  assert.ok(p.elapsed() <= 1500);
});

test("stale Nicht aktiviert (187): clicks code entry once and finishes all 186 activations", async () => {
  const fixture = page({ inactive: 187, active: 274 });
  const manual = fixture.card("Zur Code-Eingabe");
  for (let i = 0; i < 186; i += 1) fixture.card("Jetzt aktivieren");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.equal(result.activated, 186);
  assert.ok(fixture.scans < 250, "avoid rescanning the entire list after every five clicks");
  assert.equal(result.pageActivatedTotal, 460);
  assert.equal(result.activationTarget, 186);
  assert.equal(result.remaining, 0);
  assert.equal(result.progress, 100);
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.codeEntryClicked, 1);
  assert.match(result.message, /1 Coupon zur Code-Eingabe einmal angeklickt/);
  assert.equal(fixture.clicks.filter((button) => button === manual).length, 1);
  assert.equal(fixture.scrolls.length, 0);
  assert.equal((await fixture.send("PAYBACK_GET_STATUS")).remaining, 0);
  assert.equal((await fixture.send("PAYBACK_START")).phase, "already_done");
  assert.equal(fixture.clicks.length, 187);
  assert.equal(fixture.scrolls.length, 0);
});

for (const active of [0, 274]) {
  test(`only a manual offer remains (${active} already active): stops without searching`, async () => {
    const fixture = page({ inactive: 1, active });
    fixture.card("Zur Code-Eingabe");
    const result = await fixture.send("PAYBACK_START");
    assert.equal(result.phase, "already_done");
    assert.equal(result.remaining, 0);
    assert.equal(result.activated, 0);
    assert.equal(result.pageActivatedTotal, active);
    assert.equal(result.reloadPending, false);
    assert.doesNotMatch(result.message, /Alle .*aktiviert/);
    assert.equal(result.codeEntryClicked, 1);
    assert.equal(fixture.clicks.length, 1);
    assert.equal(fixture.scrolls.length, 0);
  });
}

test("a manual offer loaded during scrolling reduces the target exactly once", async () => {
  const fixture = page({ inactive: 2, lazy: (current) => current.card("Zur Code-Eingabe") });
  fixture.card("Jetzt aktivieren");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.equal(result.activated, 1);
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.activationTarget, 1);
  assert.equal(result.remaining, 0);
  assert.equal(fixture.scrolls.length, 1);
  assert.equal(result.reloadPending, false);
  assert.equal(result.codeEntryClicked, 1);
  assert.equal(fixture.clicks.length, 2);
});

test("failed activation still stays open when the manual offer is excluded", async () => {
  const fixture = page({ inactive: 2 });
  const manual = fixture.card("Zur Code-Eingabe");
  fixture.card("Jetzt aktivieren", { succeeds: false });
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "error");
  assert.equal(result.activated, 0);
  assert.equal(result.failed, 1);
  assert.equal(result.remaining, 1);
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.codeEntryClicked, 1);
  const retry = await fixture.send("PAYBACK_START");
  assert.equal(retry.phase, "error");
  assert.equal(retry.remaining, 1);
  assert.equal(retry.codeEntryClicked, 0);
  assert.equal(fixture.clicks.filter((button) => button === manual).length, 1);
});

test("a recreated manual card with the same coupon ID cannot hide an unconfirmed coupon", async () => {
  let original;
  const fixture = page({ inactive: 2, lazy: (current) => {
    original.parentElement.remove();
    const replacement = current.card("Zur Code-Eingabe");
    replacement.parentElement.setAttribute("data-coupon-id", "joker");
  } });
  original = fixture.card("Zur Code-Eingabe");
  original.parentElement.setAttribute("data-coupon-id", "joker");
  fixture.card("Jetzt aktivieren", { succeeds: false });
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "error");
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.remaining, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.codeEntryClicked, 1);
  assert.equal(fixture.clicks.filter((button) => button.getAttribute("role") !== "button" && button.textContent.includes("Code")).length, 1);
});

test("nested controls count once while separate identical manual cards remain distinct", async () => {
  const fixture = page({ inactive: 3 });
  fixture.card("Zur Code-Eingabe", { tag: "a", nested: true });
  fixture.card("", { aria: " Zur  Code‑Eingabe " });
  fixture.card("Jetzt teilnehmen");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.equal(result.codeEntryRequired, 2);
  assert.equal(result.activated, 1);
  assert.equal(result.activationTarget, 1);
  assert.equal(result.codeEntryClicked, 2);
  assert.equal(fixture.clicks.length, 3);
});

for (const counter of ["explicit", "total", "tab", "none"]) {
  test(`manual offers are excluded from the ${counter} counter without hiding normal coupons`, async () => {
    const fixture = page({ inactive: 2, active: 10, counter });
    fixture.card("Zur Code-Eingabe");
    fixture.card("Jetzt aktivieren");
    const status = await fixture.send("PAYBACK_GET_STATUS");
    assert.equal(status.remaining, 1);
    const result = await fixture.send("PAYBACK_START");
    assert.equal(result.phase, "success");
    assert.equal(result.activated, 1);
    assert.equal(result.remaining, 0);
  });
}

test("code entry outside the coupon context does not reduce the inactive count", async () => {
  const fixture = page({ inactive: 2, pathname: "/aktionen" });
  fixture.card("Zur Code-Eingabe", { marker: false });
  fixture.card("Jetzt aktivieren");
  const result = await fixture.send("PAYBACK_GET_STATUS");
  assert.equal(result.codeEntryRequired, 0);
  assert.equal(result.remaining, 2);
  assert.equal(fixture.clicks.length, 0);
});

test("coupon-page counters provide context when cards have no recognizable attributes", async () => {
  const fixture = page({ inactive: 2 });
  fixture.card("Zur Code-Eingabe", { marker: false });
  fixture.card("Jetzt teilnehmen", { marker: false });
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.equal(result.activated, 1);
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.codeEntryClicked, 1);
  assert.equal(fixture.clicks.length, 2);
});

test("status reads do not click code entry", async () => {
  const fixture = page({ inactive: 1 });
  fixture.card("Zur Code-Eingabe");
  await fixture.send("PAYBACK_GET_STATUS");
  await fixture.send("PAYBACK_GET_STATUS");
  assert.equal(fixture.clicks.length, 0);
});

test("a newly added code-entry offer is clicked on recheck without repeating the old offer", async () => {
  const fixture = page({ inactive: 1 });
  const original = fixture.card("Zur Code-Eingabe");
  await fixture.send("PAYBACK_START");
  const added = fixture.card("Zur Code-Eingabe");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "already_done");
  assert.equal(result.remaining, 0);
  assert.equal(result.activated, 0);
  assert.equal(fixture.clicks.filter((button) => button === original).length, 1);
  assert.equal(fixture.clicks.filter((button) => button === added).length, 1);
});

test("disabled code-entry controls are clicked once after they become enabled", async () => {
  const fixture = page({ inactive: 1 });
  const manual = fixture.card("Zur Code-Eingabe");
  manual.setAttribute("disabled", "");
  await fixture.send("PAYBACK_START");
  assert.equal(fixture.clicks.length, 0);
  delete manual.attributes.disabled;
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "already_done");
  assert.equal(result.codeEntryClicked, 1);
  assert.equal(fixture.clicks.length, 1);
  await fixture.send("PAYBACK_START");
  assert.equal(fixture.clicks.length, 1);
});

test("successful activation schedules one delayed reload after all clicks are confirmed", async () => {
  const fixture = page({ inactive: 2, active: 10 });
  fixture.card("Jetzt aktivieren");
  fixture.card("Jetzt aktivieren");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "success");
  assert.equal(result.activated, 2);
  assert.equal(result.reloadPending, true);
  assert.match(result.message, /ohne Cache neu geladen/);
  assert.equal(fixture.reloads.length, 0);
  assert.equal(fixture.reloadTimers.size, 1);
  await fixture.send("PAYBACK_GET_STATUS");
  assert.equal(fixture.reloadTimers.size, 1);
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 1);
  await fixture.send("PAYBACK_START");
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 1);
  assert.equal(fixture.clicks.length, 2);
});

test("already completed coupons reload once after an explicit run, with no automatic run on a fresh page", async () => {
  const fixture = page({ inactive: 0, active: 10 });
  assert.equal((await fixture.send("PAYBACK_GET_STATUS")).phase, "idle");
  assert.equal(fixture.reloadTimers.size, 0);
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "already_done");
  assert.equal(result.reloadPending, true);
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 1);
  const reloaded = page({ inactive: 0, active: 10 });
  await reloaded.send("PAYBACK_GET_STATUS");
  await reloaded.flushReload();
  assert.equal(reloaded.clicks.length, 0);
  assert.equal(reloaded.reloads.length, 0);
});

test("failed or cancelled activations never request an automatic reload", async () => {
  const failed = page({ inactive: 1 });
  failed.card("Jetzt aktivieren", { succeeds: false });
  assert.equal((await failed.send("PAYBACK_START")).phase, "error");
  await failed.flushReload();
  assert.equal(failed.reloads.length, 0);

  const cancelled = page({ inactive: 2 });
  const button = cancelled.card("Jetzt aktivieren");
  button.onClick = () => cancelled.send("PAYBACK_CANCEL");
  cancelled.card("Jetzt aktivieren");
  assert.equal((await cancelled.send("PAYBACK_START")).phase, "cancelled");
  await cancelled.flushReload();
  assert.equal(cancelled.reloads.length, 0);
});

test("a queued reload can be cancelled and rechecking replaces rather than duplicates its timer", async () => {
  const fixture = page({ inactive: 1 });
  fixture.card("Jetzt aktivieren");
  await fixture.send("PAYBACK_START");
  await fixture.send("PAYBACK_START");
  assert.equal(fixture.reloadTimers.size, 1);
  const stopped = await fixture.send("PAYBACK_CANCEL");
  assert.equal(stopped.reloadPending, false);
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 0);
});

test("reload failures keep the completed result and explain how to reload manually", async () => {
  const fixture = page({ inactive: 1, reloadError: "Tab geschlossen" });
  fixture.card("Jetzt aktivieren");
  await fixture.send("PAYBACK_START");
  await fixture.flushReload();
  const result = await fixture.send("PAYBACK_GET_STATUS");
  assert.equal(result.phase, "success");
  assert.equal(result.activated, 1);
  assert.equal(result.reloadPending, false);
  assert.match(result.message, /Neuladen fehlgeschlagen.*Strg \+ F5/);
});

test("a page without recognized coupons does not reload", async () => {
  const fixture = page({ counter: "none", pathname: "/" });
  await fixture.send("PAYBACK_START");
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 0);
});

for (const [label, change] of [
  ["disabled", button => button.setAttribute("disabled", "")],
  ["error label", button => { button.textContent = "Fehler"; }],
  ["removed", button => button.remove()]
]) {
  test("no confirmation for " + label, async () => {
    const fixture = page({ inactive: 1 });
    const button = fixture.card("Aktivieren");
    button.onClick = () => change(button);
    const result = await fixture.send("PAYBACK_START");
    assert.equal(result.phase, "error");
    assert.equal(result.activated, 0);
    assert.equal(result.failed, 1);
    assert.equal(result.remaining, 1);
    assert.equal(result.reloadPending, false);
  });
}

test("a new badge replacing the button confirms the activation", async () => {
  const fixture = page({ inactive: 1 });
  const button = fixture.card("Aktivieren");
  button.onClick = () => {
    const badge = fixture.create("span");
    badge.textContent = "Aktiviert";
    button.parentElement.replaceChildren(badge);
  };
  assert.equal((await fixture.send("PAYBACK_START")).activated, 1);
});

for (const replacementId of ["original", "other"]) {
  test("live confirmation after card replacement with ID " + replacementId, async () => {
    const p = page({ inactive: 2 });
    const first = p.card("Aktivieren");
    first.parentElement.setAttribute("data-coupon-id", "original");
    first.onClick = () => {
      first.parentElement.remove();
      p.card("Aktiviert").parentElement.setAttribute("data-coupon-id", replacementId);
    };
    const next = p.card("Aktivieren");
    let live;
    next.onClick = () => {
      live = p.progress.at(-1);
      next.textContent = "Aktiviert";
    };
    const result = await p.send("PAYBACK_START");
    const confirmed = Number(replacementId === "original");
    assert.equal(live.activated, confirmed);
    assert.equal(live.remaining, 2 - confirmed);
    assert.equal(result.failed, 1 - confirmed);
  });
}

for (const [label, change] of [
  ["pressed activation toggle", button => button.setAttribute("aria-pressed", "true")],
  ["checkmark", button => { button.textContent = "✓"; }],
  ["new accessible status", button => button.setAttribute("aria-label", "Coupon aktiviert")],
  ["card state after button removal", button => {
    button.parentElement.setAttribute("data-coupon-status", "active");
    button.remove();
  }],
  ["disabled button with activation state", button => {
    button.setAttribute("disabled", "");
    button.setAttribute("data-activated", "true");
  }],
  ["replacement with unknown wording and activated state", button => {
    const next = button.parentElement.appendChild(new (button.constructor)("button"));
    next.textContent = "Zum Angebot";
    next.setAttribute("data-state", "activated");
    button.remove();
  }],
  ["participation", button => { button.textContent = "Du nimmst teil"; }],
  ["other redemption action", button => { button.textContent = "Jetzt einlösen"; }]
]) {
  test("live confirmation via " + label, async () => {
    const p = page({ inactive: 2 });
    const first = p.card(label === "participation" ? "Jetzt teilnehmen" : "Aktivieren");
    first.onClick = () => change(first);
    const next = p.card("Aktivieren");
    let live;
    next.onClick = () => {
      live = p.progress.at(-1);
      next.textContent = "Aktiviert";
    };
    const result = await p.send("PAYBACK_START");
    assert.equal(live.activated, 1);
    assert.equal(live.remaining, 1);
    assert.equal(result.activated, 2);
    assert.equal(result.phase, "success");
    assert.equal(p.clicks.length, 2);
  });
}

for (const [label, change] of [
  ["busy toggle", button => {
    button.setAttribute("aria-busy", "true");
    button.setAttribute("aria-pressed", "true");
  }],
  ["unrelated favourite toggle", button => {
    button.parentElement.appendChild(new (button.constructor)("button")).setAttribute("aria-pressed", "true");
  }],
  ["loading", button => { button.textContent = "Wird aktiviert …"; }],
  ["negative status", button => { button.textContent = "Nicht aktiviert"; }],
  ["retry action", button => { button.textContent = "Erneut versuchen"; }]
]) {
  test("no automatic reload or confirmation for " + label, async () => {
    const p = page({ inactive: 1 });
    const button = p.card("Aktivieren");
    button.onClick = () => change(button);
    const result = await p.send("PAYBACK_START");
    assert.equal(result.activated, 0);
    assert.equal(result.failed, 1);
    assert.equal(p.reloadTimers.size, 0);
  });
}

test("60 coupons switching to redemption actions count live without clicking the actions", async () => {
  const p = page({ inactive: 60, active: 12 });
  const readings = [];
  for (let i = 0; i < 60; i++) {
    const button = p.card("Aktivieren", { aria: "Coupon aktivieren" });
    button.onClick = () => {
      readings.push(p.overlay().querySelector("span").textContent.split(" · ")[0]);
      if (i % 2) {
        const link = p.create("a");
        link.textContent = "Vor Ort einlösen";
        button.parentElement.replaceChildren(link);
      } else {
        button.textContent = "Online einlösen";
      }
    };
  }
  const result = await p.send("PAYBACK_START");
  assert.deepEqual(readings, Array.from({ length: 60 }, (_, i) => `${i} von 60 bestätigt`));
  assert.equal(result.activated, 60);
  assert.equal(result.pageActivatedTotal, 72);
  assert.equal(result.remaining, 0);
  assert.equal(result.phase, "success");
  assert.equal(p.clicks.length, 60);
});

test("existing redemption links or stale redemption metadata cannot confirm a click", async () => {
  const p = page({ inactive: 1 });
  const button = p.card("Aktivieren", { succeeds: false, aria: "Online einlösen" });
  button.parentElement.appendChild(p.create("a")).textContent = "Vor Ort einlösen";
  const result = await p.send("PAYBACK_START");
  assert.equal(result.activated, 0);
  assert.equal(result.failed, 1);
});

test("a redemption button with a stale activation label is never clicked", async () => {
  const p = page({ inactive: 1, active: 2 });
  p.card("Online einlösen", { aria: "Aktivieren" });
  p.card("Vor Ort einlösen", { aria: "Jetzt aktivieren" });
  const open = p.card("Aktivieren");
  const result = await p.send("PAYBACK_START");
  assert.deepEqual(p.clicks, [open]);
  assert.equal(result.activated, 1);
});

test("a pre-existing badge cannot confirm a failed click", async () => {
  const fixture = page({ inactive: 1 });
  const button = fixture.card("Aktivieren", { succeeds: false });
  button.parentElement.appendChild(fixture.create("span")).textContent = "Aktiviert";
  assert.equal((await fixture.send("PAYBACK_START")).failed, 1);
});

test("no clicks outside the coupon page even for card-like elements", async () => {
  const fixture = page({ inactive: 2, pathname: "/konto" });
  fixture.card("Aktivieren");
  fixture.card("Zur Code-Eingabe");
  assert.equal((await fixture.send("PAYBACK_START")).phase, "error");
  assert.equal(fixture.clicks.length, 0);
});

test("a page counter alone does not authorize an unrelated action", async () => {
  const fixture = page({ inactive: 1 });
  const unrelated = fixture.card("Aktivieren", { marker: false });
  unrelated.parentElement.text = "Newsletter";
  const coupon = fixture.card("Jetzt aktivieren");
  await fixture.send("PAYBACK_START");
  assert.deepEqual(fixture.clicks, [coupon]);
});

for (const counter of ["none", "tab"]) {
  test("continues discovery with counter " + counter, async () => {
    const fixture = page({ counter, active: 3, inactive: 1, lazy: p => p.card("Jetzt aktivieren") });
    fixture.card("Aktivieren");
    const result = await fixture.send("PAYBACK_START");
    assert.ok(fixture.scrolls.length > 0);
    assert.equal(result.activated, 2);
    assert.equal(result.phase, "success");
  });
}

test("empty overview stays inconclusive on repeat checks", async () => {
  const fixture = page({ counter: "none" });
  for (let i = 0; i < 2; i++) {
    const result = await fixture.send("PAYBACK_START");
    assert.equal(result.phase, "error");
    assert.match(result.message, /Keine Coupons erkannt/);
    assert.equal(result.reloadPending, false);
  }
});

test("login prompt blocks activation", async () => {
  const fixture = page({ inactive: 1 });
  fixture.card("Aktivieren").parentElement.text = "Bitte melde dich an";
  const result = await fixture.send("PAYBACK_START");
  assert.equal(result.phase, "error");
  assert.match(result.message, /melde dich/);
  assert.equal(fixture.clicks.length, 0);
});

test("deadline stops subsequent clicks in the same batch", async () => {
  const fixture = page({ inactive: 2 });
  fixture.card("Aktivieren").onClick = () => fixture.advance(240000);
  fixture.card("Aktivieren");
  const result = await fixture.send("PAYBACK_START");
  assert.equal(fixture.clicks.length, 1);
  assert.equal(result.phase, "error");
  assert.match(result.message, /4 Minuten/);
  assert.equal(result.reloadPending, false);
});

test("a coupon list wrapper does not qualify as a card", async () => {
  const fixture = page({ inactive: 1 });
  const unrelated = fixture.card("Aktivieren", { marker: false });
  unrelated.parentElement.text = "Newsletter";
  unrelated.parentElement.parentElement.className = "coupon-list";
  await fixture.send("PAYBACK_START");
  assert.equal(fixture.clicks.length, 0);
});

test("code entry appearing during the reload delay prevents navigation", async () => {
  const fixture = page({ inactive: 1 });
  fixture.card("Aktivieren");
  assert.equal((await fixture.send("PAYBACK_START")).reloadPending, true);
  fixture.card("Zur Code-Eingabe");
  await fixture.flushReload();
  assert.equal(fixture.reloads.length, 0);
  assert.equal((await fixture.send("PAYBACK_GET_STATUS")).reloadPending, false);
});

test("filtered run skips participation and manual clicks", async () => {
  const p = page({ inactive: 3 });
  p.card("Jetzt teilnehmen");
  p.card("Zur Code-Eingabe");
  const regular = p.card("Aktivieren");
  const result = await p.send("PAYBACK_START", { participation: false, openCodes: false });
  assert.deepEqual(p.clicks, [regular]);
  assert.equal(result.phase, "success");
  assert.equal(result.codeEntryRequired, 1);
  assert.equal(result.remaining, 0);
  assert.equal(result.reloadPending, false);
});

test("completed runs respect the reload setting and never persist results", async () => {
  const p = page({ inactive: 1 });
  p.card("Aktivieren");
  const result = await p.send("PAYBACK_START", { autoReload: false });
  assert.equal(result.reloadPending, false);
  assert.equal(result.activated, 1);
  assert.deepEqual(p.storage, {});
  const scans = p.scans;
  await p.send("PAYBACK_GET_STATUS");
  assert.equal(p.scans, scans);
});

test("private runs leave no summary", async () => {
  const p = page({ inactive: 1, privateMode: true });
  p.card("Aktivieren");
  await p.send("PAYBACK_START");
  assert.deepEqual(p.storage, {});
});

test("retry only clicks the failed coupon and preserves previous successes", async () => {
  const p = page({ inactive: 2 });
  const first = p.card("Aktivieren");
  const failed = p.card("Aktivieren", { succeeds: false });
  const result = await p.send("PAYBACK_START");
  assert.equal(result.retryCount, 1);
  assert.equal(result.failedLabels.length, 1);
  p.card("Aktivieren");
  failed.onClick = () => { failed.textContent = "Aktiviert"; };
  const retry = await p.send("PAYBACK_RETRY");
  assert.deepEqual(p.clicks, [first, failed, failed]);
  assert.equal(retry.activated, 2);
  assert.equal(retry.failed, 0);
  assert.equal(retry.retryCount, 0);
  assert.equal(retry.reloadPending, false);
  assert.deepEqual(p.storage, {});
});

test("retry refuses a reused card and does not inflate failure counts", async () => {
  const p = page({ inactive: 1 });
  const failed = p.card("Aktivieren", { succeeds: false });
  await p.send("PAYBACK_START");
  assert.equal((await p.send("PAYBACK_RETRY")).failed, 1);
  failed.parentElement.setAttribute("data-coupon-id", "different");
  const result = await p.send("PAYBACK_RETRY");
  assert.equal(p.clicks.length, 2);
  assert.equal(result.phase, "error");
  assert.equal(result.failed, 1);
});

test("participation stays opt-in for a filtered run even with a conflicting aria label", async () => {
  const p = page({ inactive: 2, active: 3 });
  const special = p.card("Jetzt teilnehmen", { aria: "Aktivieren" });
  const regular = p.card("Aktivieren");
  const filtered = await p.send("PAYBACK_START", { participation: false });
  assert.deepEqual(p.clicks, [regular]);
  assert.equal(filtered.reloadPending, false);
  const expanded = await p.send("PAYBACK_START", { participation: true });
  assert.deepEqual(p.clicks, [regular, special]);
  assert.equal(expanded.phase, "success");
  assert.equal(expanded.pageActivatedTotal, 5);
});

test("filtered run does not report unknown missing cards as complete", async () => {
  const p = page({ inactive: 2 });
  assert.equal((await p.send("PAYBACK_START", { participation: false })).phase, "error");
});

test("panel counts clicks during animations and recovers late visible statuses", async () => {
  let buttons;
  const p = page({ inactive: 60, lazy() {
    for (const button of buttons) button.textContent = "Aktiviert";
  } });
  buttons = Array.from({ length: 60 }, () => p.card("Aktivieren"));
  for (const button of buttons) button.onClick = () => { button.textContent = "…"; };
  let reading;
  p.onWait = () => {
    reading = [p.overlay().querySelector("b").textContent, p.overlay().querySelector("span").textContent];
    const observer = p.observers.keys().next().value;
    buttons[0].textContent = "Aktiviert";
    observer.callback();
  };
  const result = await p.send("PAYBACK_START");
  assert.deepEqual(reading, ["5 / 60", "0 von 60 bestätigt"]);
  assert.equal(result.activated, 60);
  assert.equal(result.failed, 0);
  assert.equal(p.clicks.length, 60);
});

test("an animated button with a coupon marker can become a custom status element", async () => {
  const p = page({ inactive: 1 });
  const button = p.card("Aktivieren");
  button.className = "coupon";
  button.onClick = () => {
    const status = p.create("coupon-status");
    status.textContent = "Aktiviert";
    button.parentElement.replaceChildren(status);
  };
  assert.equal((await p.send("PAYBACK_START")).activated, 1);
});

test("mini and expanded counters show live clicks and finish with the confirmed percentage", async () => {
  const p = page({ inactive: 4 });
  const readings = [];
  for (let i = 0; i < 4; i++) {
    const card = p.card("Aktivieren");
    card.onClick = () => {
      const toggle = p.overlay().querySelector("button");
      const count = p.overlay().querySelector("b");
      readings.push(count.textContent);
      if (i === 2) {
        toggle.clickHandler();
        readings.push(count.textContent);
        toggle.clickHandler();
        readings.push(count.textContent);
      }
      card.textContent = "Aktiviert";
    };
  }
  const run = p.send("PAYBACK_START");
  p.overlay().querySelector("button").clickHandler();
  await run;
  assert.deepEqual(readings, ["0 / 4 Klicks", "1 / 4 Klicks", "2 / 4 Klicks", "2 / 4", "2 / 4 Klicks", "3 / 4 Klicks"]);
  assert.equal(p.overlay().querySelector("b").textContent, "100 %");
});

test("ETA ignores startup and drops older slow confirmations as the pace increases", async () => {
  const p = page({ inactive: 24 });
  let label;
  for (let i = 0; i < 24; i++) {
    const card = p.card("Aktivieren");
    card.onClick = () => {
      if (i < 4) p.advance(930);
      if (i === 14) label = p.overlay().querySelector("span").textContent;
      card.textContent = "Aktiviert";
    };
  }
  const result = await p.send("PAYBACK_START");
  const eta = n => p.progress.find(s => s.activated === n).etaSeconds;
  assert.equal(eta(3), 0);
  assert.equal(eta(4), 20);
  assert.equal(eta(14), 1);
  assert.match(label, /ca\. 1 Sek\./);
  assert.equal(result.etaSeconds, 0);
});

test("overlay collapse, expand and stop use the current run", async () => {
  const p = page({ inactive: 2 });
  p.card("Aktivieren");
  p.card("Aktivieren");
  const pending = p.send("PAYBACK_START");
  assert.equal(p.overlay().querySelector("img").src, "moz-extension://fixture/icons/icon-48.png");
  const [toggle, stop] = p.overlay().querySelectorAll("button");
  toggle.clickHandler();
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  toggle.clickHandler();
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  stop.clickHandler();
  assert.equal((await pending).phase, "cancelled");
  assert.equal(p.clicks.length, 0);
  assert.equal(stop.hidden, true);
  assert.equal(p.reloadTimers.size, 0);
});

test("failed click and unconfirmed activation are distinguishable in popup data", async () => {
  const p = page({ inactive: 2 });
  p.card("Aktivieren").onClick = () => { throw new Error("click"); };
  p.card("Aktivieren", { succeeds: false });
  const result = await p.send("PAYBACK_START");
  assert.equal(result.failed, 2);
  assert.equal(result.clickErrors, 1);
});
