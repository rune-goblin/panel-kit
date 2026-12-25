import { snapNear0, weightedScale } from "../lib/scale.js";
import { blank, isNum, roundTo } from "../lib/numbers.js";
import { escapeAttr, escapeHtml } from "./text.js";

export function createWeighted(k) {
  const { P, c } = k;
  const WKEY = Symbol(`${P}Weighted`);
  const snapFns = new Map();   // snap functions of rows built as markup (ui.range), until wired
  let snapIds = 0;

  /** ui.range's weighted row: slider, box (text: it may show a word), the named field (hidden), unit. */
  function weightedMarkup(name, value, { snap, ...cfg }) {
    if (typeof snap === "function") { cfg.snapId = `s${++snapIds}`; snapFns.set(cfg.snapId, snap); }
    else if (snap !== undefined) cfg.snap = snap;
    return `<div class="${c("wslide")}" data-${P}-weighted="${escapeAttr(JSON.stringify(cfg))}">
        <input type="range" class="${c("wslider")}" tabindex="-1" min="0" max="1" step="0.001" value="0">
        <input type="text" inputmode="decimal" class="${c("wbox")}" value="">
        <input type="number" class="${c("wvalue")}" name="${escapeAttr(name)}" value="${blank(value) ? "" : escapeAttr(value)}" step="any" hidden>
        <span class="${c("unit")}">${escapeHtml(cfg.units)}</span>
      </div>`;
  }

  /** Wire the weighted rows ui.range built inside root (ui.finish does this). */
  function wireWeighted(root) {
    for (const wrap of root?.querySelectorAll?.(`[data-${P}-weighted]`) ?? []) {
      const real = wrap.querySelector(`.${c("wvalue")}`);
      if (!real || real[WKEY]) continue;
      let cfg = {};
      try { cfg = JSON.parse(wrap.dataset[`${P}Weighted`] || "{}"); } catch { /* defaults */ }
      if (cfg.snapId) { cfg.snap = snapFns.get(cfg.snapId); snapFns.delete(cfg.snapId); }
      weighted(real, { ...cfg, slider: wrap.querySelector(`.${c("wslider")}`), box: wrap.querySelector(`.${c("wbox")}`) });
    }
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
   * - curve: { mid, below }: the value at halfway; below: the exponent under 0
   *   with zeroAt (1.5). zeroAt: where 0 sits, for a range below 0.
   * - end: { at: "min" | "max", value, label }: that end means "none". The
   *   slider there gives `value` (null: blank); the box shows `label` for it,
   *   and reads blank or any word ("inf", "∞", "none", the label) as it.
   * - snap: a function, "near0" (0.5 / 1 / 5), or a step; else `step`.
   * - placeholder: shown in the box while the field is blank (no `end`);
   *   rest: where the slider sits then (else a numeric placeholder; else it stays).
   * - units: text after the box (kit.weighted).
   * - scale: the box and slider show the value × scale; the field keeps the
   *   value (min, max, step, end, placeholder, rest are in shown units).
   * Returns a handle: { slider, box, input, setRange(min, max), refresh() };
   * kit.weightedOf(input) finds it later. Saving (and throttling saves while
   * dragging) stays with the module, on the field's own events.
   */
  function weighted(real, opts = {}) {
    if (!real) return null;
    if (real[WKEY]) return real[WKEY];
    const doc = real.ownerDocument ?? document;
    let { slider, box } = opts;
    if (!slider || !box) {
      slider = doc.createElement("input");
      Object.assign(slider, { type: "range", className: c("wslider") });
      box = doc.createElement("input");
      Object.assign(box, { type: "text", className: c("wbox") });
      box.setAttribute("inputmode", "decimal");
      real.before(slider, box);
      const unit = doc.createElement("span");
      unit.className = `${c("unit")} ${c("wunit")}`;
      unit.textContent = opts.units ?? "";
      real.after(unit);
      real.hidden = true;
      real.parentElement?.classList.add(c("weighted-fields"));
      const group = real.closest(".form-group");
      group?.classList.remove("slim");   // a narrow Foundry row (Elevation) spans like its slider rows
      group?.classList.add(c("weighted-row"));
    }
    slider.min = "0"; slider.max = "1"; slider.step = "0.001";
    slider.tabIndex = -1;   // Tab goes box to box (the slider is for the mouse; the box takes arrows)
    const st = { min: Number(opts.min ?? (real.min || 0)), max: Number(opts.max ?? (real.max || 100)) };
    // The field takes any value (the box does): off-step or past-the-end values must not stop the form saving.
    if (real.type === "number") { real.step = "any"; real.removeAttribute("min"); real.removeAttribute("max"); }
    // scale: the box and slider work in shown units (0–100 %), the field keeps shown ÷ scale (0–1).
    const factor = isNum(opts.scale) && Number(opts.scale) !== 0 ? Number(opts.scale) : 1;
    const shown = raw => (blank(raw) ? "" : isNum(raw) ? roundTo(Number(raw) * factor, 1e-9) : raw);
    const end = opts.end ? { at: opts.end.at === "max" ? "max" : "min", value: opts.end.value ?? null, label: opts.end.label ?? "" } : null;
    if (end?.label && end.label.length > 4) box.classList.add(c("wbox-wide"));
    if (!end && !blank(opts.placeholder)) box.placeholder = String(opts.placeholder);
    const snap = typeof opts.snap === "function" ? opts.snap
      : opts.snap === "near0" ? snapNear0
      : isNum(opts.snap) ? (v => roundTo(v, Number(opts.snap)))
      : isNum(opts.step) ? (v => roundTo(v, Number(opts.step)))
      : (v => roundTo(v, 1e-4));
    // A numeric "none" end (0 = Infinite) keeps a sliver of travel at its end (`zone`); the curve starts one step
    // away from it, so the first real value sits right beside the end instead of a fifth of the way along.
    // The same for a curved slider's low end when its first step would sit more than 4% along (Drift 0 → 0.05 took a
    // fifth of the travel): 0.02 of the travel is the low end itself, the curve starts at the first step.
    const firstStep = opts.snap === "near0" ? 0.5 : isNum(opts.snap) ? Number(opts.snap) : isNum(opts.step) ? Number(opts.step) : 0.01;
    const numericEnd = !!end && !blank(end.value) && isNum(end.value);
    const Z = 0.02;
    let zone = null;   // { at: "min" | "max", value, low } a sliver of travel that gives exactly `value`
    const toCurve = p => (!zone ? p : zone.at === "min" ? (p - Z) / (1 - Z) : p / (1 - Z));
    const fromCurve = q => (!zone ? q : zone.at === "min" ? Z + (1 - Z) * q : (1 - Z) * q);
    // curve.symmetric: from −max to max with 0 in the middle, the same curve each way (Spin, Drift, Swirl).
    const sym = !!opts.curve?.symmetric && st.min < 0 && st.max > 0 && !end && opts.zeroAt === undefined;
    let scale;
    const rebuild = () => {
      if (sym) {
        const hiAbs = Math.max(-st.min, st.max), fs = Math.min(firstStep, hiAbs / 2);
        const mid = isNum(opts.curve?.mid) && opts.curve.mid > fs && opts.curve.mid < hiAbs ? opts.curve.mid : undefined;
        const inner = weightedScale({ min: fs, max: hiAbs, mid, midAt: (0.5 - Z) / (1 - Z) });
        zone = null;
        scale = {
          value: p => { const u = 2 * Math.min(1, Math.max(0, p)) - 1, a = Math.abs(u); return a < Z ? 0 : Math.sign(u) * inner.value((a - Z) / (1 - Z)); },
          position: v => { const a = Math.abs(v); if (a < fs / 2) return 0.5; const q = a <= fs ? 0 : inner.position(Math.min(a, hiAbs)); return 0.5 + 0.5 * Math.sign(v) * (Z + (1 - Z) * q); }
        };
        return;
      }
      const make = () => {
        let lo = st.min, hi = st.max;
        if (zone?.at === "min") lo = Math.max(lo, zone.value + firstStep);
        if (zone?.at === "max") hi = Math.min(hi, zone.value - firstStep);
        const mid = isNum(opts.curve?.mid) && opts.curve.mid > lo && opts.curve.mid < hi ? opts.curve.mid : undefined;
        // `mid` stays at the slider's halfway mark, whatever the sliver takes.
        scale = weightedScale({ min: lo, max: hi, mid, zeroAt: opts.zeroAt, below: opts.curve?.below ?? 1.5, midAt: toCurve(0.5) });
      };
      zone = numericEnd ? { at: end.at, value: Number(end.value), low: false } : null;
      make();
      if (!zone && !end && opts.zeroAt === undefined && isNum(opts.curve?.mid) && scale.position(st.min + firstStep) > 0.04) {
        zone = { at: "min", value: st.min, low: true };
        make();
      }
    };
    const isEnd = v => !!end && (blank(end.value) ? blank(v) : isNum(v) && Number(v) === Number(end.value));
    const format = v => (isEnd(v) ? end.label : blank(v) ? "" : String(roundTo(Number(v), 1e-6)));
    const parse = text => {
      const t = String(text ?? "").trim().replace(/\s*%$/, "");
      if (t === "") return end ? end.value : "";
      if (isNum(t)) return Number(t);
      return end ? end.value : undefined;   // a word: the "none" end; otherwise not a value
    };
    const position = v => {
      if (isEnd(v)) return end.at === "max" ? 1 : 0;
      if (!isNum(v)) return null;
      if (zone?.low && Number(v) <= zone.value + firstStep / 2) return 0;
      const p = fromCurve(scale.position(Number(v)));
      return Number.isFinite(p) ? p : null;
    };
    const valueAt = p => {
      const zw = zone ? Z / 2 : 0;
      if (end && (end.at === "max" ? p >= 1 - zw : p <= zw)) return end.value;   // the end (and half its sliver)
      if (zone?.low && p <= zw) return zone.value;
      const v = snap(scale.value(Math.min(1, Math.max(0, toCurve(p)))));
      // Snapping can round a value near the sliver's value back onto it (0 = Infinite), leaving a dead stretch of
      // travel; off the sliver, the slider always gives the first step away from it at least.
      if (zone && isNum(v) && Math.abs(Number(v) - zone.value) < 1e-9) return roundTo(zone.value + (zone.at === "max" ? -firstStep : firstStep), 1e-9);
      return v;
    };
    const limit = v => (opts.free || isEnd(v) || !isNum(v) ? v : Math.min(st.max, Math.max(st.min, Number(v))));
    let busy = false;
    const fire = type => { busy = true; try { real.dispatchEvent(new Event(type, { bubbles: true })); } finally { busy = false; } };
    const write = (given, commit) => { const v = limit(given); real.value = blank(v) ? "" : String(roundTo(Number(v) / factor, 1e-9)); fire("input"); if (commit) fire("change"); };
    // The slider's own 0-1 position means nothing read aloud.
    const say = v => slider.setAttribute("aria-valuetext", [format(v) || box.placeholder, opts.units].filter(Boolean).join(" "));
    const pull = () => {
      const v = shown(real.value);
      let p = position(v);
      if (p === null && blank(v)) p = !blank(opts.rest) ? position(opts.rest) : isNum(opts.placeholder) ? position(opts.placeholder) : null;
      if (p !== null) slider.value = String(p);
      if (doc.activeElement !== box) box.value = format(v);
      say(v);
    };
    slider.addEventListener("input", () => { const v = valueAt(Number(slider.value)); box.value = format(v); write(v, false); say(v); });
    slider.addEventListener("change", () => fire("change"));
    box.addEventListener("focus", () => box.select?.());
    // Arrow keys on the box (the slider is out of the tab order): a step (Shift: ten), as typed.
    box.addEventListener("keydown", ev => {
      if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
      const cur = parse(box.value);
      const base = isNum(cur) ? Number(cur) : isNum(opts.placeholder) ? Number(opts.placeholder) : st.min;
      const st1 = isNum(opts.step) ? Number(opts.step) : firstStep;
      const v = roundTo(base + (ev.key === "ArrowUp" ? 1 : -1) * st1 * (ev.shiftKey ? 10 : 1), 1e-9);
      ev.preventDefault();
      write(v, true); box.value = format(shown(real.value)); pull(); box.select?.();
    });
    box.addEventListener("change", () => {
      const v = parse(box.value);
      if (v !== undefined) write(v, true);
      box.value = format(shown(real.value));
      pull();
    });
    const follow = () => { if (!busy) pull(); };
    real.addEventListener("input", follow);
    real.addEventListener("change", () => {
      const v = shown(real.value);
      if (!busy && limit(v) !== v && Number(limit(v)) !== Number(v)) write(v, false);
      follow();
    });
    rebuild();
    pull();
    const handle = {
      slider, box, input: real,
      /** A new range (e.g. Door Top follows Door Bottom); the slider moves to match. */
      setRange(min, max) { if (isNum(min)) st.min = Number(min); if (isNum(max)) st.max = Number(max); rebuild(); pull(); },
      /** Show the field's value again (after setting it from code without events). */
      refresh: pull,
      valueAt, position
    };
    real[WKEY] = slider[WKEY] = box[WKEY] = handle;
    return handle;
  }
  const weightedOf = el => el?.[WKEY] ?? null;

  return { weighted, weightedOf, wireWeighted, weightedMarkup };
}
