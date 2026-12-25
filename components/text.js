export const escapeAttr = s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
export const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const oneLine = text => String(text ?? "").replace(/\s+/g, " ").trim();
export const titleOf = el => oneLine(el?.textContent);
export const isHex = v => /^#[0-9a-f]{6}$/i.test(v ?? "");
export const cssName = n => (globalThis.CSS?.escape ? CSS.escape(n) : n);

class Markup { constructor(html) { this.html = String(html ?? ""); } }
/** Marks text as markup, so the builders put it in as it is. Every other word they are given is escaped. */
export const raw = html => new Markup(html);
export const words = v => (v instanceof Markup ? v.html : escapeHtml(v));
export function plainText(html) {
  const template = document.createElement("template");
  template.innerHTML = html ?? "";
  return oneLine(template.content.textContent);
}
/** Words for a place that takes no markup, such as an attribute. */
export const plainWords = v => (v instanceof Markup ? plainText(v.html) : String(v ?? ""));
/** ` name="value"` for each attribute with a value; true gives the bare name. */
export const attrsOf = (attrs = {}) => Object.entries(attrs ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== false)
  .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`)).join("");
