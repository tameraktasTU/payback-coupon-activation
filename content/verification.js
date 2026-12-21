window.paybackModules ??= {};
window.paybackModules.verification = ({ isVisible, isActivatedIndicator, couponContainerFor }) => {
  function cardHasBadge(container, button) {
    if (!container || !document.contains(container) || container === button) return false;
    return [...container.querySelectorAll('button, [role="button"], span, p, div, strong, em, small')]
      .some(el => el !== button && isVisible(el) && isActivatedIndicator(el) &&
        couponContainerFor(el) === container);
  }

  function isConfirmed({ button, container, hadBadge }) {
    // A spinner, a disabled button or a removed card is inconclusive.
    if (document.contains(button) && container.contains(button) && isVisible(button) &&
        isActivatedIndicator(button)) return true;
    return !hadBadge && cardHasBadge(container, button);
  }

  return { isConfirmed, cardHasBadge };
};
