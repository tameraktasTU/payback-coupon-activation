window.paybackModules ??= {};
window.paybackModules.overlay = (state, requestStop) => {
  let host, view, cleanup;

  function showClicks() {
    return state.phase === "running" || (state.phase === "scanning" && state.clicked > 0);
  }

  function dismissLater() {
    clearTimeout(cleanup);
    cleanup = setTimeout(() => {
      if (["running", "scanning"].includes(state.phase)) return;
      host?.remove();
      host = view = null;
    }, 6500);
  }

  function build() {
    host = document.createElement("div");
    host.id = "payback-coupon-activator-overlay";
    // Keep page styles and coupon selectors away from the extension controls.
    const root = host.attachShadow({ mode: "closed" });
    const create = (tag, text = "") => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const style = create("style", `
      :host { all: initial; position: fixed; top: 12px; right: 12px; z-index: 2147483647;
        max-width: calc(100vw - 24px); color-scheme: light dark; }
      section { box-sizing: border-box; width: min(292px, 100vw - 24px); padding: 8px 12px;
        border: 1px solid #d5e0f2; border-radius: 14px; background: white; color: #122347;
        font: 13px/1.4 "Segoe UI", system-ui, sans-serif; font-variant-numeric: tabular-nums;
        box-shadow: 0 6px 26px #0e234630; }
      section.mini { width: auto; }
      .mini strong { display: none; }
      b { white-space: nowrap; }
      header, footer { display: flex; align-items: center; gap: 8px; }
      header img { width: 24px; height: 24px; flex: none; }
      strong { font-size: 14px; }
      b, button { margin-left: auto; }
      button { font: inherit; font-weight: 650; color: #1056d6; background: none; border: 0;
        cursor: pointer; min-width: 34px; min-height: 34px; padding: 4px; border-radius: 7px; }
      button:hover { background: #edf4ff; }
      button:focus-visible { outline: 2px solid currentColor; }
      header button { margin: 0 -6px 0 0; font-size: 20px; }
      footer { color: #506180; overflow-wrap: anywhere; }
      footer button { white-space: nowrap; }
      button:disabled { opacity: .7; }
      .rail { display: grid; margin: 6px 0; height: 6px; border-radius: 5px; background: #d7e4f8; overflow: hidden; }
      .rail > div { grid-area: 1 / 1; }
      .attempts { background: #85afff; }
      .fill { height: 100%; background: #1056d6; border-radius: inherit; }
      @media (prefers-reduced-motion: no-preference) { .fill { transition: width .32s ease; } }
      @media (prefers-color-scheme: dark) {
        section { background: #101827; border-color: #425a7d; color: #f3f7ff; }
        footer { color: #b6c5dc; }
        .rail, button:hover { background: #253957; }
        .attempts { background: #486da5; }
        .fill { background: #91bbff; }
        button { color: #91bbff; }
      }
      @media (pointer: coarse) { button { min-width: 44px; min-height: 44px; } }
    `);
    const panel = create("section");
    panel.setAttribute("aria-label", "PAYBACK Coupons");
    const header = create("header");
    const logo = create("img");
    logo.src = browser.runtime.getURL("icons/icon-48.png");
    logo.alt = "";
    const title = create("strong");
    title.setAttribute("role", "status");
    const counter = create("b");
    const toggle = create("button");
    const body = create("div");
    const track = create("div");
    track.className = "rail";
    const fill = create("div");
    fill.className = "fill";
    const attempts = create("div");
    attempts.className = "attempts";
    track.append(attempts, fill);
    const footer = create("footer");
    const message = create("span");
    const stop = create("button", "Stoppen");
    stop.addEventListener("click", () => {
      stop.disabled = true;
      stop.textContent = "Stoppe …";
      requestStop();
    });
    function updateCounter() {
      const target = state.retryTarget ?? state.activationTarget;
      if (showClicks() && target) {
        counter.textContent = `${state.clicked} / ${target}` + (body.hidden ? " Klicks" : "");
      } else {
        counter.textContent = body.hidden && !state.activationTarget ? "Suche …" : `${state.progress} %`;
      }
      attempts.style.width = showClicks() && state.activationTarget && state.retryTarget === null
        ? `${100 * state.clicked / state.activationTarget}%` : "0%";
    }
    function collapse(mini) {
      body.hidden = mini;
      updateCounter();
      panel.className = mini ? "mini" : "";
      toggle.textContent = mini ? "+" : "−";
      toggle.setAttribute("aria-label", mini ? "Fortschritt anzeigen" : "Fortschritt minimieren");
      toggle.setAttribute("aria-expanded", String(!mini));
    }
    collapse(false);
    toggle.addEventListener("click", () => collapse(!body.hidden));
    header.append(logo, title, counter, toggle);
    footer.append(message, stop);
    body.append(track, footer);
    panel.append(header, body);
    root.append(style, panel);
    document.documentElement.append(host);
    return { title, updateCounter, fill, message, stop, collapse };
  }

  function renderOverlay() {
    if (state.phase === "idle") return;
    if (!host || !document.contains(host)) view = build();
    const busy = ["scanning", "running"].includes(state.phase);
    if (view.startedAt !== state.startedAt) {
      view.startedAt = state.startedAt;
      view.stop.disabled = false;
      view.stop.textContent = "Stoppen";
    }
    if (!busy) view.collapse(false);
    const title = busy ? (showClicks() ? "Angeklickt" : "Coupons suchen")
      : state.phase === "error" ? "Prüfung unvollständig"
      : state.phase === "cancelled" ? "Gestoppt"
      : state.codeEntryRequired ? "Code-Eingabe offen" : "Fertig";
    if (view.title.textContent !== title) view.title.textContent = title;
    view.updateCounter();
    view.fill.style.width = `${state.progress}%`;
    view.stop.hidden = !busy;
    const eta = state.etaSeconds;
    const counts = state.activationTarget ? `${state.activated} von ${state.activationTarget} bestätigt` : "Suche läuft …";
    view.message.textContent = busy ? counts + (eta > 0 ? ` · ca. ${eta} Sek.` : "") : state.message;
  }

  return { renderOverlay, dismissLater };
};
