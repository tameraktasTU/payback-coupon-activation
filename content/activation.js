window.paybackModules ??= {};
window.paybackModules.activation = ({
  state, failures, checkRun, sleep, updateState, liveRunCounts, cancelled, handledButtons, handledActivationKeys,
  isVisible, isDisabled, isActivationButton, activationKeyFor, couponContainerFor, cardHasBadge, isConfirmed,
  MAX_IN_FLIGHT, CLICK_INTERVAL_MS, estimateSeconds, cardIdentity, renderOverlay
}) => {
  function recoverLateConfirmations() {
    let activated = state.activated;
    for (const [button, candidate] of failures) {
      if (candidate.clickError || !isConfirmed(candidate)) continue;
      failures.delete(button);
      activated++;
    }
    if (activated === state.activated) return;
    const counts = liveRunCounts(activated);
    updateState({
      activated, failed: failures.size, pageActivatedTotal: counts.activeTotal,
      pageInactiveTotal: counts.remaining, remaining: counts.remaining, pageTotal: counts.total
    });
  }

  async function activateQueue(candidates, retry = false) {
    if (!candidates.length) return 0;

    candidates[0].button.scrollIntoView({ block: "center", behavior: "auto" });
    await sleep(80);

    const pending = new Set();
    let clicked = 0;

    let wake;
    function waitForChange(ms) {
      return new Promise(resolve => {
        const timer = setTimeout(resume, ms);
        function resume() {
          clearTimeout(timer);
          wake = null;
          resolve();
        }
        wake = resume;
      });
    }

    function checkPending() {
      checkRun();
      for (const candidate of pending) {
        if (!candidate.dirty && !cancelled() && Date.now() < candidate.nextCheck) continue;
        candidate.dirty = false;
        // Visibility can change without a mutation on the card itself.
        candidate.nextCheck = Math.min(candidate.deadline, Date.now() + (candidate.observer ? 350 : 100));
        const confirmed = isConfirmed(candidate);
        if (!confirmed && !cancelled() && Date.now() < candidate.deadline) continue;
        candidate.observer?.disconnect();
        candidate.observer = null;
        pending.delete(candidate);
        if (confirmed) failures.delete(candidate.button);
        else failures.set(candidate.button, candidate);

        const activated = state.activated + Number(confirmed);
        const counts = liveRunCounts(activated);
        const remaining = retry ? candidates.length - index + pending.size : counts.remaining - failures.size;
        updateState({
          activated,
          etaSeconds: estimateSeconds(confirmed, remaining),
          failed: failures.size,
          pageActivatedTotal: counts.activeTotal,
          pageInactiveTotal: counts.remaining,
          pageTotal: counts.total,
          remaining: counts.remaining,
          found: Math.max(state.found, counts.total)
        });
      }
    }

    function clickCandidate(candidate) {
      checkRun(true);
      const { button, container } = candidate;
      if (handledButtons.has(button) || handledActivationKeys.has(candidate.activationKey)) return;
      if (!document.contains(button) || !isVisible(button) || isDisabled(button) || !isActivationButton(button) ||
          couponContainerFor(button) !== container || activationKeyFor(button) !== candidate.activationKey) {
        updateState({ skipped: state.skipped + 1 });
        return;
      }

      handledButtons.add(button);
      handledActivationKeys.add(candidate.activationKey);
      candidate.label = (container.innerText || "").replace(/\s+/g, " ").trim().slice(0, 100);
      // Some activation buttons carry a coupon marker themselves. Watch the
      // enclosing card too, so replacing that button doesn't lose the badge.
      candidate.card = container === button ? couponContainerFor(button.parentElement) || container : container;
      candidate.identity = cardIdentity(candidate.card);
      candidate.hadBadge = cardHasBadge(candidate.card, button);
      if (retry && (candidate.hadBadge || failures.get(button)?.activationKey !== candidate.activationKey ||
          failures.get(button)?.container !== container)) return;
      try {
        button.click();
      } catch (error) {
        candidate.clickError = true;
        failures.set(button, candidate);
        console.warn("Coupon-Aktivierung fehlgeschlagen:", error);
        updateState({ failed: failures.size });
        return;
      }

      clicked += 1;
      state.clicked += 1;
      renderOverlay();
      candidate.deadline = Date.now() + 4200;
      candidate.dirty = true;
      pending.add(candidate);
      if (typeof MutationObserver !== "undefined") {
        candidate.observer = new MutationObserver(() => {
          candidate.dirty = true;
          wake?.();
        });
        candidate.observer.observe(candidate.card, {
          subtree: true, childList: true, characterData: true, attributes: true
        });
      }
    }

    let index = 0;
    let nextClick = 0;
    let nextRecovery = Date.now() + 1000;
    try {
      while (index < candidates.length || pending.size) {
        if (!retry && failures.size && Date.now() >= nextRecovery) {
          recoverLateConfirmations();
          nextRecovery = Date.now() + 1000;
        }
        checkPending();
        if (cancelled()) break;
        const canClick = index < candidates.length && pending.size < MAX_IN_FLIGHT;
        if (canClick && Date.now() >= nextClick) {
          const candidate = candidates[index++];
          if (index > 1 && (index - 1) % MAX_IN_FLIGHT === 0 && document.contains(candidate.button)) {
            candidate.button.scrollIntoView({ block: "center", behavior: "auto" });
          }
          clickCandidate(candidate);
          nextClick = Date.now() + CLICK_INTERVAL_MS;
          continue;
        }
        if (!pending.size && !canClick) break;
        const deadline = Math.min(canClick ? nextClick : Infinity, ...Array.from(pending, item => item.nextCheck));
        await waitForChange(Math.max(0, deadline - Date.now()));
      }
      return clicked;
    } finally {
      for (const candidate of pending) candidate.observer?.disconnect();
    }
  }

  return { activateQueue, recoverLateConfirmations };
};
