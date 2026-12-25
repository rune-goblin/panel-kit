import { createCard } from "./preview-card.js";
import { createControls } from "./preview-controls.js";
import { createStage } from "./preview-stage.js";
import { createWindow } from "./preview-window.js";

const TEXT = {
  popOut: "Pop out", play: "Play", pause: "Pause", playHint: "Play the card's motion",
  following: "Following · {name}", pinned: "Pinned · {name}", pin: "Stay on this sheet", unpin: "Follow the sheet used last",
  empty: "No sheet is open.", emptyHint: "Open one and this window follows it.",
  tip: "Drag to move · scroll to scale · Shift + scroll to turn", cardTip: "", cardLabel: "Preview",
  split: "Drag to share the width · double-click: as it was"
};

/** The preview part of a kit (kit.preview). `kit` is the kit object made by createKit. */
export function createPreview(kit) {
  const P = kit.prefix, c = kit.cls, esc = kit.escapeHtml, attr = kit.escapeAttr;
  const raf = fn => (globalThis.requestAnimationFrame ? requestAnimationFrame(fn) : setTimeout(() => fn(performance.now()), 16));
  const caf = id => (globalThis.cancelAnimationFrame ? cancelAnimationFrame(id) : clearTimeout(id));
  const icon = cls => (cls ? `<i class="${attr(cls)}" aria-hidden="true"></i>` : "");

  function define(def = {}) {
    const T = { ...TEXT, ...(def.text ?? {}) };
    const say = (k, vars = {}) => { const t = typeof T[k] === "function" ? T[k](vars) : String(T[k] ?? ""); return t.replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? ""); };
    const storeKey = def.storeKey ?? `${P}.preview`;
    const views = def.views ?? [];
    const viewDefaults = Object.fromEntries(views.map(v => [v.id, v.default ?? (v.options ? v.options[0]?.value : false)]));
    const cardView = () => ({ ...viewDefaults, ...Object.fromEntries(views.filter(v => "cardDefault" in v).map(v => [v.id, v.cardDefault])), snap: !!def.card?.snap });
    const handle = def.handle ?? {};
    const labelOf = ctl => { try { return String(def.label?.(ctl) ?? ctl?.doc?.name ?? ctl?.doc?.id ?? ""); } catch { return ""; } };

    const shared = { P, c, kit, esc, attr, icon, raf, caf, def, handle, say, views, viewDefaults, cardView, labelOf, storeKey };
    const sheets = createControls(shared);
    const { controls, recent, controlFor, activeControl, touchControl, dropControl, onActiveControl } = sheets;
    const { open, windowTarget, window, POS_KEY, VIEW_KEY } = createWindow({ ...shared, ...sheets, getStage: () => Stage });
    const Stage = createStage({ ...shared, windowTarget });
    const { cardHtml, bind } = createCard({ ...shared, ...sheets, Stage, open });

    return {
      bind, cardHtml, open,
      control: controlFor, touch: touchControl, drop: dropControl, active: activeControl, onActive: onActiveControl,
      /** The open window (or null). */
      window,
      /** The sheet the open window shows (null: closed, minimised or none). */
      target: windowTarget,
      _test: { controls, recent, Stage, POS_KEY, VIEW_KEY }
    };
  }

  return { define };
}
