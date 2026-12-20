window.paybackModules ??= {};
window.paybackModules.overlay = (state) => {
  let overlay = null;
  let view = null;
  let cleanup;

  function dismissLater() {
    clearTimeout(cleanup);
    cleanup = setTimeout(() => {
      if (["running", "scanning"].includes(state.phase)) return;
      overlay?.remove();
      overlay = view = null;
    }, 6500);
  }

  function ensureOverlay() {
    if (overlay && document.contains(overlay)) return overlay;

    overlay = document.createElement("div");
    overlay.id = "payback-coupon-activator-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      top: "18px",
      right: "18px",
      width: "320px",
      zIndex: "2147483647",
      padding: "14px",
      borderRadius: "14px",
      background: "rgba(17,24,39,.96)",
      color: "#fff",
      font: "13px/1.4 system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif",
      boxShadow: "0 16px 40px rgba(0,0,0,.30)",
      backdropFilter: "blur(8px)"
    });
    document.documentElement.appendChild(overlay);
    return overlay;
  }

  function setStyles(element, styles) {
    Object.assign(element.style, styles);
    return element;
  }

  function makeTextElement(tagName, text, styles = {}) {
    const element = document.createElement(tagName);
    element.textContent = String(text ?? "");
    setStyles(element, styles);
    return element;
  }

  function makeStat(value, label) {
    const wrapper = document.createElement("div");
    wrapper.append(
      makeTextElement("b", value, {
        display: "block",
        fontSize: "15px"
      }),
      makeTextElement("span", label, {
        color: "#9ca3af",
        fontSize: "11px"
      })
    );
    return wrapper;
  }

  function renderOverlay() {
    if (state.phase === "idle") return;
    const el = ensureOverlay();
    const statusIcon = state.phase === "error" ? "⚠" : state.phase === "cancelled" ? "⏸" : ["success", "already_done"].includes(state.phase) ? "✓" : "↻";
    const title = state.codeEntryRequired && ["already_done", "success"].includes(state.phase) ? "Code-Eingabe offen"
      : state.phase === "already_done" ? "Alles erledigt"
      : state.phase === "success" ? "Fertig"
        : state.phase === "error" ? "Fehler"
          : state.phase === "cancelled" ? "Gestoppt"
            : state.phase === "running" ? "Coupons werden aktiviert"
              : "Coupons werden geprüft";

    const stableOverlayMessage = state.phase === "running"
      ? "Automatische Batch-Aktivierung läuft."
      : state.phase === "scanning"
        ? "Suche nach offenen Coupons …"
        : state.message;

    if (view?.root === el) {
      view.icon.textContent = statusIcon;
      view.title.textContent = title;
      view.message.textContent = stableOverlayMessage;
      view.progressFill.style.width = `${state.progress}%`;
      view.active.textContent = state.pageActivatedTotal;
      view.open.textContent = state.pageInactiveTotal;
      view.added.textContent = state.activated;
      return;
    }

    // Build the overlay only with DOM APIs. This avoids dynamic HTML parsing and
    // keeps all state-derived values in textContent/style properties.
    el.replaceChildren();

    const header = setStyles(document.createElement("div"), {
      display: "flex",
      gap: "10px",
      alignItems: "flex-start"
    });
    const icon = makeTextElement("div", statusIcon, {
      fontSize: "20px",
      lineHeight: "1"
    });
    const textArea = setStyles(document.createElement("div"), {
      minWidth: "0",
      flex: "1"
    });
    textArea.append(
      makeTextElement("div", title, {
        fontWeight: "750",
        fontSize: "14px",
        marginBottom: "3px"
      }),
      makeTextElement("div", stableOverlayMessage, {
        color: "#d1d5db"
      })
    );
    header.append(icon, textArea);

    const progressTrack = setStyles(document.createElement("div"), {
      height: "6px",
      background: "#374151",
      borderRadius: "99px",
      overflow: "hidden",
      margin: "12px 0 10px"
    });
    const progressFill = setStyles(document.createElement("div"), {
      height: "100%",
      width: `${Math.max(0, Math.min(100, Number(state.progress) || 0))}%`,
      background: "#60a5fa",
      transition: "width .2s ease"
    });
    progressTrack.appendChild(progressFill);

    const stats = setStyles(document.createElement("div"), {
      display: "grid",
      gridTemplateColumns: "repeat(3,1fr)",
      gap: "8px",
      textAlign: "center"
    });
    stats.append(
      makeStat(state.pageActivatedTotal ?? state.alreadyActivated ?? 0, "aktiviert gesamt"),
      makeStat(state.pageInactiveTotal ?? state.remaining ?? 0, "nicht aktiviert"),
      makeStat(state.activated, "neu aktiviert")
    );

    el.append(header, progressTrack, stats);
    const [active, open, added] = stats.children;
    view = {
      root: el, icon, title: textArea.children[0], message: textArea.children[1], progressFill,
      active: active.children[0], open: open.children[0], added: added.children[0]
    };
  }

  return { renderOverlay, dismissLater };
};
