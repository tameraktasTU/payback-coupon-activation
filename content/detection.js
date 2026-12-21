window.paybackModules ??= {};
window.paybackModules.detection = (getSettings) => {
  const normalize = (value) => String(value || "").replace(/\s+/g, " ").trim().toLowerCase();

  function isVisible(el) {
    if (!(el instanceof HTMLElement)) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isDisabled(el) {
    return el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || el.disabled === true;
  }

  function elementText(el) {
    if (el instanceof HTMLInputElement) return normalize(el.value || el.getAttribute("aria-label") || el.title);
    return normalize(el.innerText || el.textContent || el.getAttribute("aria-label") || el.title);
  }

  function textCandidates(el) {
    const candidates = [];
    if (el instanceof HTMLInputElement) candidates.push(el.value);
    candidates.push(el.innerText, el.textContent, el.getAttribute?.("aria-label"), el.getAttribute?.("title"));
    return [...new Set(candidates.map(normalize).filter(Boolean))];
  }

  function onCouponPage() {
    return /^\/coupons(?:\/|$)/i.test(location.pathname);
  }

  function loginRequired() {
    return [...document.querySelectorAll('input[type="password"]')].some(isVisible) ||
      /(?:bitte melde dich an|(?:einloggen|anmelden),? um (?:deine )?coupons)/i.test(document.body?.innerText || "");
  }

  function parseLocalizedCount(value) {
    const digits = String(value || "").replace(/[^0-9]/g, "");
    if (!digits) return null;
    const parsed = Number.parseInt(digits, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // PAYBACK shows the real total in the filter/tab label, e.g.
  // "Aktiviert (411)". Counting DOM badges only tells us how many coupon
  // cards are currently rendered/visible (often just 1 due to virtualization).
  function couponContainerFor(el) {
    for (let node = el, depth = 0; node && node !== document.body && depth < 8; node = node.parentElement, depth++) {
      const marker = normalize([node.id, node.className, node.getAttribute("data-testid"),
        node.getAttribute("data-test-id"), node.getAttribute("data-component")].join(" "));
      if (node.hasAttribute("data-coupon-id") || node.hasAttribute("data-couponid") ||
          node.hasAttribute("data-offer-id") || node.hasAttribute("data-offerid") ||
          /(?:^|[\s_-])e?coupon(?:[\s_-]?(?:card|tile|item)(?=$|[\s_-])|(?=$|\s))/.test(marker)) return node;
      // Unmarked articles need independent evidence from the page counters.
      if (node.tagName === "ARTICLE" && /\b(?:e?coupon|punkten?|\d+fach)\b/i.test(node.innerText || "") &&
          hasOpenCouponCounter()) return node;
    }
    return null;
  }

  function isCouponContext(el) {
    return onCouponPage() && Boolean(couponContainerFor(el));
  }

  function hasOpenCouponCounter() {
    // Do not call pageCouponCounters() here: its DOM fallback itself uses
    // activationControls(), which would recurse back into this function. Read
    // only PAYBACK's visible counter labels for this safety fallback.
    const pageText = document.body?.innerText || document.body?.textContent || "";
    const explicitOpenMatch = pageText.match(/(?:nicht\s+aktiviert|aktivierbar|offen)\s*\(\s*([0-9][0-9.\s]*)\s*\)/i);
    if (explicitOpenMatch) {
      const openCount = parseLocalizedCount(explicitOpenMatch[1]);
      return openCount !== null && openCount > 0;
    }

    const couponMatch = pageText.match(/(?<!alle\s)\bcoupons?\s*\(\s*([0-9][0-9.\s]*)\s*\)/i);
    const activeMatch = pageText.match(/(?<!nicht\s)\baktiviert\s*\(\s*([0-9][0-9.\s]*)\s*\)/i);
    const couponCount = couponMatch ? parseLocalizedCount(couponMatch[1]) : null;
    const activeCount = activeMatch ? parseLocalizedCount(activeMatch[1]) : 0;
    if (couponCount === null) return false;

    // PAYBACK uses "Coupons (N)" either as total or as the open-tab count.
    // Derive the same conservative open count as the main counter parser.
    const openCount = activeCount > 0 && couponCount >= activeCount
      ? Math.max(0, couponCount - activeCount)
      : couponCount;
    return openCount > 0;
  }

  function isCodeEntryButton(el) {
    return textCandidates(el).some((text) => /^zur code[\s\-‐‑–]*eingabe[.!]?$/.test(text)) &&
      isCouponContext(el);
  }

  function codeEntryControls() {
    const controls = interactiveElements().filter(isCodeEntryButton);
    // A link nested in a role="button" wrapper is one manual offer.
    return controls.filter((el) => !controls.some((other) => other !== el && el.contains(other)));
  }

  function codeEntryKeyFor(button) {
    // Virtualized lists may recreate a manual card at a different DOM path.
    // Prefer its coupon/offer ID so that it is still deducted only once.
    let node = button;
    for (let depth = 0; depth < 8 && node instanceof Element; depth += 1) {
      for (const name of ["data-coupon-id", "data-couponid", "data-offer-id", "data-offerid"]) {
        const value = node.getAttribute(name);
        if (value) return `${name}:${value}`;
      }
      node = node.parentElement;
    }
    return activationKeyFor(button);
  }

  function participationLabel(text) {
    return text.length <= 90 && (text === "jetzt teilnehmen" || text === "teilnehmen" ||
      text.startsWith("jetzt teilnehmen "));
  }

  function hasParticipationOffer() {
    return interactiveElements().some(el => textCandidates(el).some(participationLabel) &&
      isVisible(el) && isCouponContext(el));
  }

  function hasActivatedState(el) {
    return el.getAttribute("data-activated") === "true" ||
      el.getAttribute("data-coupon-activated") === "true" ||
      /^(?:active|activated)$/i.test(el.getAttribute("data-coupon-status") || "") ||
      /^(?:activated|aktiviert)$/i.test(el.getAttribute("data-state") || "") ||
      /^(?:activated|aktiviert)$/i.test(el.getAttribute("data-status") || "");
  }

  function hasCompletionLabel(el) {
    // After activation PAYBACK can reuse the button with a stale aria-label.
    // Prefer rendered text and ignore hidden animation text in textContent.
    const label = normalize(el instanceof HTMLInputElement ? el.value : el.innerText) ||
      normalize(el.getAttribute("aria-label") || el.getAttribute("title"));
    return /^(?:(?:online|vor ort|jetzt|coupon|im markt|in der filiale|in der app)\s+)?einlösen[.!]?$/.test(label) ||
      /^(?:✓\s*)?(?:coupon\s+)?(?:(?:bereits|erfolgreich)\s+)?(?:aktiviert|teilgenommen)(?:\s*[✓✔])?[.!]?$/.test(label) ||
      /^(?:du nimmst teil|teilnahme bestätigt)[.!]?$/.test(label);
  }

  function isActivationButton(el) {
    if (isActivatedIndicator(el) || el.getAttribute("aria-pressed") === "true" ||
        /^[✓✔]$/.test(el.innerText.trim())) return false;
    const labels = textCandidates(el);
    if (labels.some(participationLabel)) {
      return getSettings().participation !== false && isCouponContext(el);
    }
    return labels.some(text => text.length <= 90 && (
      text === "aktivieren" || text === "coupon aktivieren" || text === "jetzt aktivieren" ||
      text.startsWith("jetzt aktivieren ") || text.startsWith("coupon aktivieren ")
    )) && isCouponContext(el);
  }

  function isActivatedIndicator(el) {
    return hasActivatedState(el) || hasCompletionLabel(el) ||
      [el.getAttribute("aria-label"), el.getAttribute("title")].some(value =>
        /^(?:✓\s*)?(?:coupon\s+)?(?:(?:bereits|erfolgreich)\s+)?aktiviert(?:\s*[✓✔])?[.!]?$/.test(normalize(value)));
  }

  function interactiveElements() {
    return [...document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')];
  }

  // PAYBACK renders the "Aktiviert" state as a normal badge/text element on
  // some versions of the coupon overview. Looking only at buttons therefore
  // misses already activated coupons and makes the scanner scroll forever.
  function statusElements() {
    return [...document.querySelectorAll('button, a, [role="button"], span, p, div, strong, em, small')];
  }

  function activationControls() {
    return interactiveElements().filter((el) => !isDisabled(el) && isActivationButton(el));
  }

  function activationButtons() {
    return activationControls().filter((el) => isVisible(el));
  }

  function activatedIndicators() {
    return statusElements().filter((el) => isVisible(el) && isActivatedIndicator(el) && isCouponContext(el));
  }

  function activatedSignatures() {
    return new Set(activatedIndicators().map(signatureFor));
  }

  function stableElementPath(el) {
    const parts = [];
    let node = el;
    for (let depth = 0; depth < 7 && node instanceof Element; depth += 1) {
      const parent = node.parentElement;
      const index = parent ? Array.prototype.indexOf.call(parent.children, node) : 0;
      const id = node.id ? `#${node.id}` : "";
      const testId = node.getAttribute?.("data-testid") || node.getAttribute?.("data-test-id") || "";
      parts.unshift(`${node.tagName.toLowerCase()}${id}${testId ? `[${testId}]` : ""}:${index}`);
      if (id) break;
      node = parent;
    }
    return parts.join(">");
  }

  function signatureFor(el) {
    let node = el;
    for (let i = 0; i < 8 && node; i += 1) {
      const text = normalize(node.innerText || node.textContent || "");
      if (text.length >= 20 && text.length <= 1500) {
        const cleaned = text
          .replace(/jetzt aktivieren/g, "")
          .replace(/coupon aktivieren/g, "")
          .replace(/jetzt teilnehmen/g, "")
          .replace(/\bteilnehmen\b/g, "")
          .replace(/\baktivieren\b/g, "")
          .replace(/bereits aktiviert/g, "")
          .replace(/coupon aktiviert/g, "")
          .replace(/\baktiviert\b/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 600);
        if (cleaned) return cleaned;
      }
      node = node.parentElement;
    }

    // Deterministic fallback: never use the current time here. The previous
    // timestamp fallback made the same badge look different between checks.
    return `${elementText(el)}|${stableElementPath(el)}`;
  }

  function identityHintFor(el) {
    const preferredAttributes = [
      "data-coupon-id",
      "data-couponid",
      "data-offer-id",
      "data-offerid",
      "data-campaign-id",
      "data-campaignid",
      "data-promotion-id",
      "data-promotionid",
      "data-id"
    ];

    let node = el;
    for (let depth = 0; depth < 8 && node instanceof Element; depth += 1) {
      if (node.id) return `id:${node.id}`;

      for (const name of preferredAttributes) {
        const value = node.getAttribute(name);
        if (value) return `${name}:${value}`;
      }

      // Coupon detail links often contain a stable backend identifier even if
      // the button itself does not expose one.
      if (node instanceof HTMLAnchorElement && node.href) return `href:${node.href}`;
      const detailLink = node.querySelector?.('a[href*="coupon" i], a[href*="offer" i], a[href*="aktion" i]');
      if (detailLink instanceof HTMLAnchorElement && detailLink.href) return `href:${detailLink.href}`;

      node = node.parentElement;
    }
    return "";
  }

  // IMPORTANT: activation identity must distinguish two coupons that have the
  // same visible text. v2.0.4 used signatureFor() alone, so two identical
  // coupons collapsed into one entry and only the first one was clicked.
  function activationKeyFor(el) {
    const hint = identityHintFor(el);
    const semantic = signatureFor(el);
    // Keep the DOM path even when an ID-like hint exists. Some layouts put a
    // shared ID/data-id on a parent container; the path makes simultaneous
    // duplicate coupons distinct while the hint keeps the key stable/readable.
    return `${hint ? `${hint}|` : ""}${semantic}|path:${stableElementPath(el)}`;
  }

  return { hasParticipationOffer, isVisible, isDisabled, onCouponPage, loginRequired, couponContainerFor,
    isCodeEntryButton, codeEntryControls, codeEntryKeyFor, isActivationButton, isActivatedIndicator, hasActivatedState,
    activationControls, activationButtons, activatedSignatures, activationKeyFor, parseLocalizedCount };
};
