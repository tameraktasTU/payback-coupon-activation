window.paybackModules ??= {};
window.paybackModules.counters = ({ parseLocalizedCount, activationControls, codeEntryControls }) => {
  function textSourcesForCounters() {
    const sources = [];
    const bodyText = document.body?.innerText || document.body?.textContent || "";
    if (bodyText) sources.push(bodyText);

    for (const el of document.querySelectorAll('[aria-label], [title]')) {
      const aria = el.getAttribute("aria-label");
      const title = el.getAttribute("title");
      if (aria) sources.push(aria);
      if (title) sources.push(title);
    }
    return sources;
  }

  function countInfoForPatterns(sources, patterns) {
    let found = false;
    let count = 0;
    for (const source of sources) {
      for (const pattern of patterns) {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(String(source))) !== null) {
          const parsed = parseLocalizedCount(match[1]);
          if (parsed !== null) {
            found = true;
            count = Math.max(count, parsed);
          }
          if (!pattern.global) break;
        }
      }
    }
    return { found, count };
  }

  // Read PAYBACK's own filter/tab counters. This is more reliable than
  // counting rendered cards because the site virtualizes long coupon lists.
  // Known examples include "Aktiviert (411)". For the open count we support
  // explicit labels such as "Nicht aktiviert (12)" / "Aktivierbar (12)" and
  // PAYBACK's compact open-tab label "Coupons (12)".
  function pageCouponCounters() {
    const sources = textSourcesForCounters();

    // Remove explicit "nicht aktiviert" labels before looking for the shorter
    // word "aktiviert", so an inactive counter can never be mistaken for the
    // active total even if it is numerically larger.
    const activatedSources = sources.map((source) => String(source).replace(
      /\b(?:noch\s+)?nicht\s+aktiviert\s*\(\s*[0-9][0-9.\s]*\s*\)/gi,
      ""
    ));

    const activatedInfo = countInfoForPatterns(activatedSources, [
      /\baktiviert\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi
    ]);
    const inactiveInfo = countInfoForPatterns(sources, [
      /\b(?:noch\s+)?nicht\s+aktiviert\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi,
      /\baktivierbar\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi,
      /\b(?:offen|verfügbar)\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi
    ]);
    const couponTabInfo = countInfoForPatterns(sources, [
      /(?<!alle\s)\bcoupons?\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi
    ]);
    const totalInfo = countInfoForPatterns(sources, [
      /\balle\s+coupons?\s*\(\s*([0-9][0-9.\s]*)\s*\)/gi
    ]);

    const activated = activatedInfo.count;
    let inactive = 0;
    let total = 0;

    if (inactiveInfo.found) {
      // Explicit open label: no ambiguity.
      inactive = inactiveInfo.count;
      total = activated + inactive;
    } else if (totalInfo.found && totalInfo.count >= activated) {
      // Explicit grand total.
      total = totalInfo.count;
      inactive = Math.max(0, total - activated);
    } else if (couponTabInfo.found) {
      // PAYBACK currently uses a compact "Coupons (N)" label. Depending on
      // layout/account state N can behave like the grand total or the open tab
      // count. If N is at least the activated count, it can consistently be
      // interpreted as total; otherwise it cannot be a total and is treated as
      // the open count. This handles e.g. Coupons (427) + Aktiviert (411) => 16
      // open, as well as Coupons (16) + Aktiviert (411) => 16 open.
      if (activated > 0 && couponTabInfo.count >= activated) {
        total = couponTabInfo.count;
        inactive = Math.max(0, total - activated);
      } else {
        inactive = couponTabInfo.count;
        total = activated + inactive;
      }
    } else {
      inactive = activationControls().length;
      total = activated + inactive;
    }

    const rawInactive = inactive;
    const codeEntryRequired = codeEntryControls().length;
    if (inactiveInfo.found || totalInfo.found || couponTabInfo.found) {
      inactive = Math.max(0, inactive - codeEntryRequired);
    } else {
      total += codeEntryRequired;
    }

    return {
      activated,
      inactive,
      rawInactive,
      codeEntryRequired,
      total,
      hasActivatedCounter: activatedInfo.found,
      hasInactiveCounter: inactiveInfo.found || couponTabInfo.found,
      hasExplicitInactiveCounter: inactiveInfo.found,
      hasCouponTabCounter: couponTabInfo.found,
      hasTotalCounter: totalInfo.found && totalInfo.count >= activated
    };
  }

  function activatedTotalFromPage() {
    return pageCouponCounters().activated;
  }

  return { pageCouponCounters, activatedTotalFromPage };
};
