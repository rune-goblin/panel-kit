import { blank, isNum } from "../lib/numbers.js";
import { once } from "./once.js";
import { sliderPlace } from "./resting.js";
import { wheelScrolls } from "./scroll.js";
import { watchSlides } from "./slide.js";
import { attrsOf, escapeAttr, words, unitRoom, wordDefault } from "./text.js";
import { elementOf } from "./window.js";

const isWeighted = ({ curve, zeroAt, end, snap, scale }) => !!(curve || end || snap) || zeroAt !== undefined || (isNum(scale) && Number(scale) !== 1);

/**
 * The builders. Labels, hints, units, options and notes are words, and are escaped (kit.raw(html) lets markup through);
 * `control`, `rows` and `body` are markup that other builders made.
 * wireControls(section) and wireWindow(window, section) are what ui.finish wires beyond folding.
 */
export function createUi({ P, c, helpIcon, makeCollapsible, weightedMarkup, dialMarkup, wireControls, wireWindow }) {
  const data = (key, v) => ({ [`data-${P}-${key}`]: blank(v) ? null : v });
  const classes = (...names) => names.filter(Boolean).join(" ");
  const hasElement = tag => !!globalThis.customElements?.get?.(tag);

  const ui = {
    /** A section as an element: a fieldset that folds from its legend. toggle: see ui.legend. Then ui.finish. */
    section(key, title, body, { icon = "", hint = "", toggle = null, cls = "" } = {}) {
      const el = document.createElement("fieldset");
      el.className = classes(c("section"), cls);
      el.dataset[`${P}Key`] = key;
      el.innerHTML = ui.legend(title, { icon, hint, toggle }) + body;
      return el;
    },
    /**
     * A legend with an optional on/off box (toggle: { name, checked, hint }), whose off dims the body. Foundry's sheets
     * submit every named field: give the box the value in force, or saving writes the wrong one.
     */
    legend(title, { icon = "", hint = "", toggle = null } = {}) {
      const box = toggle ? `<input type="checkbox"${attrsOf({ class: c("legend-toggle"), name: toggle.name, checked: !!toggle.checked, "data-tooltip": toggle.hint ? words(toggle.hint) : null, "aria-label": title })}>` : "";
      return `<legend>${icon ? `<i class="${escapeAttr(icon)} ${c("icon")}"></i>` : ""}<span class="${c("legend-title")}">${words(title)}</span>${hint ? helpIcon(hint) : ""}${box}</legend>`;
    },
    grid: rows => `<div class="${c("grid")}">${rows}</div>`,
    /**
     * A sub-group: a title line that folds it, then its grid of rows (grid: false: `rows` as they are). note: muted
     * words on the right. types: "a,b": kit.followSelect dims it, once as a whole, on any other type.
     */
    sub(key, title, rows, { hint = "", note = "", types = "", cls = "", grid = true } = {}) {
      return `<div${attrsOf({ class: classes(c("sub"), cls), ...data("key", key), ...data("types", types) })}>
        <div class="${c("sub-head")}"><span class="${c("sub-title")}">${words(title)}</span>${hint ? helpIcon(hint) : ""}${note ? `<span class="${c("sub-note")}">${words(note)}</span>` : ""}</div>
        ${grid ? ui.grid(rows) : rows}
      </div>`;
    },
    /** types and needs dim the row, as in rows.fields. sub: sits in a little, under the row it tunes. */
    row(label, hint, control, { cls = "", attrs = null, types = "", needs = "", sub = false } = {}) {
      return `<div${attrsOf({ class: classes(c("row"), sub && c("row-sub"), cls), ...data("types", types), ...data("needs", needs), ...attrs })}>
      <label class="${c("label")}">${words(label)}${hint ? helpIcon(hint) : ""}</label>
      ${control}
    </div>`;
    },

    checkbox: (name, checked, { cls = null, attrs = null } = {}) => `<input type="checkbox"${attrsOf({ class: cls, name, checked: !!checked, ...attrs })}>`,
    text: (name, value, { placeholder = null, attrs = null } = {}) => `<input type="text"${attrsOf({ name, value: value ?? "", placeholder, ...attrs })}>`,
    /** options: [[value, words], …]. default: the option that a blank value stands for; it saves as blank. */
    select(name, current, options, { default: dflt } = {}) {
      const isDefault = v => !blank(dflt) && String(v) === String(dflt), saved = v => (isDefault(v) ? "" : String(v ?? ""));
      return `<select${attrsOf({ class: c("span"), name, ...data("default", dflt) })}>${options.map(([v, label]) =>
        `<option${attrsOf({ value: saved(v), "data-stands-for": isDefault(v) ? v : null, selected: saved(current) === saved(v) })}>${words(label)}</option>`).join("")}</select>`;
    },
    /**
     * A number box with its unit inside it. The box itself has no step, min or max: the browser refuses to save a form holding a
     * value off them, silently when it is in a closed tab. The arrow keys step by `step`, and a value past min or max
     * goes back to it. after: markup beside the box (a button).
     */
    number(name, value, { min, max, step, placeholder, unit = "", after = "" } = {}) {
      return `<div${attrsOf({ class: c("field"), style: unitRoom(P, unit) })}>
        <input type="number"${attrsOf({ name, value: value ?? "", step: "any", ...data("min", min), ...data("max", max), ...data("step", step), placeholder, ...wordDefault(P, placeholder) })}>
        ${after && !unit ? "" : `<span class="${c("unit")}">${words(unit)}</span>`}${after}
      </div>`;
    },
    /**
     * Two number boxes on one row, each its own field ([name, value]); blank is the default (its placeholder). link: a button that,
     * while pressed, makes typing in one set the other to the same size, each keeping its sign. It starts pressed when
     * both are equal.
     */
    pair([nameX, valueX], [nameY, valueY], { placeholder = "", min, max, step = 0.05, link = false, linkHint = "", labels = ["X", "Y"] } = {}) {
      const box = (name, v, l) => `<span class="${c("axis")}">${words(l)}</span><input type="number"${attrsOf({ name, value: v ?? "", step: "any", ...data("min", min), ...data("max", max), ...data("step", step), placeholder })}>`;
      const inForce = v => String(blank(v) ? placeholder : v);
      const btn = link ? `<button type="button"${attrsOf({ class: c("link"), ...data("link", `${nameX}|${nameY}`), "aria-pressed": String(inForce(valueX) === inForce(valueY)), "data-tooltip": linkHint ? words(linkHint) : null, "aria-label": linkHint || null })}><i class="fa-solid fa-link"></i></button>` : "";
      return `<div class="${c("pair")}">${box(nameX, valueX, labels[0])}${box(nameY, valueY, labels[1])}${btn}</div>`;
    },
    /**
     * A slider and a number box: { min, max, step, unit } and any of the options below. The box carries the field's name; blank is the default, shown as its placeholder.
     * - A value past min or max goes back to it. free: true leaves it, and the slider pins at its end.
     * - ends: [left, right] words either side of the slider.
     * - rest: the slider's place while the box is blank and the placeholder isn't a number ("Auto").
     * - curve: { mid, symmetric } / zeroAt / end / snap: a weighted slider (kit.weighted).
     * - scale: the box shows the value × scale and the field keeps the value (0–1 shown as 0–100 %). min, max, step,
     *   placeholder and rest are as shown; `value` is the field's.
     */
    range(name, value, opts) {
      const { min, max, step, unit = "", placeholder, ends, rest, free = false } = opts;
      if (isWeighted(opts)) return weightedMarkup(name, value, opts);
      const slideTo = sliderPlace({ value, rest, placeholder }) ?? min;
      const limits = free ? {} : { ...data("min", min), ...data("max", max) };
      const word = i => (ends ? `<span class="${c("end")}">${words(ends[i])}</span>` : "");
      return `<div${attrsOf({ class: classes(c("slide"), ends && c("ends")), style: unitRoom(P, unit) })}>
        ${word(0)}<input type="range"${attrsOf({ class: c("slider"), tabindex: -1, min, max, step, value: slideTo, ...data("for", name), ...data("rest", isNum(rest) ? rest : null) })}>${word(1)}
        <input type="number"${attrsOf({ class: c("slide-num"), name, value: value ?? "", step: "any", ...data("step", step), ...limits, placeholder, ...wordDefault(P, placeholder) })}>
        <span class="${c("unit")}">${words(unit)}</span>
      </div>`;
    },
    /**
     * An angle: an arm on a circle, and a number box that carries the name. min, max (−180 and 180), step (1), unit ("°"),
     * placeholder as for a number. zero: the way the arm points at 0, in degrees clockwise from up. Dragging round the
     * circle turns the arm; Shift snaps to 15°, Alt turns by tenths.
     */
    dial: dialMarkup,
    /** A colour. Blank is `default`, shown in its swatch, or `placeholder` words ("None"). */
    colour(name, value, { default: dflt, placeholder } = {}) {
      const attrs = attrsOf({ name, value: value ?? "", placeholder: placeholder ?? dflt, ...data("default", dflt) });
      if (hasElement("color-picker")) return `<color-picker${attrs}></color-picker>`;
      return `<div class="${c("field")}"><input type="text"${attrs}><input type="color" class="${c("swatch")}" tabindex="-1"></div>`;
    },
    /** A file's path, with Foundry's browser. type: "image", "imagevideo", "audio"… after: markup beside it. */
    file(name, value, { type = "image", placeholder = null, after = "" } = {}) {
      const attrs = attrsOf({ name, type, value: value ?? "", placeholder });
      const field = hasElement("file-picker") ? `<file-picker${attrs}></file-picker>` : ui.text(name, value, { placeholder });
      return after ? `<div class="${c("field")}">${field}${after}</div>` : field;
    },
    /** With no label, the hint names it. */
    button(label, { icon = "", hint = "", cls = "", attrs = null } = {}) {
      return `<button type="button"${attrsOf({ class: cls || null, "data-tooltip": hint ? words(hint) : null, "aria-label": label ? null : hint, ...attrs })}>${icon ? `<i class="${escapeAttr(icon)}"></i>` : ""}${words(label)}</button>`;
    },
    /** A line of buttons, to the right. */
    actions: (...buttons) => `<div class="${c("actions")}">${buttons.join("")}</div>`,
    /** A line of small print. tone: "warning". */
    note(text, { icon = "", tone = "", cls = "", hidden = false } = {}) {
      return `<p${attrsOf({ class: classes(c("note"), tone && c(`note-${tone}`), cls), hidden })}>${icon ? `<i class="${escapeAttr(icon)}"></i>` : ""}${words(text)}</p>`;
    },

    /** Wires a section once it is built, and again whenever it is built anew: folding, sliders, links, dimming, labels. */
    finish(app, section) {
      foldAll(app, section);
      wireToggle(section);
      wireControls(section);
      wheelScrolls(section);
      wireWindow(elementOf(app) ?? section, section);
      watchSlides(elementOf(app) ?? section, app).rest();
    }
  };

  function foldAll(app, section) {
    const parts = [[section, ":scope > legend"], ...[...section.querySelectorAll(`.${c("sub")}`)].map(sub => [sub, `:scope > .${c("sub-head")}`])];
    for (const [box, title] of parts) {
      const head = box.querySelector(title), key = box.dataset[`${P}Key`];
      if (head && key) makeCollapsible(app, head, () => [box], key);
    }
  }
  function wireToggle(section) {
    const toggle = section.querySelector(`:scope > legend > .${c("legend-toggle")}`);
    if (!toggle || !once(toggle, `_${P}Toggle`)) return;
    const sync = () => section.classList.toggle(c("off"), !toggle.checked);
    toggle.addEventListener("change", sync);
    sync();
  }

  return { ui };
}
