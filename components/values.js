import { blank, isNum } from "../lib/numbers.js";

export function createValues(k) {
  const { P, c, weightedOf } = k;
  /**
   * A field's value for saving, typed: checkbox → true / false; a multiple
   * select → its values; select → its value (empty: null); text, a
   * <file-picker>, a colour, a textarea or a [data-<p>-text] field → its text
   * (empty: null); number, range, range-picker → a number (empty: null); a
   * hidden field → a number when it reads as one, else its text (empty: null).
   * A scaled slider (ui.range's scale) already keeps the unscaled value.
   */
  function fieldValue(el) {
    if (!el) return undefined;
    const tag = el.tagName;
    if (el.type === "checkbox") return !!el.checked;
    if (tag === "SELECT" && el.multiple) return [...el.selectedOptions].map(o => o.value);
    const raw = el.value;
    if (Array.isArray(raw)) return raw;
    if (raw instanceof Set) return [...raw];
    const text = () => { const t = String(raw ?? "").trim(); return t === "" ? null : t; };
    if (tag === "SELECT") return raw === "" ? null : raw;
    if (tag === "FILE-PICKER" || tag === "COLOR-PICKER" || tag === "TEXTAREA" || el.type === "text" || el.type === "color" || el.matches?.(`[data-${P}-text]`)) return text();
    if (el.type === "number" || el.type === "range" || tag === "RANGE-PICKER") return isNum(raw) ? Number(raw) : null;
    if (el.type === "hidden") return isNum(raw) ? Number(raw) : text();
    return text();
  }

  /** Shows a value in a field, its slider and swatch with it, and tells nobody. */
  function showValue(el, v) {
    const tag = el.tagName.toLowerCase();
    if (el.type === "checkbox") el.checked = !!v;
    else if (tag === "select" && el.multiple) {
      const want = new Set((Array.isArray(v) ? v : []).map(String));
      for (const o of el.options) o.selected = want.has(o.value);
    } else {
      const text = blank(v) ? "" : String(v);
      try { el.value = text; } catch { /* read-only element */ }
      if (tag === "range-picker") for (const i of el.querySelectorAll("input")) i.value = text;
      if (tag === "color-picker") {
        const t = el.querySelector('input[type="text"]'); if (t) t.value = text;
        const col = el.querySelector('input[type="color"]'), shown = text || t?.placeholder;
        if (col && /^#[0-9a-f]{6}$/i.test(shown ?? "")) col.value = shown;
      }
    }
    weightedOf(el)?.refresh();
    const slider = el.closest(`.${c("slide")}`)?.querySelector(`.${c("slider")}`);
    if (slider) slider.value = [el.value, slider.dataset[`${P}Rest`], el.placeholder].find(isNum) ?? slider.value;
    const swatch = el.nextElementSibling, colour = el.value || el.placeholder;
    if (swatch?.matches(`.${c("swatch")}`) && /^#[0-9a-f]{6}$/i.test(colour)) swatch.value = colour;
  }
  /** Sets a field as if typed: showValue, then its input and change events. */
  function setFieldValue(el, v) {
    showValue(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const kindOf = el => (el.type === "checkbox" ? "boolean" : el.tagName === "SELECT" ? "choice" : (el.type === "number" || el.type === "range" || el.tagName === "RANGE-PICKER") ? "number" : "text");

  /** What a field stands for: its value, or while it is blank the default it shows. */
  function valueInForce(el) {
    const v = fieldValue(el);
    if (v !== null) return v;
    const dflt = el?.dataset?.[`${P}Default`] ?? el?.placeholder;
    return blank(dflt) ? null : isNum(dflt) ? Number(dflt) : dflt;
  }

  return { fieldValue, showValue, setFieldValue, kindOf, valueInForce };
}
