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

function storageNotice() {
  $("storageNotice").textContent = "Einstellungen konnten nicht gespeichert oder gelesen werden. Bitte prüfe die Auswahl.";
  $("storageNotice").classList.toggle("hidden", false);
}

function showLastRun(result) {
  $("lastRun").classList.toggle("hidden", !result);
  if (!result) return;
  $("lastTime").textContent = new Date(result.time).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
  $("lastResult").textContent = [
    result.codeEntryRequired && ["already_done", "success"].includes(result.phase)
      ? "Code-Eingabe offen" : PHASE_UI[result.phase]?.[0],
    `${result.activated} neu aktiviert`, `${result.failed} nicht bestätigt`, `${result.remaining} offen`
  ].join(" · ");
}

for (const id of optionIds) {
  $(id).addEventListener("change", async () => {
    try {
      await browser.storage.local.set({ settings: readOptions() });
      $("storageNotice").classList.toggle("hidden", true);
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

function render(state = {}) {
  if (!waitingForReload && state.reloadPending) reloadStarted = Date.now();
  waitingForReload = Boolean(state.reloadPending);
  const phase = state.phase || "idle";
  const [phaseTitle, dotClass] = PHASE_UI[phase] || PHASE_UI.idle;
  const title = state.codeEntryRequired && ["success", "already_done"].includes(phase) ? "Code-Eingabe offen" : phaseTitle;
  const isRunning = phase === "running" || phase === "scanning";

  // Keep the primary status calm while a run is active. The controller may emit
  // detailed batch messages several times per second; showing each one made
  // the popup feel jumpy even though the underlying work was healthy.
  const stableMessage = phase === "running"
    ? "Offene Coupons werden automatisch in kleinen, sicheren Batches aktiviert."
    : phase === "scanning"
      ? "Die PAYBACK-Seite wird nach offenen Coupons durchsucht."
      : (state.message || "Bereit.");

  $("statusTitle").textContent = title;
  $("statusMessage").textContent = stableMessage;
  $("statusDot").className = `dot ${dotClass}`;
  $("statusCard").classList.toggle("is-running", isRunning);

  const progress = Number(state.progress || 0);
  $("progressBar").style.width = `${Math.max(0, Math.min(100, progress))}%`;
  $("progressLabel").textContent = `${progress} %`;
  $("remainingLabel").textContent = `${Number(state.remaining || 0)} offen`;

  const activeTotal = Number(state.pageActivatedTotal ?? state.alreadyActivated ?? 0);
  const inactiveTotal = Number(state.pageInactiveTotal ?? state.remaining ?? 0);
  const activatedThisRun = Number(state.activated || 0);
  const failedThisRun = Number(state.failed || 0);
  $("pageActivatedTotal").textContent = String(activeTotal);
  $("pageInactiveTotal").textContent = String(inactiveTotal);
  $("activated").textContent = String(activatedThisRun);
  $("failed").textContent = String(failedThisRun);

  const target = Math.max(
    Number(state.activationTarget || 0),
    activatedThisRun + inactiveTotal
  );
  const processed = target > 0
    ? Math.min(target, activatedThisRun + failedThisRun)
    : activatedThisRun + failedThisRun;
  $("processedCount").textContent = target > 0 ? `${processed} / ${target}` : String(processed);
  $("runSuccessCount").textContent = String(activatedThisRun);
  $("runErrorCount").textContent = String(failedThisRun);
  $("runSummary").classList.toggle("hidden", !isRunning);

  const retry = !isRunning && !state.reloadPending && state.retryCount > 0;
  $("retryButton").classList.toggle("hidden", !retry);
  $("retryButton").disabled = !retry;
  $("settings").disabled = isRunning || waitingForReload;
  $("failedDetails").classList.toggle("hidden", !retry);
  if (retry) {
    $("failedList").replaceChildren(...(state.failedLabels || []).map(label => {
      const row = document.createElement("li");
      row.textContent = label;
      return row;
    }));
  }
  const elapsed = Date.now() - state.startedAt;
  const eta = processed ? Math.ceil(elapsed / 1000 * (target - processed) / processed) : 0;
  const hint = phase === "running" && processed > 0 && eta > 0 && elapsed >= 1500
    ? `Geschätzte Restzeit ca. ${eta} Sek.` : "";
  $("runHint").textContent = hint;
  $("runHint").classList.toggle("hidden", !hint);
  $("startButton").disabled = !supported || isRunning || Boolean(state.reloadPending);
  $("startButton").textContent = state.reloadPending
    ? "Seite wird neu geladen …"
    : ["success", "already_done", "cancelled", "error"].includes(phase)
    ? "Erneut prüfen"
    : "Coupons aktivieren";
  $("cancelButton").classList.toggle("hidden", !isRunning);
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
    $("statusTitle").textContent = "Verbindung fehlgeschlagen";
    $("statusMessage").textContent = "Die PAYBACK-Seite konnte nicht angesprochen werden. Lade den Tab einmal neu und versuche es erneut.";
    $("statusDot").className = "dot error";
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
  $("unsupported").classList.toggle("hidden", supported);
  $("statusCard").classList.toggle("hidden", !supported);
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
