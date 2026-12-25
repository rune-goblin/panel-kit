import { createCard } from "./preview-card.js";
import { createControls } from "./preview-controls.js";
import { createWindowHtml } from "./preview-html.js";
import { createPanel } from "./preview-panel.js";
import { createSplit } from "./preview-split.js";
import { Stage } from "./preview-stage.js";
import { createWindow } from "./preview-window.js";
import { escapeAttr } from "./text.js";

const TEXT = {
  popOut: "Pop out", play: "Play", playHint: "Play the card's motion",
  following: "Following · {name}", pinned: "Pinned · {name}", pin: "Stay on this sheet", unpin: "Follow the sheet used last",
  empty: "No sheet is open.", emptyHint: "Open one and this window follows it.",
  tip: "Drag to move · scroll to scale · Shift + scroll to turn", cardTip: "", cardLabel: "Preview",
  split: "Drag to share the width · double-click: as it was"
};

/** A module's text: a string, or a function of its variables, with {name} filled in. */
function fill(text, vars) {
  const words = typeof text === "function" ? text(vars) : String(text ?? "");
  return words.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
}

/** The preview part of a kit (kit.preview). */
export function createPreview({ P, c, installStyles, ui, menu, dim, fieldValue, showValue }) {
  /** Runs a module's own function: one that throws is reported, and the preview goes on with `otherwise`. */
  const attempt = (what, run, otherwise) => {
    try { return run(); }
    catch (err) { console.error(`${P} | preview${what}`, err); return otherwise; }
  };
  const icon = cls => (cls ? `<i class="${escapeAttr(cls)}" aria-hidden="true"></i>` : "");
  const raf = run => requestAnimationFrame(run), caf = id => cancelAnimationFrame(id);

  function define(def = {}) {
    const text = { ...TEXT, ...def.text }, storeKey = def.storeKey ?? `${P}.preview`;
    const say = (key, vars = {}) => fill(text[key], vars);
    const stageParts = { draw: def.draw, handle: def.handle ?? {}, attempt, c, raf, caf };
    const makeStage = options => new Stage(stageParts, options);
    const { controlFor, activeControl, touchControl, dropControl, onActiveControl } = createControls({ playing: def.playing !== false, fieldValue, showValue, attempt, raf });
    const { open, windowTarget, window } = createWindow({
      P, c, def, say, attempt, storeKey, installStyles, makeStage, activeControl, onActiveControl,
      content: createWindowHtml({ P, c, def, say, icon, attempt }),
      panel: createPanel({ P, c, def, attempt, ui, menu, dim, showValue }),
      split: createSplit({ P, c, def, storeKey })
    });
    const { cardHtml, bind } = createCard({ P, c, def, say, icon, attempt, makeStage, controlFor, touchControl, windowTarget, open });

    return {
      bind, cardHtml, open,
      control: controlFor, touch: touchControl, drop: dropControl, active: activeControl, onActive: onActiveControl,
      /** The open window (or null). */
      window,
      /** The sheet the open window shows (null: closed, minimised or none). */
      target: windowTarget
    };
  }

  return { define };
}
