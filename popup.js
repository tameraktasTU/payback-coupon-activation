const $ = (id) => document.getElementById(id);
let activeTabId = null;
let pollTimer = null;
let supported = false;
let refreshing = false;
let lastUpdate = 0;
const optionIds = ["participation", "openCodes", "autoReload"];

function readOptions() {
  return Object.fromEntries(optionIds.map(id => [id, $(id).checked]));
}

function storageNotice(message) {
  $("storageNotice").textContent = message || "Einstellungen konnten nicht gespeichert oder gelesen werden. Bitte prüfe die Auswahl.";
  $("storageNotice").hidden = false;
}

function showLastRun(result) {
  $("lastRun").hidden = !result;
  if (!result) return;
  const date = new Date(result.time);
  $("lastTime").textContent = date.toLocaleDateString("de-DE", { dateStyle: "short" }) + "\n" +
    date.toLocaleTimeString("de-DE", { timeStyle: "short" });
  const summary = [`${result.activated} neu aktiviert`];
  if (result.failed) summary.push(`${result.failed} unbestätigt`);
  if (result.remaining) summary.push(`${result.remaining} offen`);
  if (result.codeEntryRequired) summary.push("Code-Eingabe offen");
  if (result.phase === "cancelled") summary.unshift("Gestoppt");
  if (result.phase === "error" && !result.failed) summary.unshift("Prüfung unvollständig");
  $("lastResult").textContent = summary.join(" · ");
}

$("clearLast").addEventListener("click", async () => {
  try {
    await browser.storage.local.remove("lastRun");
    showLastRun(null);
    $("couponPageButton").focus();
  } catch { storageNotice("Der letzte Lauf konnte nicht gelöscht werden."); }
});

function showSettings(open) {
  $("options").hidden = !open;
  $("home").hidden = open;
  $(open ? "goBack" : "preferences").focus();
}

$("preferences").addEventListener("click", () => showSettings(true));
$("goBack").addEventListener("click", () => showSettings(false));
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("options").hidden) {
    event.preventDefault();
    showSettings(false);
  }
});

for (const id of optionIds) {
  $(id).addEventListener("change", async () => {
    try {
      await browser.storage.local.set({ settings: readOptions() });
      if (id === "participation" && supported) await refreshStatus();
      $("storageNotice").hidden = true;
    } catch { storageNotice(); }
  });
}
let waitingForReload = false;
let reloadStarted = 0;

const TERMINAL_PHASES = new Set(["success", "already_done", "cancelled", "error"]);
const PAYBACK_COUPON_URL = "https://www.payback.de/coupons";

const PHASE_UI = {
  idle: ["Bereit", "idle"],
  scanning: ["Coupons werden geprüft", "running"],
  running: ["Coupons werden aktiviert", "running"],
  success: ["Fertig", "success"],
  already_done: ["Alles erledigt", "success"],
  cancelled: ["Gestoppt", "cancelled"],
  error: ["Prüfung unvollständig", "error"]
};

