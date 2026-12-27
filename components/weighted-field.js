import { blank, isNum, roundTo, stepNear, withinLimits } from "../lib/numbers.js";
import { SliderTravel } from "../lib/travel.js";
import { fire } from "./events.js";
import { arrowSteps } from "./keys.js";
import { sliderPlace } from "./resting.js";
import { scrub } from "./scrub.js";

const endOf = end => (end ? { at: end.at === "max" ? "max" : "min", value: end.value ?? null, label: end.label ?? "" } : null);

/** A field with its weighted slider and box. The box and slider work in shown units; the field keeps shown ÷ scale. */
export class WeightedField {
  #busy = false;

  constructor({ input, slider, box, options }) {
    Object.assign(this, { input, slider, box, options });
    this.end = endOf(options.end);
    this.factor = isNum(options.scale) ? Number(options.scale) || 1 : 1;
    this.min = Number(options.min ?? (input.min || 0));
    this.max = Number(options.max ?? (input.max || 100));
    this.#prepare();
    if (!blank(options.placeholder)) this.#keepDefault(options.placeholder);
    this.#listen();
    this.setRange();
  }

  /** A new range; the slider moves to match. */
  setRange(min, max) {
    if (isNum(min)) this.min = Number(min);
    if (isNum(max)) this.max = Number(max);
    this.travel = new SliderTravel({ ...this.options, end: this.end, min: this.min, max: this.max });
    this.refresh();
  }

  /** What a blank field stands for, in shown units (null: nothing). The slider moves to it. */
  setDefault(v) {
    this.#keepDefault(v);
    this.refresh();
  }
  /** The named field carries it in its own units, where any reader of a plain field finds one. */
  #keepDefault(given) {
    const v = this.end && blank(this.end.value) ? null : given;   // blank already means that end
    this.default = v;
    for (const [el, text] of [[this.box, v], [this.input, isNum(v) ? roundTo(Number(v) / this.factor, 1e-9) : v]]) {
      if (blank(v)) el.removeAttribute("placeholder"); else el.setAttribute("placeholder", text);
    }
  }

  /** Shows the field's value. */
  refresh() {
    const v = this.#shown();
    const p = this.travel.position(v) ?? (blank(v) ? this.#restPosition() : null);
    if (p !== null) this.slider.value = String(p);
    if (this.input.ownerDocument.activeElement !== this.box) this.box.value = this.#format(v);
    this.#say(v);
  }

  #prepare() {
    const { input, slider, box, end, options } = this;
    Object.assign(slider, { min: "0", max: "1", step: "0.001", tabIndex: -1 });   // Tab goes box to box
    // Off-step or past-the-end values must not stop the form saving.
    if (input.type === "number") { input.step = "any"; input.removeAttribute("min"); input.removeAttribute("max"); }
    if (end?.label.length > 4) box.classList.add(options.wideClass);
  }

  #listen() {
    const { input, slider, box } = this;
    slider.addEventListener("input", () => {
      const v = this.travel.valueAt(Number(slider.value));
      box.value = this.#format(v);
      this.#write(v);
      this.#say(v);
    });
    slider.addEventListener("change", () => this.#fire("change"));
    box.addEventListener("focus", () => box.select());
    box.addEventListener("keydown", ev => this.#step(ev));
    box.addEventListener("pointerdown", ev => this.#drag(ev));
    box.addEventListener("change", () => this.#commit(this.#parse(box.value)));
    input.addEventListener("input", () => this.#follow());
    input.addEventListener("change", () => this.#hold());
  }

  #step(ev) {
    const steps = arrowSteps(ev);
    if (!steps) return;
    ev.preventDefault();
    this.#commit(roundTo(this.#start() + steps * this.#stepSize(), 1e-9));
    this.box.select();
  }
  #drag(ev) {
    const from = this.#start();
    scrub(ev, this.box, {
      from, step: stepNear(from, this.#stepSize()), hold: v => Number(this.#limit(v)),
      input: v => { this.#write(v); this.refresh(); },
      change: () => this.#fire("change")
    });
  }
  #start() {
    const v = this.#parse(this.box.value);
    if (this.end && !isNum(v) && this.travel.isEnd(v)) return this[this.end.at];
    return Number([v, this.default].find(isNum) ?? this.min);
  }
  #stepSize() { return Number(isNum(this.options.step) ? this.options.step : this.travel.first); }

  /** undefined: a word that is no value, so the box goes back to what the field holds. */
  #commit(v) {
    if (v !== undefined) { this.#write(v); this.#fire("change"); }
    this.box.value = this.#format(this.#shown());
    this.refresh();
  }

  #follow() { if (!this.#busy) this.refresh(); }

  /** A value set from code is held to the limits, as a typed one is. */
  #hold() {
    const v = this.#shown();
    if (!this.#busy && isNum(v) && Number(this.#limit(v)) !== Number(v)) this.#write(v);
    this.#follow();
  }

  #shown() {
    const { value } = this.input;
    return isNum(value) ? roundTo(Number(value) * this.factor, 1e-9) : value;
  }
  #limit(v) { return this.travel.isEnd(v) ? v : withinLimits(v, { min: this.min, max: this.max, free: this.options.free }); }
  #write(given) {
    const v = this.#limit(given);
    this.input.value = blank(v) ? "" : String(roundTo(Number(v) / this.factor, 1e-9));
    this.#fire("input");
  }
  #fire(type) {
    this.#busy = true;
    try { fire(this.input, type); } finally { this.#busy = false; }
  }

  #restPosition() {
    const at = sliderPlace({ rest: this.options.rest, placeholder: this.default });
    return at === undefined ? null : this.travel.position(at);
  }

  #format(v) {
    if (this.travel.isEnd(v)) return this.end.label;
    return blank(v) ? "" : String(roundTo(Number(v), 1e-6));
  }
  #parse(text) {
    const t = text.trim().replace(/\s*%$/, "");
    if (isNum(t)) return Number(t);
    if (this.end) return this.end.value;
    return t === "" ? "" : undefined;
  }
  /** The slider's own 0–1 position means nothing read aloud. A word takes no unit. */
  #say(v) {
    const shown = this.#format(v) || this.box.placeholder, isWord = shown !== "" && !isNum(shown);
    this.box.classList.toggle(this.options.wordClass, isWord);
    this.slider.setAttribute("aria-valuetext", [shown, isWord ? "" : this.options.units].filter(Boolean).join(" "));
  }
}
