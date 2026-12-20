window.paybackModules ??= {};
window.paybackModules.activation = ({
  state, failures, checkRun, sleep, updateState, liveRunCounts, cancelled, handledButtons, handledActivationKeys,
  isVisible, isDisabled, isActivationButton, activationKeyFor, couponContainerFor, cardHasBadge, verifyActivation,
  ACTIVATION_BATCH_SIZE, BATCH_CLICK_STAGGER_MS, BATCH_PAUSE_MS
}) => {
  async function activateBatch(buttons, discovered, retry = false) {
    const candidates = [];

    for (const button of buttons.slice(0, ACTIVATION_BATCH_SIZE)) {
      if (cancelled()) break;
      if (!document.contains(button) || !isVisible(button) || isDisabled(button) || !isActivationButton(button)) continue;
      const activationKey = activationKeyFor(button);
      if (handledButtons.has(button) || handledActivationKeys.has(activationKey)) continue;

      handledButtons.add(button);
      handledActivationKeys.add(activationKey);
      discovered.add(activationKey);
      candidates.push({ button, container: couponContainerFor(button), activationKey });
    }

    if (!candidates.length) return 0;

    candidates[0].button.scrollIntoView({ block: "center", behavior: "auto" });
    await sleep(80);

    const clicked = [];
    for (const candidate of candidates) {
      if (cancelled()) break;
      checkRun(true);
      const { button, container } = candidate;
      if (!document.contains(button) || !isVisible(button) || isDisabled(button) || !isActivationButton(button) ||
          couponContainerFor(button) !== container || activationKeyFor(button) !== candidate.activationKey) {
        updateState({ skipped: state.skipped + 1 });
        continue;
      }

      candidate.label = (container.innerText || "").replace(/\s+/g, " ").trim().slice(0, 100);
      candidate.hadBadge = cardHasBadge(container, button);
      if (retry && (candidate.hadBadge || failures.get(button)?.activationKey !== candidate.activationKey ||
          failures.get(button)?.container !== container)) continue;
      try {
        button.click();
        clicked.push(candidate);
      } catch (error) {
        candidate.clickError = true;
        failures.set(button, candidate);
        console.warn("Coupon-Aktivierung fehlgeschlagen:", error);
        if (!retry) updateState({ failed: state.failed + 1 });
      }
      await sleep(BATCH_CLICK_STAGGER_MS);
    }

    updateState({
      phase: "running",
      message: `${clicked.length} Coupon${clicked.length === 1 ? "" : "s"} werden parallel bestätigt …`
    });

    const results = await Promise.all(clicked.map(verifyActivation));
    results.forEach((confirmed, index) => {
      if (confirmed) failures.delete(clicked[index].button);
      else failures.set(clicked[index].button, clicked[index]);
    });
    const succeeded = results.filter(Boolean).length;
    const failed = results.length - succeeded;
    const nextActivated = state.activated + succeeded;

    await sleep(180);
    const liveCounts = liveRunCounts(nextActivated);
    updateState({
      activated: nextActivated,
      failed: retry ? failures.size : state.failed + failed,
      pageActivatedTotal: liveCounts.activeTotal,
      pageInactiveTotal: liveCounts.remaining,
      pageTotal: liveCounts.total,
      remaining: liveCounts.remaining,
      found: Math.max(state.found, liveCounts.total, discovered.size),
      message: failed
        ? `${succeeded} aktiviert, ${failed} in diesem Batch nicht bestätigt.`
        : `${succeeded} Coupon${succeeded === 1 ? "" : "s"} in diesem Batch aktiviert.`
    });

    await sleep(BATCH_PAUSE_MS);
    return clicked.length;
  }

  return { activateBatch };
};