function isPaybackUrl(url = "") {
  return /^https:\/\/(?:www\.)?payback\.de\/coupons(?:[/?#]|$)/i.test(url);
}

function setCount(id, value) {
  const node = $(id);
  if (node.textContent === String(value)) return;
  if (node.textContent && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    node.animate([{ opacity: .5, transform: "translateY(2px)" }, { opacity: 1, transform: "none" }], 180);
  }
  node.textContent = String(value);
}

function render(state = {}) {
  if (!waitingForReload && state.reloadPending) reloadStarted = Date.now();
  waitingForReload = Boolean(state.reloadPending);
  const phase = state.phase || "idle";
  const busy = phase === "running" || phase === "scanning";
  const switchFocus = (busy && [$("startButton"), $("retryButton")].includes(document.activeElement)) ||
    (!busy && document.activeElement === $("cancelButton"));
  const completed = phase === "success" || phase === "already_done";
  const retry = !busy && !waitingForReload && !state.needsLogin && state.retryCount > 0;
  const [phaseTitle, tone] = PHASE_UI[phase] || PHASE_UI.idle;
  const active = state.pageActivatedTotal ?? state.alreadyActivated ?? 0;
  const open = state.pageInactiveTotal ?? state.remaining ?? 0;
  const added = state.activated || 0;
  const failed = state.failed || 0;
  const clickErrors = state.clickErrors || 0;
  const target = Math.max(state.activationTarget || 0, added + open);
  const run = busy || (phase !== "idle" && target > 0 && phase !== "already_done");
  const numerator = run ? added : active;
  const total = run ? target : active + open;
  const percentage = total ? Math.min(100, Math.round(100 * numerator / total)) : 0;
  const processed = added + failed;
  const elapsed = Date.now() - state.startedAt;
  const eta = processed && elapsed >= 1500 ? Math.ceil(elapsed / 1000 * (target - processed) / processed) : 0;

  let title = phaseTitle;
  let message = busy || phase === "idle" ? "" : state.message || "";
  if (state.needsLogin) {
    title = "Anmeldung erforderlich";
    message = "Melde dich bei PAYBACK an und prüfe die Coupons erneut.";
  } else if (state.empty) {
    title = "Keine Coupons erkannt";
    message = "Prüfe, ob du angemeldet bist und die Seite vollständig geladen ist.";
  } else if (phase === "idle" && state.pageTotal === 0) {
    title = "Noch keine Coupons sichtbar";
    message = "Starte eine Suche, um weitere Coupons zu laden.";
  } else if (state.codeEntryRequired && completed) {
    title = "Code-Eingabe offen";
  } else if (phase === "error" && failed) {
    title = "Prüfung unvollständig";
    const reasons = [];
    if (clickErrors) reasons.push(`${clickErrors} Klick${clickErrors === 1 ? "" : "s"} fehlgeschlagen.`);
    if (failed > clickErrors) reasons.push(`Für ${failed - clickErrors} Coupon${failed - clickErrors === 1 ? "" : "s"} fehlt die Bestätigung.`);
    message = reasons.join(" ");
  } else if (completed && !/fehlgeschlagen|gestoppt/i.test(message)) {
    message = "";
  }
  if ($("statusTitle").textContent !== title) $("statusTitle").textContent = title;
  $("statusDot").className = tone;
  $("statusMessage").textContent = message;
  $("statusMessage").hidden = !message || Boolean(retry && failed);
  $("runHint").textContent = phase === "running" && eta > 0 ? `ca. ${eta} Sek.` : "";
  $("numbers").hidden = !total || Boolean(state.needsLogin || state.empty);
  setCount("amount", numerator);
  $("denominator").textContent = `von ${total} ${run ? "bestätigt" : "aktiviert"}`;
  $("track").setAttribute("aria-label", run ? "Bestätigt in diesem Lauf" : "Aktivierte Coupons");
  $("track").setAttribute("aria-valuenow", percentage);
  $("progressLabel").textContent = `${percentage} %`;
  $("progressBar").style.width = `${percentage}%`;
  setCount("remaining", open);
  setCount("activated", run ? Math.max(active, added) : added);
  $("activeLabel").textContent = run ? "aktiv gesamt" : "neu";
  setCount("failed", failed);
  $("pending").classList.toggle("warning", failed > 0);
  $("failedDetails").hidden = !retry;
  if (retry) {
    $("failureSummary").textContent = failed ? message : "Betroffene Coupons";
    $("failedList").replaceChildren(...(state.failedLabels || []).map(label => {
      const row = document.createElement("li");
      row.textContent = label;
      return row;
    }));
  }
  $("settings").disabled = busy || waitingForReload;
  $("saveHint").textContent = busy || waitingForReload
    ? "Du kannst die Auswahl nach dem Lauf ändern."
    : "Die Auswahl wird in Firefox gespeichert und gilt ab dem nächsten Start.";
  $("retryButton").hidden = !retry;
  $("retryButton").disabled = !retry;
  if (retry) $("retryButton").textContent = `${state.retryCount} Coupon${state.retryCount === 1 ? "" : "s"} erneut aktivieren`;
  $("startButton").hidden = busy;
  $("startButton").className = retry ? "link" : "primary";
  $("startButton").disabled = !supported || busy || waitingForReload;
  $("startButton").textContent = waitingForReload ? "Seite wird neu geladen …"
    : retry ? "Alle erneut prüfen"
    : phase !== "idle" || state.needsLogin ? "Erneut prüfen"
    : open && $("participation").checked ? `${open} Coupon${open === 1 ? "" : "s"} aktivieren`
    : state.pageTotal === 0 ? "Coupons suchen" : "Coupons aktivieren";
  $("cancelButton").hidden = !busy;
  $("cancelButton").disabled = Boolean(state.stopping);
  if (switchFocus) $(busy ? "cancelButton" : retry ? "retryButton" : "startButton").focus();
  $("cancelButton").textContent = state.stopping ? "Wird gestoppt …" : phase === "scanning" ? "Suche stoppen" : "Aktivierung stoppen";
}

async function sendToTab(type) {
  if (!activeTabId || !supported) throw new Error("Kein aktiver Tab.");
  const message = type === "PAYBACK_START" || type === "PAYBACK_RETRY"
    ? { type, settings: readOptions() } : { type };
  try {
    return await browser.tabs.sendMessage(activeTabId, message);
  } catch (error) {
    // Only replay reads. Repeating an action could trigger a second run.
    if (type !== "PAYBACK_GET_STATUS" || waitingForReload) throw error;
    await browser.scripting.executeScript({
      target: { tabId: activeTabId },
      files: browser.runtime.getManifest().content_scripts[0].js
    });
    return browser.tabs.sendMessage(activeTabId, message);
  }
}

function stopPolling() {
  if (!pollTimer) return;
  clearInterval(pollTimer);
  pollTimer = null;
}

function startPolling() {
  if (pollTimer || !supported) return;
  pollTimer = setInterval(() => {
    if (waitingForReload || Date.now() - lastUpdate > 2000) return refreshStatus();
  }, 2000);
}

async function refreshStatus() {
  if (!supported || refreshing) return;
  refreshing = true;
  const before = lastUpdate;
  try {
    const state = await sendToTab("PAYBACK_GET_STATUS");
    if (lastUpdate !== before) return;
    render(state);
    if (TERMINAL_PHASES.has(state?.phase) && !state.reloadPending) stopPolling();
    else if (state.reloadPending) startPolling();
    return state;
  } catch (error) {
    // The old content script disappears during the automatic reload. Keep
    // its completion visible and let the next poll reach the fresh page.
    if (waitingForReload) {
      // A fresh tab may still be loading when the first poll arrives.
      if (Date.now() - reloadStarted < 15000) return;
      waitingForReload = false;
    }
    render({ phase: "error", message: "Verbindung fehlgeschlagen. Lade die PAYBACK-Seite neu." });
    $("startButton").disabled = true;
  } finally {
    refreshing = false;
  }
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (!supported || sender.tab?.id !== activeTabId || message?.type !== "PAYBACK_PROGRESS") return;
  lastUpdate = Date.now();
  render(message.state);
  if (TERMINAL_PHASES.has(message.state.phase) && !waitingForReload) stopPolling();
  else startPolling();
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.lastRun && !browser.extension?.inIncognitoContext) {
    showLastRun(changes.lastRun.newValue);
  }
});

