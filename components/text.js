/** @param {unknown} s */
export const escapeAttr = s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** @type {Record<string, string>} */
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** @param {unknown} s */
export const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ENTITIES[c] ?? c);
/** @param {unknown} text */
export const oneLine = text => String(text ?? "").replace(/\s+/g, " ").trim();
/** @param {Element | null | undefined} el */
export const titleOf = el => oneLine(el?.textContent);
/** @param {string | null | undefined} v */
export const isHex = v => /^#[0-9a-f]{6}$/i.test(v ?? "");
/** @param {string} n */
export const cssName = n => (/** @type {Partial<typeof CSS> | undefined} */ (globalThis.CSS)?.escape ? CSS.escape(n) : n);

class Markup {
  /** @param {unknown} html */
  constructor(html) { this.html = String(html ?? ""); }
}
/** Marks text as markup, so the builders put it in as it is. Every other word they are given is escaped. @param {unknown} html */
export const raw = html => new Markup(html);
/** @param {unknown} v */
export const words = v => (v instanceof Markup ? v.html : escapeHtml(v));
/** @param {string | null | undefined} html */
export function plainText(html) {
  const template = document.createElement("template");
  template.innerHTML = html ?? "";
  return oneLine(template.content.textContent);
}
/** Words for a place that takes no markup, such as an attribute. @param {unknown} v */
export const plainWords = v => (v instanceof Markup ? plainText(v.html) : String(v ?? ""));
/** ` name="value"` for each attribute with a value; true gives the bare name. @param {Record<string, unknown> | null} [attrs] */
export const attrsOf = (attrs = {}) => Object.entries(attrs ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== false)
  .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`)).join("");
