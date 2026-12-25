import { blank, isNum, roundTo } from "../lib/numbers.js";

export function createRows(k) {
  const { c, ui, i18n } = k;
  const defaultChoice = i18n.defaultChoice ?? (word => `Default (${word})`);

  /** The control for each kind of field description; the first whose key the description has. */
  const KINDS = {
    /** With a default, the first choice is blank and names it, so a field left alone follows the default. */
    options(f, { name, value, word }) {
      const wordOf = o => word(`${f.key}_${o}`), choices = f.options.map(o => [o, wordOf(o)]);
      if (blank(f.default)) return ui.select(name(f.key), value(f.key), choices);
      return ui.select(name(f.key), value(f.key), [["", defaultChoice(wordOf(f.default))], ...choices], { default: f.default });
    },
    pair(f, { name, value, word }) {
      const [x, y] = f.pair;
      return ui.pair(name(x), name(y), value(x), value(y), { placeholder: f.default, min: f.min, max: f.max, step: f.step, link: !!f.link, linkHint: f.link ? word(`${f.key}Link`) : "" });
    },
    colour: (f, { name, value }) => ui.colour(name(f.key), value(f.key), { default: f.default, placeholder: f.placeholder }),
    tick: (f, { name, value }) => ui.checkbox(name(f.key), blank(value(f.key)) ? f.default : value(f.key)),
    file: (f, { name, value }) => ui.file(name(f.key), value(f.key), { type: f.file === true ? "image" : f.file, placeholder: f.placeholder })
  };

  function slider(f, { name, value, word }) {
    const factor = f.scale ?? 1, shown = v => (isNum(v) ? roundTo(Number(v) * factor, 1e-9) : v);
    const opts = { free: !!f.free, scale: f.scale };
    if (f.mid || f.symmetric) opts.curve = { mid: shown(f.mid), symmetric: !!f.symmetric };
    if (f.none) opts.end = { at: "max", value: null, label: word(`${f.key}_none`) };
    else opts.placeholder = shown(f.default);
    return ui.range(name(f.key), value(f.key), shown(f.min), shown(f.max), shown(f.step), f.unit, opts);
  }

  /**
   * rows.fields(name, values, fields, opts): one row per field description. The module owns the content: which fields,
   * their options, ranges, defaults and words.
   * - name: a field-name prefix ("flags.penumbra.gobo.") or k => the field's name.
   * - values: the saved values by key. A blank one shows the default and saves as blank, so it follows a later default.
   * - fields: in the order shown. Each has `key` and one of:
   *     { options: [value, …], default }     a select, worded text("<key>_<value>")
   *     { min, max, step, unit, default, mid, symmetric, scale, none, free }   a slider and box (ui.range). mid: a
   *       weighted curve; scale: shown × this; none: the far right is blank, worded text("<key>_none"), so `default`
   *       has no use; free: takes values past min and max. They combine; every number is the field's own, before scale
   *     { pair: [keyX, keyY], min, max, step, default, link }     two number boxes; link words: text("<key>Link")
   *     { colour: true, default, placeholder }
   *     { tick: true, default }              a checkbox. It has no blank, so it saves what it shows
   *     { file: true or a type, placeholder }
   *   and optionally `needs` (another field's key: this row sits in, and dims while that one is 0), `types` ("a,b":
   *   dimmed by kit.followSelect on any other) and `cls`.
   * - text: k => the word for "<key>", "<key>Hint", "<key>_<option>". A key with no word shows as itself; a hint with
   *   none is left out.
   * - hints: false for no (?); group: the rows' class is <p>-<group>-<key>.
   */
  function fields(name, values = {}, list = [], { text = null, hints = true, group = "field" } = {}) {
    const keys = new Set(list.map(f => f.key));
    const at = {
      name: typeof name === "function" ? name : key => `${name ?? ""}${key}`,
      value: key => values?.[key] ?? "",
      word: key => { const t = text?.(key); return blank(t) ? key : t; }
    };
    return list.map(f => {
      const kind = Object.keys(KINDS).find(key => f[key]);
      const needs = f.needs && keys.has(f.needs) ? at.name(f.needs) : "";
      return ui.row(at.word(f.key), hints ? text?.(`${f.key}Hint`) : "", (KINDS[kind] ?? slider)(f, at),
        { cls: [c(`${group}-${f.key}`), f.cls].filter(Boolean).join(" "), types: f.types, needs, sub: !!f.needs });
    }).join("");
  }

  return { rows: { fields } };
}