async function init() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id || null;
  supported = Boolean(tab && isPaybackUrl(tab.url || ""));

  $("startButton").disabled = true;
  if (!supported) {
    $("actions").hidden = true;
    $("statusTitle").textContent = "Couponseite öffnen";
    $("statusMessage").textContent = "Öffne die PAYBACK-Couponseite und melde dich dort an.";
    $("statusMessage").hidden = false;
    $("couponPageButton").className = "primary";
  }
  try {
    const { settings, lastRun } = await browser.storage.local.get(["settings", "lastRun"]);
    for (const id of optionIds) $(id).checked = settings?.[id] !== false;
    if (!browser.extension?.inIncognitoContext) showLastRun(lastRun);
  } catch {
    for (const id of optionIds) $(id).checked = false;
    storageNotice();
  }
  $("settings").disabled = false;

  if (supported) {
    const state = await refreshStatus();
    if (!TERMINAL_PHASES.has(state?.phase) || state.reloadPending) startPolling();
  }
}

async function start(type) {
  try {
    $("startButton").disabled = true;
    startPolling();
    $("retryButton").disabled = true;
    $("settings").disabled = true;
    render(await sendToTab(type));
  } catch (error) {
    render({ phase: "error", message: "Start fehlgeschlagen. Lade die PAYBACK-Seite einmal neu und versuche es erneut." });
  }
}

$("startButton").addEventListener("click", () => start("PAYBACK_START"));
$("retryButton").addEventListener("click", () => start("PAYBACK_RETRY"));

$("cancelButton").addEventListener("click", async () => {
  try {
    render(await sendToTab("PAYBACK_CANCEL"));
  } catch (_) {}
});

$("couponPageButton").addEventListener("click", async () => {
  try {
    await browser.tabs.create({ url: PAYBACK_COUPON_URL });
    window.close();
  } catch (_) {
    // Fallback, falls das Öffnen eines Tabs unerwartet fehlschlägt.
    window.open(PAYBACK_COUPON_URL, "_blank", "noopener,noreferrer");
  }
});

window.addEventListener("unload", () => {
  stopPolling();
});

init();
