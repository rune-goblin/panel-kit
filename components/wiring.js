import { blank, isNum, roundTo } from "../lib/numbers.js";
import { cssName, titleOf } from "./text.js";

export function createWiring(k) {
  const { P, c, weightedOf, valueInForce } = k;
  /** Slider ↔ number box pairs (ui.range): each follows the other; the box's events carry the change. */
  function linkSliders(root) {
    const flag = `_${P}Sliders`;
    if (root[flag]) return;
    root[flag] = true;
    const pair = el => {
      const wrap = el.closest?.(`.${c("slide")}`);
      return wrap ? { slider: wrap.querySelector(`.${c("slider")}`), box: wrap.querySelector(`.${c("slide-num")}`) } : null;
    };
    const relay = ev => {
      const p = pair(ev.target);
      if (!p?.slider || !p.box) return;
      if (ev.target === p.slider) {
        p.box.value = p.slider.value;
        ev.stopPropagation();
        p.box.dispatchEvent(new Event(ev.type, { bubbles: true }));
      } else if (ev.target === p.box && p.box.value !== "") {
        p.slider.value = p.box.value;
      } else if (ev.target === p.box) {
        // Blank: the slider goes to the default if it knows where that is (the
        // row's `rest`, or a placeholder that's a number); otherwise it stays.
        const rest = p.slider.dataset[`${P}Rest`];
        if (isNum(rest)) p.slider.value = rest;
        else if (isNum(p.box.placeholder)) p.slider.value = p.box.placeholder;
      }
    };
    root.addEventListener("input", relay, true);
    root.addEventListener("change", relay, true);
  }

  /**
   * ui.pair's link buttons in root (ui.finish does this): a click toggles it; typing in one box while it's pressed
   * sets the other to the same size, keeping the other's sign, with the same event. Code that sets a field (a preview
   * handle) sets both itself: only the user's own typing is followed.
   */
  function wireLinks(root) {
    for (const btn of root?.querySelectorAll?.(`[data-${P}-link]`) ?? []) {
      if (btn[`_${P}Link`]) continue;
      btn[`_${P}Link`] = true;
      const [nx, ny] = String(btn.dataset[`${P}Link`]).split("|");
      const scope = btn.closest(`.${c("pair")}`) ?? root;
      const find = n => scope.querySelector(`[name="${cssName(n)}"]`);
      btn.addEventListener("click", ev => { ev.preventDefault(); btn.setAttribute("aria-pressed", String(btn.getAttribute("aria-pressed") !== "true")); });
      for (const [a, b] of [[nx, ny], [ny, nx]]) {
        const ea = find(a);
        if (!ea) continue;
        const follow = ev => {
          if (!ev.isTrusted || btn.getAttribute("aria-pressed") !== "true") return;
          const eb = find(b);
          if (!eb || blank(ea.value) || !isNum(ea.value)) return;
          const other = isNum(eb.value) ? Number(eb.value) : isNum(eb.placeholder) ? Number(eb.placeholder) : 1;
          eb.value = String(roundTo(Math.abs(Number(ea.value)) * (other < 0 ? -1 : 1), 1e-6));
          eb.dispatchEvent(new Event(ev.type, { bubbles: true }));
        };
        ea.addEventListener("input", follow);
        ea.addEventListener("change", follow);
      }
    }
  }
  /**
   * Number boxes with step "any": the arrow keys step by data-<p>-step (Shift: ten), a value typed past
   * data-<p>-min / -max is put back inside on change.
   */
  function wireSteps(root) {
    if (!root || root[`_${P}Steps`]) return;
    root[`_${P}Steps`] = true;
    root.addEventListener("keydown", ev => {
      const el = ev.target;
      if ((ev.key !== "ArrowUp" && ev.key !== "ArrowDown") || el?.type !== "number" || !el.matches?.(`[data-${P}-step]`)) return;
      const step = Number(el.dataset[`${P}Step`]) || 1;
      const base = isNum(el.value) ? Number(el.value) : isNum(el.placeholder) ? Number(el.placeholder) : 0;
      ev.preventDefault();
      el.value = String(clampTo(el, roundTo(base + (ev.key === "ArrowUp" ? 1 : -1) * step * (ev.shiftKey ? 10 : 1), 1e-9)));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    root.addEventListener("change", ev => {
      const el = ev.target;
      if (el?.type !== "number" || !isNum(el.value)) return;
      const v = clampTo(el, Number(el.value));
      if (v !== Number(el.value)) { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }
    }, true);
  }
  const clampTo = (el, v) => {
    const lo = el.dataset?.[`${P}Min`], hi = el.dataset?.[`${P}Max`];
    if (isNum(lo)) v = Math.max(Number(lo), v);
    if (isNum(hi)) v = Math.min(Number(hi), v);
    return v;
  };
  /**
   * A signal for a section's listeners on `host`, an element that outlives it (the window). Each redraw makes the
   * section anew under the same key, and wiring it drops the listeners of the one it replaced.
   */
  function sectionSignal(host, kind, section) {
    const watches = host[`_${P}${kind}`] ??= new Map();
    const id = section.dataset[`${P}Key`] ?? section;
    watches.get(id)?.abort();
    const watch = new AbortController();
    watches.set(id, watch);
    return watch.signal;
  }
  /**
   * Rows that only matter while another field is on (data-<p>-needs="<its field's name>"): Swirl size and
   * speed while Swirl isn't 0, Ripple's while Ripple isn't… Dimmed while that field is 0, blank with a 0
   * default, or unticked; still usable.
   */
  function wireNeeds(scope, section) {
    if (!section?.querySelectorAll) return;
    const rows = [...section.querySelectorAll(`[data-${P}-needs]`)];
    const look = scope?.querySelectorAll ? scope : section;
    const signal = sectionSignal(look, "Needs", section);
    if (!rows.length) return;
    const fieldOf = n => look.querySelector(`[name="${cssName(n)}"]`) ?? section.querySelector(`[name="${cssName(n)}"]`);
    const on = el => {
      if (!el) return true;
      if (el.type === "checkbox") return el.checked;
      const v = valueInForce(el) ?? weightedOf(el)?.box.placeholder;
      return !blank(v) && Number(v) !== 0;
    };
    const update = () => { for (const r of rows) dim(r, "needs", !on(fieldOf(r.dataset[`${P}Needs`]))); };
    look.addEventListener("input", update, { signal });
    look.addEventListener("change", update, { signal });
    update();
  }
  const REASONS = Symbol(`${P}Dimmed`);
  /** Dims a row, sub-group or section that has no effect now. Each `reason` is its own, so one lifting leaves the rest. */
  function dim(el, reason, on) {
    if (!el) return;
    const reasons = el[REASONS] ??= new Set();
    if (on) reasons.add(reason); else reasons.delete(reason);
    el.classList.toggle(c("na"), reasons.size > 0);
  }

  let ids = 0;
  /** Ties each row's label to its controls, for a click on the label and for screen readers. */
  function nameControls(section) {
    for (const row of section.querySelectorAll(`.${c("row")}`)) {
      const label = row.querySelector(`:scope > .${c("label")}`);
      const title = titleOf(label), hint = titleOf({ textContent: textOf(label?.querySelector(`.${c("help")}`)?.dataset.tooltip) });
      if (!title) continue;
      const controls = [...row.querySelectorAll('input:not([type="hidden"]):not([hidden]), select, textarea')];
      const main = controls.find(el => el.tabIndex !== -1) ?? controls[0];
      for (const el of controls) {
        const axis = el.previousElementSibling?.matches(`.${c("axis")}`) ? ` ${titleOf(el.previousElementSibling)}` : "";
        if ((el !== main || axis) && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", `${title}${axis}`);
      }
      if (!main) continue;
      main.id ||= `${P}-field-${++ids}`;
      if (label.tagName === "LABEL") label.htmlFor = main.id;
      if (hint) main.setAttribute("aria-description", hint);
    }
    if (section[`_${P}Labels`]) return;
    section[`_${P}Labels`] = true;
    // The (?) sits in the label, whose click would tick the row's box.
    section.addEventListener("click", ev => { if (ev.target.closest?.(`label > .${c("help")}`)) ev.preventDefault(); });
  }
  const textOf = html => { const t = document.createElement("template"); t.innerHTML = html ?? ""; return t.content.textContent; };

  /** A colour without Foundry's picker: its text box and its swatch follow each other. */
  function wireSwatches(root) {
    for (const swatch of root.querySelectorAll(`.${c("swatch")}`)) {
      const text = swatch.previousElementSibling;
      if (!text || swatch[`_${P}Swatch`]) continue;
      swatch[`_${P}Swatch`] = true;
      const follow = () => { const v = text.value || text.placeholder; if (/^#[0-9a-f]{6}$/i.test(v)) swatch.value = v; };
      for (const type of ["input", "change"]) {
        swatch.addEventListener(type, ev => { ev.stopPropagation(); text.value = swatch.value; text.dispatchEvent(new Event(type, { bubbles: true })); });
        text.addEventListener(type, follow);
      }
      follow();
    }
  }
  return { linkSliders, wireLinks, wireSteps, wireNeeds, sectionSignal, dim, nameControls, wireSwatches };
}
