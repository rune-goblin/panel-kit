import { escapeAttr as attr, escapeHtml as esc } from "./text.js";

/** The preview window's markup. */
export function createWindowHtml({ P, c, def, say, icon, attempt }) {
  const { views = [] } = def;
  const labelOf = ctl => attempt(" label", () => String(def.label?.(ctl) ?? ctl.doc?.name ?? ctl.doc?.id ?? ""), "");
  const named = (label, hint) => `${label ? "" : ` aria-label="${attr(hint)}"`}${hint ? ` data-tooltip="${attr(hint)}"` : ""}`;
  /** spec: { label, hint, icon }. pressed: a boolean for a switch. */
  function button(id, { label = "", hint = "", icon: iconClass }, { pressed, hidden = false } = {}) {
    const state = `${pressed === undefined ? "" : ` aria-pressed="${pressed}"`}${named(label, hint)}${hidden ? " hidden" : ""}`;
    return `<button type="button" data-${P}-pv="${attr(id)}"${state}>${icon(iconClass)}${esc(label)}</button>`;
  }

  function viewHtml(spec, view) {
    const value = view[spec.id];
    if (!spec.options) return button(`view:${spec.id}`, spec, { pressed: !!value });
    const options = spec.options.map(option => button(`view:${spec.id}:${option.value}`, option, { pressed: String(value) === String(option.value) }));
    return `<span class="${c("pv-seg")}" role="group"${spec.label ? ` aria-label="${attr(spec.label)}"` : ""}>${options.join("")}</span>`;
  }

  function barHtml({ ctl, view, pinned }) {
    const tools = (def.toolbar ?? []).map(spec => button(spec.id, spec)).join("");
    const switches = views.map(spec => viewHtml(spec, view)).join("");
    return `<div class="${c("pv-bar")}">
        ${tools}${button("play", { label: say("play"), hint: say("playHint"), icon: "fa-solid fa-film" }, { pressed: ctl.playing, hidden: true })}
        ${switches ? `<span class="${c("pv-sep")}"></span>${switches}` : ""}
        <span class="${c("pv-follow")}">${esc(say(pinned ? "pinned" : "following", { name: labelOf(ctl) }))}</span>
        ${button("pin", { hint: say(pinned ? "unpin" : "pin"), icon: "fa-solid fa-thumbtack" }, { pressed: pinned })}
      </div>`;
  }

  const cardHtml = () => `<div class="${c("pv-cardcol")}">
          <div class="${c("pv-area")}"><div class="${c("pv-stage")}"><canvas class="${c("pv-canvas")}" tabindex="0" role="img" aria-label="${attr(say("cardLabel"))}"></canvas><svg class="${c("pv-dims")}" aria-hidden="true"></svg><div class="${c("pv-chip")}" hidden></div></div><p class="${c("pv-note")}" hidden></p></div>
          <p class="${c("pv-line")}"><span class="${c("pv-tip")}">${esc(say("tip"))}</span><span class="${c("pv-readout")}"></span><span class="${c("pv-size")}"></span></p>
        </div>`;

  function bodyHtml(ctl, panelWidth) {
    const panel = attempt(" panel", () => String(def.panel?.(ctl) ?? ""), "");
    if (!panel) return `<div class="${c("pv-body")} ${c("pv-solo")}">${cardHtml()}</div>`;
    return `<div class="${c("pv-body")}" style="--${P}-pv-panel-w: ${panelWidth}px">
        ${cardHtml()}
        <div class="${c("pv-split")}" role="separator" aria-orientation="vertical" tabindex="0" data-tooltip="${attr(say("split"))}"></div><div class="${c("section")} ${c("pv-panel")}" data-${P}-key="pv:panel">${panel}</div>
      </div>`;
  }

  const emptyHtml = () => `<div class="${c("pv-empty")}">${icon(def.emptyIcon ?? "fa-regular fa-square fa-2x")}<p>${esc(say("empty"))}</p><p class="${c("pv-tip")}">${esc(say("emptyHint"))}</p></div>`;

  /** The window's content for its controller (or the empty state). */
  return function content({ ctl, view, pinned }, panelWidth) {
    const innerHTML = ctl?.alive ? `${barHtml({ ctl, view, pinned })}${bodyHtml(ctl, panelWidth)}` : emptyHtml();
    return Object.assign(document.createElement("div"), { className: c("pv"), innerHTML });
  };
}
