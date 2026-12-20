(() => {
  if (window.__paybackCouponActivatorV2Loaded) return;
  window.__paybackCouponActivatorV2Loaded = true;

  const state = {
    phase: "idle",
    message: "Bereit.",
    found: 0,
    activated: 0,
    alreadyActivated: 0,
    pageActivatedTotal: 0,
    pageInactiveTotal: 0,
    pageTotal: 0,
    activationTarget: 0,
    failed: 0,
    skipped: 0,
    codeEntryRequired: 0,
    codeEntryClicked: 0,
    remaining: 0,
    progress: 0,
    reloadPending: false,
    startedAt: null,
    updatedAt: Date.now()
  };

  let settings = {};
  const failures = new Map();
  let running = false;
  let cancelRequested = false;
  const handledButtons = new Set();
  const handledActivationKeys = new Set();
  let codeEntryButtons = new WeakSet();
  let codeEntryKeys = new Set();
  // Keep click history until the page reloads, including cancelled/error runs.
  const clickedCodeEntryButtons = new WeakSet();
  const clickedCodeEntryKeys = new Set();
  let initialActivatedTotal = 0;
  let initialInactiveTotal = 0;
  let initialPageTotal = 0;
  let hasReliableInitialInactiveCount = false;
  let reloadTimer = null;
  let reloadRequested = false;
  let reloadCompletionMessage = "";

  // Small parallel batches are substantially faster than activating every
  // coupon strictly one after another, while still avoiding a burst of dozens
  // of clicks against PAYBACK at once.
  const ACTIVATION_BATCH_SIZE = 5;
  const BATCH_CLICK_STAGGER_MS = 70;
  const BATCH_PAUSE_MS = 180;
  const MAX_RUN_MS = 4 * 60 * 1000;
  const RELOAD_DELAY_MS = 1500;
  const TERMINAL_PHASES = new Set(["success", "already_done", "cancelled", "error"]);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const modules = window.paybackModules;
  const detection = modules.detection(() => settings);
  const { isVisible, isDisabled, onCouponPage, loginRequired, couponContainerFor, isCodeEntryButton,
    codeEntryControls, codeEntryKeyFor, isActivationButton, activationControls, activationButtons,
    activatedSignatures, activationKeyFor } = detection;
  const { pageCouponCounters, activatedTotalFromPage } = modules.counters(detection);
  const { renderOverlay, dismissLater } = modules.overlay(state, requestStop);
  const cancelled = () => cancelRequested;
  const verification = modules.verification({ ...detection, checkRun, sleep, cancelled });
  const { cardHasBadge } = verification;
  const { activateBatch } = modules.activation({
    ...detection, ...verification, checkRun, sleep, cancelled, state, failures, updateState, liveRunCounts,
    handledButtons, handledActivationKeys,
    ACTIVATION_BATCH_SIZE, BATCH_CLICK_STAGGER_MS, BATCH_PAUSE_MS
  });

  function snapshot() {
    const failedLabels = running ? [] : [...failures.values()].map(({ label }, index) =>
      label || `Coupon ${index + 1}`
    );
    const clickErrors = [...failures.values()].filter(item => item.clickError).length;
    return { ...state, retryCount: failures.size, failedLabels, clickErrors,
      needsLogin: state.phase === "idle" ? loginRequired() : Boolean(state.needsLogin),
      stopping: running && cancelRequested };
  }

  function computeProgress() {
    const activated = Math.max(0, Number(state.activated || 0));
    const denominator = Math.max(
      Number(state.activationTarget || 0),
      activated + Number(state.remaining || 0),
      1
    );
    state.progress = Math.min(100, Math.round((activated / denominator) * 100));
    if (["success", "already_done"].includes(state.phase)) state.progress = 100;
  }

  function updateState(patch = {}, notify = true) {
    if (["success", "already_done"].includes(patch.phase) && patch.message && state.codeEntryRequired > 0) {
      if (patch.phase === "already_done") patch.message = "Keine automatische Aktivierung mehr offen.";
      const count = state.codeEntryRequired;
      patch.message += state.codeEntryClicked > 0
        ? ` ${state.codeEntryClicked} Coupon${state.codeEntryClicked === 1 ? "" : "s"} zur Code-Eingabe einmal angeklickt. Die Code-Eingabe bleibt manuell.`
        : ` ${count} Coupon${count === 1 ? " erfordert" : "s erfordern"} eine manuelle Code-Eingabe.`;
    }
    Object.assign(state, patch, { updatedAt: Date.now() });
    computeProgress();
    renderOverlay();
    if (notify) {
      browser.runtime.sendMessage({ type: "PAYBACK_PROGRESS", state: snapshot() }).catch(() => {});
    }
  }

  function checkRun(checkLogin = false) {
    if (checkLogin && loginRequired()) throw new Error("Bitte melde dich bei PAYBACK an und starte erneut.");
    if (!onCouponPage()) throw new Error("Öffne bitte die PAYBACK-Couponseite.");
    if (Date.now() - state.startedAt >= MAX_RUN_MS) {
      throw new Error("Die Prüfung wurde nach 4 Minuten gestoppt.");
    }
  }

  function pendingCodeEntryControls() {
    return codeEntryControls().filter((button) => isVisible(button) && !isDisabled(button) &&
      !clickedCodeEntryButtons.has(button) && !clickedCodeEntryKeys.has(codeEntryKeyFor(button)));
  }

  async function processCodeEntryOffers() {
    let added = 0;
    for (const button of codeEntryControls()) {
      const key = codeEntryKeyFor(button);
      if (!codeEntryButtons.has(button) && !codeEntryKeys.has(key)) {
        codeEntryButtons.add(button);
        codeEntryKeys.add(key);
        added += 1;
      }
      if (cancelRequested) break;
      if (!settings.openCodes) continue;
      checkRun(true);
      if (!document.contains(button) || !isVisible(button) || isDisabled(button) ||
          clickedCodeEntryButtons.has(button) || clickedCodeEntryKeys.has(key) || !isCodeEntryButton(button)) continue;

      // Record the attempt before clicking: an unchanged/recreated button or a
      // retry must never trigger the same code-entry action a second time.
      clickedCodeEntryButtons.add(button);
      clickedCodeEntryKeys.add(key);
      try {
        button.click();
        state.codeEntryClicked += 1;
      } catch (error) {
        console.warn("Code-Eingabe konnte nicht geöffnet werden:", error);
      }
      await sleep(BATCH_CLICK_STAGGER_MS);
    }
    state.codeEntryRequired += added;
    // Opening code entry does not confirm coupon activation. These offers
    // stay outside the activation target even if their buttons remain unchanged.
    state.activationTarget = Math.max(state.activated + state.failed, state.activationTarget - added);
  }

  function refreshPageCounters() {
    // During and after a run the website's counters can still be stale.
    if (running || TERMINAL_PHASES.has(state.phase)) return;
    const counters = pageCouponCounters();
    const patch = {
      pageActivatedTotal: counters.activated,
      pageInactiveTotal: counters.inactive,
      pageTotal: counters.total,
      alreadyActivated: counters.activated,
      codeEntryRequired: counters.codeEntryRequired,
      remaining: counters.inactive,
      found: counters.total
    };

    Object.assign(state, patch, { updatedAt: Date.now() });
    computeProgress();
  }

  function liveRunCounts(activatedThisRun = state.activated) {
    const activatedNow = Math.max(0, Number(activatedThisRun) || 0);
    const activeTotal = Math.max(0, initialActivatedTotal + activatedNow);
    const target = Math.max(0, Number(state.activationTarget) || 0);
    const remaining = hasReliableInitialInactiveCount
      ? Math.max(0, initialInactiveTotal - state.codeEntryRequired - activatedNow)
      : Math.max(0, target - activatedNow);
    const total = Math.max(initialPageTotal, activeTotal + remaining);
    return { activeTotal, remaining, total };
  }

  function unhandledVisibleActivationButtons() {
    return activationButtons().filter((button) =>
      !handledButtons.has(button) && !handledActivationKeys.has(activationKeyFor(button))
    );
  }

  function reconcileActivationTargetWithVisibleButtons(buttons = unhandledVisibleActivationButtons()) {
    if (!buttons.length) return false;

    const minimumTarget = state.activated + state.failed + buttons.length;
    if (minimumTarget <= state.activationTarget) return false;

    // A visible open button is stronger evidence than an aggregate counter.
    // If PAYBACK's initial counter under-reported the list, widen the target
    // instead of finishing too early.
    hasReliableInitialInactiveCount = false;
    state.activationTarget = minimumTarget;
    return true;
  }

  function countActivatedIndicators() {
    return Math.max(activatedSignatures().size, activatedTotalFromPage());
  }

  async function confirmAllLoadedCouponsAreActivated() {
    // Fast exit before any scrolling. If PAYBACK exposes its own counters,
    // trust those: active > 0 and open === 0 means there is nothing to do.
    const firstCounters = pageCouponCounters();
    const firstOpenCount = activationControls().length;
    const firstActivated = activatedSignatures();
    if (firstCounters.inactive > 0 || firstOpenCount !== 0 ||
        (firstCounters.activated === 0 && firstActivated.size === 0)) return false;

    await sleep(450);

    const secondCounters = pageCouponCounters();
    const secondOpenCount = activationControls().length;
    const secondActivated = activatedSignatures();
    if (secondCounters.inactive > 0 || secondOpenCount !== 0 ||
        (secondCounters.activated === 0 && secondActivated.size === 0)) return false;

    if (firstCounters.activated > 0 || secondCounters.activated > 0) {
      return firstCounters.activated > 0 &&
        firstCounters.activated === secondCounters.activated &&
        secondCounters.inactive === 0;
    }

    return [...firstActivated].every((signature) => secondActivated.has(signature));
  }

  function scanPreActivatedIndicators(activatedThisRun = state.activated) {
    const paybackTotal = activatedTotalFromPage();
    if (initialActivatedTotal <= 0 && paybackTotal > 0) {
      // If PAYBACK's aggregate label appears only after the first activation,
      // subtract exactly the number activated in this run. This also works for
      // duplicate/identical coupons because it is count-based, not key-based.
      initialActivatedTotal = Math.max(0, paybackTotal - activatedThisRun);
    }
    if (initialActivatedTotal > 0) return initialActivatedTotal;

    // Fallback for layouts without an aggregate "Aktiviert (N)" label.
    return Math.max(0, countActivatedIndicators() - activatedThisRun);
  }

  function clearScheduledReload() {
    if (reloadTimer !== null) clearTimeout(reloadTimer);
    reloadTimer = null;
    state.reloadPending = false;
  }

  function scheduleReloadAfterCompletion() {
    if (!settings.autoReload || !settings.participation || running || cancelRequested ||
        reloadRequested || reloadTimer !== null ||
        !["success", "already_done"].includes(state.phase) || state.remaining !== 0 ||
        state.failed !== 0 || state.codeEntryRequired > 0 || state.pageTotal === 0 ||
        activationButtons().length > 0) return;

    reloadCompletionMessage = state.message;
    updateState({
      reloadPending: true,
      message: `${reloadCompletionMessage} Die Seite wird gleich ohne Cache neu geladen.`
    });
    // Return the completed run to the popup before navigating. Status polling
    // never schedules a reload, and a fresh content script never auto-starts.
    reloadTimer = setTimeout(async () => {
      reloadTimer = null;
      if (running || cancelRequested || !onCouponPage() || loginRequired() ||
          codeEntryControls().length > 0 || activationButtons().length > 0) {
        updateState({ reloadPending: false, message: reloadCompletionMessage });
        return;
      }
      reloadRequested = true;
      try {
        const result = await browser.runtime.sendMessage({ type: "PAYBACK_FORCE_RELOAD" });
        if (!result?.reloaded) throw new Error(result?.error || "Keine Bestätigung erhalten.");
      } catch (error) {
        reloadRequested = false;
        updateState({
          reloadPending: false,
          message: `${reloadCompletionMessage} Automatisches Neuladen fehlgeschlagen. Bitte mit Strg + F5 neu laden.`
        });
        console.warn("PAYBACK-Seite konnte nicht neu geladen werden:", error);
      }
    }, RELOAD_DELAY_MS);
  }

  async function retryFailures() {
    // Only reuse the exact same live control on the original card.
    const pending = [...failures.values()].filter(({ button, container, activationKey }) =>
      document.contains(button) && isVisible(button) && !isDisabled(button) &&
      isActivationButton(button) && couponContainerFor(button) === container &&
      activationKeyFor(button) === activationKey && !cardHasBadge(container, button)
    );
    handledButtons.clear();
    handledActivationKeys.clear();
    const discovered = new Set();
    for (let i = 0; i < pending.length && !cancelRequested; i += ACTIVATION_BATCH_SIZE) {
      checkRun(true);
      const batch = pending.slice(i, i + ACTIVATION_BATCH_SIZE);
      await activateBatch(batch.map(item => item.button), discovered, true);
    }
    const remaining = Math.max(state.remaining, failures.size, activationButtons().length);
    const incomplete = remaining > 0;
    updateState({
      remaining, pageInactiveTotal: remaining,
      phase: cancelRequested ? "cancelled" : incomplete ? "error" : "success",
      message: cancelRequested ? "Wiederholung gestoppt." : incomplete
        ? "Nicht alle Coupons konnten bestätigt werden. Prüfe die Seite erneut."
        : "Alle zuvor fehlgeschlagenen Aktivierungen wurden bestätigt."
    });
  }

  async function runActivator(retry, options) {
    if (running) return snapshot();
    if (!onCouponPage() || loginRequired()) {
      dismissLater();
      updateState({
        phase: "error", needsLogin: onCouponPage(),
        message: onCouponPage() ? "Bitte melde dich bei PAYBACK an und starte erneut." : "Öffne bitte die PAYBACK-Couponseite."
      });
      return snapshot();
    }

    state.needsLogin = false;
    state.empty = false;
    const previous = settings;
    settings = {
      autoReload: options?.autoReload !== false,
      participation: options?.participation !== false,
      openCodes: options?.openCodes !== false
    };
    if (retry) {
      running = true;
      cancelRequested = false;
      const originalY = window.scrollY;
      try {
        updateState({ phase: "running", startedAt: Date.now(), message: "Wiederhole fehlgeschlagene Aktivierungen …" });
        await retryFailures();
      } catch (error) {
        updateState({ phase: "error", message: error.message });
      } finally {
        finishRun(originalY);
      }
      return snapshot();
    }

    // PAYBACK leaves its tab counters stale until F5. If this content script
    // has already completed a run and still sees no activation controls, do
    // not start another full scan just because the page text still contains
    // the old "Nicht aktiviert (N)" value. A real page reload resets this
    // content script and therefore also resets this guard.
    if (previous.participation === settings.participation &&
        ["success", "already_done"].includes(state.phase) && hasReliableInitialInactiveCount &&
        state.remaining === 0 && activationControls().length === 0 &&
        (!settings.openCodes || pendingCodeEntryControls().length === 0)) {
      updateState({
        phase: "already_done",
        pageInactiveTotal: 0,
        remaining: 0,
        message: "Alle Coupons sind bereits aktiviert."
      });
      return snapshot();
    }

    // A previous filtered run can leave the site's counters unchanged.
    const priorConfirmed = state.activated > 0 ? state.pageActivatedTotal : 0;
    running = true;
    cancelRequested = false;
    handledButtons.clear();
    handledActivationKeys.clear();
    failures.clear();
    codeEntryButtons = new WeakSet();
    codeEntryKeys = new Set();
    initialActivatedTotal = 0;
    initialInactiveTotal = 0;
    initialPageTotal = 0;
    hasReliableInitialInactiveCount = false;
    const originalY = window.scrollY;
    let stableBottomRounds = 0;
    let lastHeight = -1;
    let discovered = new Set();

    updateState({
      phase: "scanning",
      message: "Suche nach Coupons …",
      found: 0,
      activated: 0,
      alreadyActivated: 0,
      pageActivatedTotal: 0,
      pageInactiveTotal: 0,
      pageTotal: 0,
      activationTarget: 0,
      failed: 0,
      skipped: 0,
      codeEntryRequired: 0,
      codeEntryClicked: 0,
      remaining: 0,
      progress: 0,
      startedAt: Date.now()
    });

    try {
      window.scrollTo({ top: 0, behavior: "auto" });
      await sleep(600);
      checkRun(true);
      const initialCounters = pageCouponCounters();
      await processCodeEntryOffers();
      const initialVisibleOpen = activationControls().length;
      const stale = initialCounters.hasActivatedCounter && priorConfirmed > initialCounters.activated
        ? priorConfirmed - initialCounters.activated : 0;
      initialActivatedTotal = initialCounters.activated + stale;
      initialInactiveTotal = Math.max(0, initialCounters.rawInactive - stale);
      initialPageTotal = initialCounters.total;
      hasReliableInitialInactiveCount = settings.participation && Boolean(
        initialCounters.hasExplicitInactiveCounter ||
        (initialCounters.hasTotalCounter && initialCounters.hasActivatedCounter)
      );

      const initialTarget = hasReliableInitialInactiveCount
        ? Math.max(0, initialInactiveTotal - state.codeEntryRequired)
        : settings.participation ? Math.max(initialCounters.inactive - stale, initialVisibleOpen) : initialVisibleOpen;

      updateState({
        pageActivatedTotal: initialActivatedTotal,
        pageInactiveTotal: initialTarget,
        pageTotal: Math.max(initialPageTotal, initialActivatedTotal + initialTarget),
        activationTarget: initialTarget,
        found: Math.max(initialPageTotal, initialActivatedTotal + initialTarget),
        remaining: initialTarget,
        alreadyActivated: initialActivatedTotal
      });

      // Fast path for the common case where every coupon is already active.
      // Previously the extension still scrolled through the whole page and
      // waited for several stable-bottom rounds before reaching this result.
      if (hasReliableInitialInactiveCount && await confirmAllLoadedCouponsAreActivated() && !cancelRequested) {
        const alreadyActivated = scanPreActivatedIndicators();
        updateState({
          phase: "already_done",
          found: Math.max(state.found, alreadyActivated),
          alreadyActivated,
          pageActivatedTotal: alreadyActivated,
          pageInactiveTotal: 0,
          pageTotal: Math.max(state.pageTotal, alreadyActivated),
          remaining: 0,
          message: `Alle ${alreadyActivated} Coupons sind bereits aktiviert. Prüfung beendet – kein Scrollen nötig.`
        });
        return snapshot();
      }

      for (let round = 0; round < 120; round += 1) {
        if (cancelRequested) break;
        checkRun(true);

        await processCodeEntryOffers();
        const buttons = activationButtons();
        const visibleKeys = buttons.map(activationKeyFor);
        visibleKeys.forEach((key) => discovered.add(key));

        let pendingButtons = buttons.filter((button, index) =>
          !handledButtons.has(button) && !handledActivationKeys.has(visibleKeys[index]));

        if (!hasReliableInitialInactiveCount) {
          state.activationTarget = Math.max(
            state.activationTarget,
            discovered.size,
            state.activated + state.failed + pendingButtons.length
          );
        } else {
          reconcileActivationTargetWithVisibleButtons(pendingButtons);
        }

        const liveBeforeBatch = liveRunCounts();
        updateState({
          phase: pendingButtons.length ? "running" : "scanning",
          found: Math.max(state.found, discovered.size, liveBeforeBatch.total),
          alreadyActivated: initialActivatedTotal,
          pageActivatedTotal: liveBeforeBatch.activeTotal,
          pageInactiveTotal: liveBeforeBatch.remaining,
          pageTotal: liveBeforeBatch.total,
          remaining: liveBeforeBatch.remaining,
          message: pendingButtons.length
            ? `${pendingButtons.length} offene Coupon${pendingButtons.length === 1 ? "" : "s"} in diesem Abschnitt gefunden.`
            : "Prüfe weitere Coupons …"
        });

        let processedThisRound = 0;

        while (pendingButtons.length && !cancelRequested) {
          updateState({
            phase: "running",
            found: Math.max(state.found, discovered.size, state.pageTotal),
            message: `Aktiviere bis zu ${Math.min(ACTIVATION_BATCH_SIZE, pendingButtons.length)} Coupons gleichzeitig …`
          });

          checkRun(true);
          processedThisRound += await activateBatch(pendingButtons, discovered);
          await processCodeEntryOffers();
          pendingButtons = unhandledVisibleActivationButtons();
          reconcileActivationTargetWithVisibleButtons(pendingButtons);
        }

        if (cancelRequested) break;
        checkRun(true);
        const pendingAfterBatch = pendingButtons;
        const liveAfterBatch = liveRunCounts();

        // PAYBACK's own "Nicht aktiviert (N)" label stays unchanged until F5.
        // The extension therefore finishes from its frozen baseline + verified
        // successes. If the derived remaining count is zero and no new open
        // control is visible, there is nothing left to scan or scroll for.
        if (hasReliableInitialInactiveCount && state.failed === 0 &&
            (liveAfterBatch.activeTotal > 0 || state.codeEntryRequired > 0) &&
            liveAfterBatch.remaining === 0 && pendingAfterBatch.length === 0) {
          updateState({
            phase: state.activated > 0 ? "success" : "already_done",
            alreadyActivated: initialActivatedTotal,
            pageActivatedTotal: liveAfterBatch.activeTotal,
            pageInactiveTotal: 0,
            pageTotal: liveAfterBatch.total,
            remaining: 0,
            message: state.activated > 0
              ? `Fertig. ${state.activated} Coupon${state.activated === 1 ? "" : "s"} neu aktiviert.`
              : "Alle Coupons sind bereits aktiviert."
          });
          return snapshot();
        }

        const height = Math.max(document.body?.scrollHeight || 0, document.documentElement?.scrollHeight || 0);
        const nearBottom = window.scrollY + window.innerHeight >= height - 100;

        if (nearBottom && height === lastHeight && processedThisRound === 0) stableBottomRounds += 1;
        else stableBottomRounds = 0;
        lastHeight = height;

        if (stableBottomRounds >= 3) break;

        if (!nearBottom) {
          window.scrollBy({ top: Math.max(540, window.innerHeight * 0.82), behavior: "auto" });
        } else {
          window.scrollTo({ top: height, behavior: "auto" });
        }
        await sleep(650);
      }

      if (cancelRequested) {
        const cancelledCounts = liveRunCounts();
        updateState({
          phase: "cancelled",
          pageActivatedTotal: cancelledCounts.activeTotal,
          pageInactiveTotal: cancelledCounts.remaining,
          pageTotal: cancelledCounts.total,
          remaining: cancelledCounts.remaining,
          message: "Vorgang wurde gestoppt. Du kannst ihn jederzeit fortsetzen."
        });
        return snapshot();
      }

      if (stableBottomRounds < 3) throw new Error("Die Couponseite konnte nicht vollständig geprüft werden.");
      window.scrollTo({ top: 0, behavior: "auto" });
      await sleep(700);
      checkRun(true);

      await processCodeEntryOffers();
      const finalPendingButtons = unhandledVisibleActivationButtons();
      reconcileActivationTargetWithVisibleButtons(finalPendingButtons);
      const finalLiveCounts = liveRunCounts();
      const activatedIndicatorCount = countActivatedIndicators();
      const remaining = Math.max(finalLiveCounts.remaining, finalPendingButtons.length, state.failed);
      const activeTotal = Math.max(finalLiveCounts.activeTotal, activatedIndicatorCount);
      if (remaining > 0) {
        updateState({
          phase: "error",
          pageActivatedTotal: finalLiveCounts.activeTotal,
          pageInactiveTotal: remaining,
          pageTotal: Math.max(finalLiveCounts.total, finalLiveCounts.activeTotal + remaining),
          remaining,
          message: `${remaining} Coupon${remaining === 1 ? "" : "s"} konnten nicht sicher als aktiviert bestätigt werden. Bitte erneut aktivieren.`
        });
      } else if (activeTotal || state.codeEntryRequired || (!settings.participation && detection.hasParticipationOffer())) {
        updateState({
          phase: state.activated ? "success" : "already_done",
          alreadyActivated: Math.max(0, activeTotal - state.activated),
          pageActivatedTotal: activeTotal,
          pageInactiveTotal: 0,
          pageTotal: Math.max(finalLiveCounts.total, activeTotal),
          remaining: 0,
          message: state.activated
            ? `Fertig. ${state.activated} Coupon${state.activated === 1 ? "" : "s"} neu aktiviert.`
            : settings.participation ? "Alle erkannten Coupons sind bereits aktiviert." : "Keine weiteren passenden Coupons gefunden."
        });
      } else {
        updateState({
          phase: "error",
          empty: true,
          message: "Keine Coupons erkannt. Prüfe deine Anmeldung und ob die Couponseite vollständig geladen ist."
        });
      }

      return snapshot();
    } catch (error) {
      console.error("PAYBACK Coupon Activation:", error);
      updateState({
        phase: "error",
        needsLogin: loginRequired(),
        message: error?.message || "Unbekannter Fehler"
      });
      return snapshot();
    } finally {
      finishRun(originalY);
    }
  }

  function finishRun(originalY) {
    running = false;
    handledButtons.clear();
    handledActivationKeys.clear();
    window.scrollTo({ top: originalY, behavior: "auto" });
    dismissLater();
  }

  async function completeRun() {
    scheduleReloadAfterCompletion();
    if (!browser.extension?.inIncognitoContext) {
      const { phase, activated, failed, remaining, codeEntryRequired } = state;
      try {
        await browser.storage.local.set({
          lastRun: { phase, activated, failed, remaining, codeEntryRequired, time: Date.now() }
        });
      } catch (error) {
        console.warn("Ergebnis konnte nicht gespeichert werden.", error);
      }
    }
    const result = snapshot();
    browser.runtime.sendMessage({ type: "PAYBACK_PROGRESS", state: result }).catch(() => {});
    return result;
  }

  function requestStop() {
    if (!running || cancelRequested) return;
    cancelRequested = true;
    updateState({ message: "Stoppe nach dem aktuellen Schritt …" });
  }

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === "PAYBACK_GET_STATUS") {
      refreshPageCounters();
      return Promise.resolve(snapshot());
    }
    if (message?.type === "PAYBACK_START" || message?.type === "PAYBACK_RETRY") {
      const retry = message.type === "PAYBACK_RETRY";
      if (running || reloadRequested || (retry && !failures.size)) return Promise.resolve(snapshot());
      clearScheduledReload();
      return runActivator(retry, message.settings).then(completeRun);
    }
    if (message?.type === "PAYBACK_CANCEL") {
      if (state.reloadPending && !reloadRequested) {
        clearScheduledReload();
        updateState({ message: `${reloadCompletionMessage} Automatisches Neuladen gestoppt.` });
        return Promise.resolve(snapshot());
      }
      requestStop();
      return Promise.resolve(snapshot());
    }
  });
})();
