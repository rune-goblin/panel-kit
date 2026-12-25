/** The card inside a sheet's section. */
export function createCard({ P, c, esc, attr, icon, def, say, cardView, Stage, controlFor, touchControl, pushValues, open }) {
  /**
   * The card's markup for a sheet section: the card column (canvas, its bar, tip, note) and, beside it, `side` (the
   * module's own rows, as they are; `sideGrid: true` puts them in a kit grid). Stacks below `stackBelow` px.
   */
  function cardHtml({ side = "", sideGrid = false, tip, cls = "" } = {}) {
    const btn = (k, ic, hint, extra = "") => `<button type="button" class="${c("pv-card-btn")} ${c(`pv-${k}`)}" data-${P}-pv="${attr(k)}" aria-label="${attr(hint)}" data-tooltip="${attr(hint)}"${extra}>${icon(ic)}</button>`;
    const buttons = [
      def.popOut === false ? "" : btn("popout", "fa-solid fa-up-right-from-square", say("popOut")),
      ...(def.cardButtons ?? []).map(b => btn(b.id, b.icon, b.hint ?? b.label ?? b.id)),
      btn("play", "fa-solid fa-film", say("playHint"), ' aria-pressed="true" hidden')
    ].join("");
    const t = tip ?? say("cardTip") ?? "";
    const sideHtml = side ? (sideGrid ? `<div class="${c("pv-side")} ${c("grid")}">${side}</div>` : `<div class="${c("pv-side")}">${side}</div>`) : "";
    return `<div class="${c("pv-placewrap")}"><div class="${c("pv-place")}${side ? "" : ` ${c("pv-place-solo")}`}${cls ? ` ${cls}` : ""}">
      <div class="${c("pv-card")}">
        <div class="${c("pv-cardstage")}"><canvas class="${c("pv-card-canvas")}" tabindex="0" role="img" aria-label="${attr(say("cardLabel"))}"></canvas><svg class="${c("pv-dims")}" aria-hidden="true"></svg><div class="${c("pv-chip")}" hidden></div><p class="${c("pv-card-note")}" hidden></p></div>
        <div class="${c("pv-card-bar")}">${buttons}<span class="${c("pv-card-size")}"></span></div>
        ${t ? `<p class="${c("pv-card-tip")}">${esc(t)}</p>` : ""}
      </div>${sideHtml}
    </div></div>`;
  }

  /**
   * Bind a sheet's section on every render: `impl` says how to read the sheet. It wires the section's card (if it
   * has one), keeps the controller, and the window follows. Returns the controller.
   * impl: { root (the section: the card is found inside it; while it's on the page the sheet is open), doc?,
   *   name?(key) → field name, field?(key), value?(key), num?(key), defaults?, values?(), reset?(ctl),
   *   live?() (false: edits outside `root` don't redraw), scope? (where fields are looked for; default the window) }
   */
  function bind(app, impl = {}) {
    const ctl = controlFor(app);
    ctl._unbind?.();
    ctl.card?.destroy(); ctl.card = null;
    ctl.impl = impl;
    const ac = new AbortController(), sig = { signal: ac.signal };
    ctl._unbind = () => ac.abort();
    // The sheet's edits: the card redraws and the window follows (any field of the sheet, as typed).
    const win = ctl.scope;
    const onEdit = ev => { if (!ctl.alive) return; pushValues(ctl, !impl.root?.contains?.(ev.target)); };
    win?.addEventListener?.("input", onEdit, sig);
    win?.addEventListener?.("change", onEdit, sig);
    win?.addEventListener?.("pointerdown", () => touchControl(ctl), { ...sig, capture: true });
    win?.addEventListener?.("focusin", () => touchControl(ctl), sig);
    // The card, if the section has one.
    const cardEl = impl.root?.querySelector?.(`.${c("pv-card")}`);
    if (cardEl) {
      const q = s => cardEl.querySelector(s);
      const el = { canvas: q(`.${c("pv-card-canvas")}`), box: cardEl, svg: q(`.${c("pv-dims")}`), chip: q(`.${c("pv-chip")}`), size: q(`.${c("pv-card-size")}`), note: q(`.${c("pv-card-note")}`), play: q(`[data-${P}-pv="play"]`) };
      ctl.card = new Stage({ where: "card", el, getCtl: () => ctl, view: cardView });
      // Narrow: the card on top of the rows (below `card.stackBelow` px, 380), measured here (no container query).
      const place = cardEl.closest(`.${c("pv-place")}`);
      if (place) {
        const below = Number(def.card?.stackBelow) || 380;
        const fit = () => { const w = place.parentElement?.clientWidth || place.clientWidth; if (w > 0) place.classList.toggle(c("pv-narrow"), w < below); };
        fit();
        if (globalThis.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(place.parentElement ?? place); ac.signal.addEventListener("abort", () => ro.disconnect()); }
      }
      cardEl.addEventListener("click", ev => {
        const b = ev.target.closest?.(`[data-${P}-pv]`);
        if (!b || !cardEl.contains(b)) return;
        ev.preventDefault();
        const k = b.dataset[`${P}Pv`];
        if (k === "popout") { touchControl(ctl); open(ctl); }
        else if (k === "play") ctl.playing = !ctl.playing;
        else { const spec = (def.cardButtons ?? []).find(x => x.id === k); try { spec?.run?.(ctl, ev); } catch (err) { console.error(`${P} | preview`, err); } }
      }, sig);
      ctl.card.request();
    }
    touchControl(ctl);
    ctl.notify("bind");
    return ctl;
  }

  return { cardHtml, bind };
}
