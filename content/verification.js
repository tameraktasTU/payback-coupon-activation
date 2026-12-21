window.paybackModules ??= {};
window.paybackModules.verification = ({ isVisible, isActivatedIndicator, hasActivatedState, couponContainerFor }) => {
  const idAttributes = ["data-coupon-id", "data-couponid", "data-offer-id", "data-offerid"];

  function cardIdentity(container) {
    const name = idAttributes.find(attr => container.getAttribute(attr));
    return name && { name, value: container.getAttribute(name) };
  }

  function cardHasBadge(container, button) {
    if (!container || !document.contains(container)) return false;
    if (hasActivatedState(container) && isVisible(container)) return true;
    if (container === button) return false;
    // The activated label can be a custom element or carry its own coupon marker.
    return [...container.querySelectorAll("*")].some(el => {
      if (el === button || !isVisible(el) || !isActivatedIndicator(el)) return false;
      const owner = couponContainerFor(el);
      return owner === container || (owner === el && !cardIdentity(el) && couponContainerFor(el.parentElement) === container);
    });
  }

  function isConfirmed({ button, container, hadBadge, identity, card = container }) {
    // A spinner, a disabled button or a removed card is inconclusive.
    if (identity && (!document.contains(card) || card.getAttribute(identity.name) !== identity.value)) {
      if (hadBadge) return false;
      // A re-render can replace the whole card or recycle it for another offer.
      // Only follow an unambiguous coupon ID, never its position in the list.
      const matches = [...document.querySelectorAll(`[${identity.name}]`)]
        .filter(node => node.getAttribute(identity.name) === identity.value);
      return matches.length === 1 && cardHasBadge(matches[0], null);
    }
    if (card.getAttribute("aria-busy") === "true") return false;
    if (document.contains(button) && card.contains(button) && isVisible(button)) {
      if (button.getAttribute("aria-busy") === "true") return false;
      // Only the clicked activation control can confirm via its toggle state.
      // An unrelated pressed control (e.g. a favourite) is not evidence.
      if (isActivatedIndicator(button) || button.getAttribute("aria-pressed") === "true" ||
          /^[✓✔]$/.test(button.innerText.trim())) return true;
    }
    return !hadBadge && cardHasBadge(card, button);
  }

  return { isConfirmed, cardHasBadge, cardIdentity };
};
