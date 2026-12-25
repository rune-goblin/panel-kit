import { blank } from "../lib/numbers.js";
import { EDITS } from "./events.js";
import { cssName } from "./text.js";

const finderOf = (root, select) => {
  if (typeof select === "function") return select;
  return typeof select === "string" ? () => root.querySelector(select) : () => select;
};

/** Rows and sections that have no effect now: dimmed, hidden or handed over. */
export function createFollow({ P, c, valueInForce }) {
  const REASONS = Symbol(`${P}Dimmed`);

  /** Dims a row, sub-group or section that has no effect now. Each `reason` is its own, so one lifting leaves the rest. */
  function dim(el, reason, on) {
    if (!el) return;
    const reasons = el[REASONS] ??= new Set();
    if (on) reasons.add(reason); else reasons.delete(reason);
    el.classList.toggle(c("na"), reasons.size > 0);
  }

  /**
   * Runs `update` on every edit in `host`, an element that outlives the section (the window). Each redraw makes the
   * section anew under the same key, and watching for it drops the listeners of the one it replaced.
   */
  function watchEdits(host, kind, section, update) {
    const watches = host[`_${P}${kind}`] ??= new Map(), id = section.dataset[`${P}Key`] ?? section;
    watches.get(id)?.abort();
    watches.delete(id);
    if (!update) return;
    const watch = new AbortController();
    watches.set(id, watch);
    for (const type of EDITS) host.addEventListener(type, update, { signal: watch.signal });
  }

  function isOn(el) {
    if (!el) return true;
    if (el.type === "checkbox") return el.checked;
    const v = valueInForce(el);
    return !blank(v) && Number(v) !== 0;
  }
  /**
   * Rows that only matter while another field is on (data-<p>-needs="<its field's name>"): Swirl size and
   * speed while Swirl isn't 0, Ripple's while Ripple isn't… Dimmed while that field is 0, blank with a 0
   * default, or unticked; still usable.
   */
  function wireNeeds(host, section) {
    const rows = [...section.querySelectorAll(`[data-${P}-needs]`)];
    const fieldOf = name => host.querySelector(`[name="${cssName(name)}"]`) ?? section.querySelector(`[name="${cssName(name)}"]`);
    const update = () => { for (const row of rows) dim(row, "needs", !isOn(fieldOf(row.dataset[`${P}Needs`]))); };
    watchEdits(host, "Needs", section, rows.length ? update : null);
    update();
  }

  /**
   * Dim (or, hide: true, hide) every [data-<p>-types="a,b"] inside `scope`
   * (sub-groups and rows) unless the select's value is one of its types, and
   * follow the select as it changes (Slow Doors: the door type). select: an
   * element, a selector in root, or a function returning it. Call on every
   * render; returns the update function (call it after other changes).
   */
  function followSelect(root, scope, select, { hide = false } = {}) {
    if (!root || !scope) return () => {};
    const find = finderOf(root, select);
    const update = () => {
      const chosen = String(valueInForce(find()) ?? "");
      for (const el of scope.querySelectorAll(`[data-${P}-types]`)) {
        const off = !el.dataset[`${P}Types`].split(",").map(type => type.trim()).includes(chosen);
        if (hide) el.hidden = off; else dim(el, "types", off);
      }
    };
    watchEdits(root, "Follow", scope, ev => { if (ev.target === find()) update(); });
    update();
    return update;
  }

  /**
   * A sub-group (or section) whose settings another module has taken over:
   * its rows stay visible and usable but dimmed, with an italic note under
   * its title saying who owns them now ("Glass from the Mural section").
   * They stay in view for when the other module hands control back. note null / "": back to normal.
   */
  function handOver(el, note) {
    if (!el) return;
    el.classList.toggle(c("handed"), !blank(note));
    const line = el.querySelector(`:scope > .${c("handed-note")}`);
    if (blank(note)) line?.remove();
    else (line ?? addHandedNote(el)).textContent = note;
  }
  function addHandedNote(el) {
    const line = document.createElement("p"), head = el.querySelector(`:scope > .${c("sub-head")}, :scope > legend`);
    line.className = c("handed-note");
    if (head) head.after(line); else el.prepend(line);
    return line;
  }

  return { dim, wireNeeds, followSelect, handOver };
}
