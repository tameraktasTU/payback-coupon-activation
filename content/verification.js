window.paybackModules ??= {};
window.paybackModules.verification = ({ isVisible, isActivatedIndicator, couponContainerFor, checkRun, sleep, cancelled }) => {
  function cardHasBadge(container, button) {
    if (!container || !document.contains(container) || container === button) return false;
    return [...container.querySelectorAll('button, [role="button"], span, p, div, strong, em, small')]
      .some(el => el !== button && isVisible(el) && isActivatedIndicator(el) &&
        couponContainerFor(el) === container);
  }

  async function verifyActivation({ button, container, hadBadge }) {
    const started = Date.now();
    while (Date.now() - started < 4200) {
      if (cancelled()) return false;
      checkRun();
      // A spinner, a disabled button or a removed card is inconclusive.
      if (document.contains(button) && container.contains(button) && isVisible(button) &&
          isActivatedIndicator(button)) return true;
      if (!hadBadge && cardHasBadge(container, button)) return true;
      await sleep(160);
    }
    return false;
  }

  return { verifyActivation, cardHasBadge };
};
