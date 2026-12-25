import { clamp } from "../lib/numbers.js";
import { store } from "./preview-store.js";

const PANEL_MIN = 220, CARD_MIN = 200, GAPS = 24;   // both sides keep at least this width
const KEY_STEP = 20;
const KEYS = { ArrowLeft: 1, ArrowRight: -1 };

/** The divider between the card and the panel: drag (or arrow keys) to share the width; remembered; double-click resets. */
export function createSplit({ P, c, def, storeKey }) {
  const key = `${storeKey}.panel`;
  /** The panel's width: as the user left the divider, else the module's panelWidth (340). */
  function panelWidth() {
    const { width } = store.get(key);
    return width > 0 ? width : Number(def.panelWidth) || 340;
  }

  function wireSplit(root, stage) {
    const [split, body, panel] = ["pv-split", "pv-body", "pv-panel"].map(name => root.querySelector(`.${c(name)}`));
    const { signal } = stage;
    const show = width => body.style.setProperty(`--${P}-pv-panel-w`, `${width}px`);
    const share = wanted => {
      const width = Math.round(clamp(wanted, PANEL_MIN, Math.max(PANEL_MIN, body.clientWidth - CARD_MIN - GAPS)));
      show(width);
      store.set(key, { width });
      stage.request({ draft: true });
    };
    let drag = null;
    split.addEventListener("pointerdown", ev => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      try { split.setPointerCapture(ev.pointerId); } catch { /* a synthetic event */ }
      const { width } = panel.getBoundingClientRect();
      drag = { x: ev.clientX, width, zoom: (panel.offsetWidth || 1) / (width || 1) };
      split.classList.add(c("pv-split-on"));
    }, { signal });
    split.addEventListener("pointermove", ev => { if (drag) share((drag.width - (ev.clientX - drag.x)) * drag.zoom); }, { signal });
    const end = () => {
      if (!drag) return;
      drag = null;
      split.classList.remove(c("pv-split-on"));
      stage.request();
    };
    for (const type of ["pointerup", "pointercancel"]) split.addEventListener(type, end, { signal });
    split.addEventListener("dblclick", ev => {
      ev.preventDefault();
      store.drop(key);
      show(panelWidth());
      stage.request();
    }, { signal });
    split.addEventListener("keydown", ev => {
      const direction = KEYS[ev.key];
      if (!direction) return;
      ev.preventDefault();
      share(panel.offsetWidth + direction * KEY_STEP * (ev.shiftKey ? 3 : 1));
    }, { signal });
  }

  return { panelWidth, wireSplit };
}
