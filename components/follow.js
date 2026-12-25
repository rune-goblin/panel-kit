import { blank } from "../lib/numbers.js";

export function createFollow(k) {
  const { P, c, sectionSignal, dim, valueInForce } = k;
  /**
   * A sub-group (or section) whose settings another module has taken over:
   * its rows stay visible and usable but dimmed, with an italic note under
   * its title saying who owns them now ("Glass from the Mural section").
   * Not hidden: when the other module hands control back, the rows are right
   * there. note null / "": back to normal.
   */
  function handOver(el, note) {
    if (!el?.classList) return;
    const on = !blank(note);
    el.classList.toggle(c("handed"), on);
    let line = el.querySelector(`:scope > .${c("handed-note")}`);
    if (!on) { line?.remove(); return; }
    if (!line) {
      line = document.createElement("p");
      line.className = c("handed-note");
      const head = el.querySelector(`:scope > .${c("sub-head")}, :scope > legend`);
      if (head) head.after(line); else el.prepend(line);
    }
    line.textContent = note;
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
    const find = typeof select === "function" ? select : typeof select === "string" ? () => root.querySelector(select) : () => select;
    const update = () => {
      const v = String(valueInForce(find()) ?? "");
      for (const el of scope.querySelectorAll(`[data-${P}-types]`)) {
        const off = !el.dataset[`${P}Types`].split(",").map(t => t.trim()).includes(v);
        if (hide) el.hidden = off; else dim(el, "types", off);
      }
    };
    const signal = sectionSignal(root, "Follow", scope);
    const on = ev => { if (ev.target === find()) update(); };
    root.addEventListener("change", on, { signal });
    root.addEventListener("input", on, { signal });
    update();
    return update;
  }

  return { handOver, followSelect };
}
