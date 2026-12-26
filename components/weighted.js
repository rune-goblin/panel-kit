import { blank } from "../lib/numbers.js";
import { attrsOf, escapeAttr, plainWords, unitChars, unitRoom, words } from "./text.js";
import { WeightedField } from "./weighted-field.js";

export function createWeighted({ P, c }) {
  const WKEY = Symbol(`${P}Weighted`);
  const snapFns = new Map();   // snap functions of rows built as markup (ui.range), until wired
  let snapIds = 0;

  /** ui.range's weighted row: slider, box (text: it may show a word), the named field (hidden), unit. */
  function weightedMarkup(name, value, { snap, min, max, step, unit = "", placeholder, rest, curve, zeroAt, end, scale, free = false }) {
    const cfg = { min, max, step, units: plainWords(unit), placeholder, rest, curve, zeroAt, end, scale, free };
    if (typeof snap === "function") { cfg.snapId = `s${++snapIds}`; snapFns.set(cfg.snapId, snap); }
    else if (snap !== undefined) cfg.snap = snap;
    return `<div${attrsOf({ class: c("wslide"), style: unitRoom(P, unit) })} data-${P}-weighted="${escapeAttr(JSON.stringify(cfg))}">
        <input type="range" class="${c("wslider")}" tabindex="-1" min="0" max="1" step="0.001" value="0">
        <input type="text" inputmode="decimal" class="${c("wbox")}" value="">
        <input type="number" class="${c("wvalue")}" name="${escapeAttr(name)}" value="${blank(value) ? "" : escapeAttr(value)}" step="any" hidden>
        <span class="${c("unit")}">${words(unit)}</span>
      </div>`;
  }

  /** Wire the weighted rows ui.range built inside root (ui.finish does this). */
  function wireWeighted(root) {
    for (const wrap of root.querySelectorAll(`[data-${P}-weighted]`)) {
      const real = wrap.querySelector(`.${c("wvalue")}`);
      if (!real || real[WKEY]) continue;
      const cfg = JSON.parse(wrap.dataset[`${P}Weighted`]);
      if (cfg.snapId) { cfg.snap = snapFns.get(cfg.snapId); snapFns.delete(cfg.snapId); }
      weighted(real, { ...cfg, slider: wrap.querySelector(`.${c("wslider")}`), box: wrap.querySelector(`.${c("wbox")}`) });
    }
  }

  /** A slider, box and unit beside a field that has none, which they hide. */
  function placeBeside(real, units = "") {
    const make = (tag, props) => Object.assign(real.ownerDocument.createElement(tag), props);
    const slider = make("input", { type: "range", className: c("wslider") });
    const box = make("input", { type: "text", className: c("wbox") });
    box.setAttribute("inputmode", "decimal");
    real.before(slider, box);
    real.after(make("span", { className: `${c("unit")} ${c("wunit")}`, innerHTML: words(units) }));
    real.hidden = true;
    real.parentElement?.classList.add(c("weighted-fields"));
    real.parentElement?.style.setProperty(`--${P}-unit-ch`, String(unitChars(units)));
    const group = real.closest(".form-group");
    group?.classList.remove("slim");   // a narrow Foundry row (Elevation) spans like its slider rows
    group?.classList.add(c("weighted-row"));
    return { slider, box };
  }

  /**
   * A weighted slider on a field: kit.weighted(input, options) on a field the
   * kit doesn't own (a Foundry row), or built by ui.range(…, { curve, … }).
   * The field stays the one that saves: it's hidden, a slider and a box go
   * beside it, and every change is set on it with input (while dragging) and
   * change (on release, or a typed value) events, as if typed there.
   * Options:
   * - min, max: the slider's ends. A value set past one goes back to it; with
   *   free: true the box takes any value and the slider pins.
   * - curve: { mid, below, symmetric }: the value at halfway; below: the
   *   exponent under 0 with zeroAt (1.5); symmetric: −max to max, 0 in the
   *   middle. zeroAt: where 0 sits, for a range below 0.
   * - end: { at: "min" | "max", value, label }: that end means "none". The
   *   slider there gives `value` (null: blank); the box shows `label` for it,
   *   and reads blank or any word ("inf", "∞", "none", the label) as it.
   * - snap: a function, "near0" (0.5 / 1 / 5), or a step; else `step`.
   * - placeholder: the default a blank field stands for, shown in the box (no use when `end`'s value is blank);
   *   rest: where the slider sits then (else a numeric placeholder; else it stays).
   * - units: text after the box (kit.weighted).
   * - scale: the box and slider show the value × scale; the field keeps the
   *   value (min, max, step, end, placeholder, rest are in shown units).
   * Returns a handle: { slider, box, input, setRange(min, max), setDefault(v), refresh() };
   * kit.weightedOf(input) finds it later. Saving (and throttling saves while
   * dragging) stays with the module, on the field's own events.
   */
  function weighted(real, opts = {}) {
    if (!real) return null;
    if (real[WKEY]) return real[WKEY];
    const { slider, box } = opts.slider && opts.box ? opts : placeBeside(real, opts.units);
    const field = new WeightedField({ input: real, slider, box, options: { ...opts, units: plainWords(opts.units), wideClass: c("wbox-wide"), wordClass: c("wbox-word") } });
    const handle = {
      slider, box, input: real,
      setRange: (min, max) => field.setRange(min, max),
      /** Call it after setting the field from code without events. */
      refresh: () => field.refresh(),
      setDefault: v => field.setDefault(v),
      valueAt: p => field.travel.valueAt(p), position: v => field.travel.position(v)
    };
    real[WKEY] = slider[WKEY] = box[WKEY] = handle;
    return handle;
  }
  const weightedOf = el => el?.[WKEY] ?? null;

  return { weighted, weightedOf, wireWeighted, weightedMarkup };
}
