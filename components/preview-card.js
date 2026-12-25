import { onResize } from "./observe.js";
import { cardFrame } from "./preview-frames.js";
import { startingView } from "./preview-views.js";
import { escapeAttr as attr, escapeHtml as esc } from "./text.js";

const STACK_BELOW = 380;   // px: narrower, the card goes on top of the rows

/** The view switches as the card has them: `cardDefault`, else as the window starts. */
const viewOf = ({ views = [], card }) => () => ({ ...startingView(views), ...Object.fromEntries(views.filter(view => "cardDefault" in view).map(view => [view.id, view.cardDefault])), snap: !!card?.snap });

/** The card inside a sheet's section. */
export function createCard({ P, c, def, say, icon, attempt, makeStage, controlFor, touchControl, windowTarget, open }) {
  const cardView = viewOf(def);
  const button = (id, iconClass, hint, extra = "") => `<button type="button" class="${c("pv-card-btn")} ${c(`pv-${id}`)}" data-${P}-pv="${attr(id)}" aria-label="${attr(hint)}" data-tooltip="${attr(hint)}"${extra}>${icon(iconClass)}</button>`;
  const buttonsHtml = () => [
    def.popOut === false ? "" : button("popout", "fa-solid fa-up-right-from-square", say("popOut")),
    ...(def.cardButtons ?? []).map(b => button(b.id, b.icon, b.hint ?? b.label ?? b.id)),
    button("play", "fa-solid fa-film", say("playHint"), ' aria-pressed="true" hidden')
  ].join("");
  const sideHtml = (side, grid) => (side ? `<div class="${c("pv-side")}${grid ? ` ${c("grid")}` : ""}">${side}</div>` : "");

  /**
   * The card's markup for a sheet section: the card column (canvas, its bar, tip, note) and, beside it, `side` (the
   * module's own rows, as they are; `sideGrid: true` puts them in a kit grid). Stacks when narrow.
   */
  function cardHtml({ side = "", sideGrid = false, tip, cls = "" } = {}) {
    const words = tip ?? say("cardTip");
    const classes = [c("pv-place"), !side && c("pv-place-solo"), cls].filter(Boolean).join(" ");
    return `<div class="${c("pv-placewrap")}"><div class="${classes}">
      <div class="${c("pv-card")}">
        <div class="${c("pv-cardstage")}"><canvas class="${c("pv-card-canvas")}" tabindex="0" role="img" aria-label="${attr(say("cardLabel"))}"></canvas><svg class="${c("pv-dims")}" aria-hidden="true"></svg><div class="${c("pv-chip")}" hidden></div><p class="${c("pv-card-note")}" hidden></p></div>
        <div class="${c("pv-card-bar")}">${buttonsHtml()}<span class="${c("pv-card-size")}"></span></div>
        ${words ? `<p class="${c("pv-card-tip")}">${esc(words)}</p>` : ""}
      </div>${sideHtml(side, sideGrid)}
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
    const ctl = controlFor(app), signal = ctl.attach(impl);
    followSheet(ctl, signal);
    const cardEl = impl.root?.querySelector(`.${c("pv-card")}`);
    if (cardEl) wireCard(ctl, cardEl, signal);
    touchControl(ctl);
    ctl.notify("bind");
    return ctl;
  }

  /** The sheet's edits: the card redraws and the window follows (any field of the sheet, as typed). */
  function followSheet(ctl, signal) {
    const sheet = ctl.scope, touch = () => touchControl(ctl);
    const onEdit = ev => { if (ctl.root?.contains(ev.target)) ctl.refresh(); else ctl.changed(); };
    for (const type of ["input", "change"]) sheet?.addEventListener(type, onEdit, { signal });
    sheet?.addEventListener("pointerdown", touch, { signal, capture: true });
    sheet?.addEventListener("focusin", touch, { signal });
  }

  function wireCard(ctl, cardEl, signal) {
    const part = name => cardEl.querySelector(`.${c(name)}`);
    const el = { canvas: part("pv-card-canvas"), box: cardEl, svg: part("pv-dims"), chip: part("pv-chip"), size: part("pv-card-size"), note: part("pv-card-note"), play: cardEl.querySelector(`[data-${P}-pv="play"]`) };
    ctl.card = makeStage({
      frame: cardFrame(def.card), el, getCtl: () => ctl, view: cardView,
      // One animated card at a time: the sheet's waits while the window shows its sheet.
      yields: () => windowTarget() === ctl
    });
    stackWhenNarrow(cardEl.closest(`.${c("pv-place")}`), signal);
    cardEl.addEventListener("click", ev => {
      const pressed = ev.target.closest(`[data-${P}-pv]`);
      if (!pressed) return;
      ev.preventDefault();
      press(ctl, pressed.dataset[`${P}Pv`], ev);
    }, { signal });
    ctl.card.request();
  }

  function press(ctl, id, ev) {
    if (id === "popout") { touchControl(ctl); open(ctl); }
    else if (id === "play") ctl.playing = !ctl.playing;
    else attempt("", () => def.cardButtons?.find(spec => spec.id === id)?.run?.(ctl, ev));
  }

  function stackWhenNarrow(place, signal) {
    if (!place) return;
    const wrap = place.parentElement;
    const fit = () => {
      const width = wrap.clientWidth || place.clientWidth;
      if (width > 0) place.classList.toggle(c("pv-narrow"), width < STACK_BELOW);
    };
    fit();
    onResize(wrap, fit, signal);
  }

  return { cardHtml, bind };
}
