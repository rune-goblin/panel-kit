import { escapeAttr, titleOf, words } from "./text.js";

export function createCollapse(k) {
  const { P, c, storeKey, collapsedByDefault } = k;
  const HELP = `<i class="fa-regular fa-circle-question ${c("help")}"></i>`;

  /* ---------- remembered collapse state (per client) ---------- */
  const loadCollapsed = () => { try { return JSON.parse(localStorage.getItem(storeKey) ?? "{}") ?? {}; } catch { return {}; } };
  function saveCollapsed(key, collapsed) {
    try { const all = loadCollapsed(); all[key] = collapsed; localStorage.setItem(storeKey, JSON.stringify(all)); }
    catch { /* storage unavailable: not remembered */ }
  }
  function isCollapsed(key) {
    const all = loadCollapsed();
    return key in all ? !!all[key] : collapsedByDefault.test(key);
  }

  /* ---------- pieces ---------- */
  const refit = app => { try { app.setPosition({ height: "auto" }); } catch { /* window closing */ } };
  /** A (?) icon carrying its own tooltip: tooltips show over the icon only, not the whole label. */
  const helpIcon = text => `<i class="fa-regular fa-circle-question ${c("help")}" data-tooltip="${escapeAttr(words(text))}" aria-hidden="true"></i>`;
  /** A label's (?) icon (made if missing), with the label's own tooltip moved onto it. */
  function helpOf(label) {
    let help = label.querySelector(`:scope > .${c("help")}`);
    if (!help) { label.insertAdjacentHTML("beforeend", HELP); help = label.querySelector(`:scope > .${c("help")}`); }
    if (label.dataset.tooltip !== undefined) {
      if (help.dataset.tooltip === undefined) help.dataset.tooltip = label.dataset.tooltip;
      delete label.dataset.tooltip;
    }
    return help;
  }
  function addHelp(target, text) {
    if (!target || !text) return;
    const help = helpOf(target);
    help.dataset.tooltip = help.dataset.tooltip ? `${help.dataset.tooltip}<br>${text}` : text;
  }
  function addChevron(el) {
    if (el.querySelector(`:scope > .${c("chev")}`)) return;
    const i = document.createElement("i");
    i.className = `fa-solid fa-chevron-down ${c("chev")}`;
    i.setAttribute("role", "button");
    i.setAttribute("aria-label", titleOf(el));
    i.tabIndex = 0;
    i.addEventListener("keydown", ev => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      ev.preventDefault();
      i.click();
    });
    el.prepend(i);
  }

  /**
   * Click `head` to collapse what `getBoxes()` returns (re-queried each time,
   * so parts the app re-renders are found again); remembered under `key`.
   */
  function makeCollapsible(app, head, getBoxes, key) {
    const apply = collapsed => {
      head.classList.toggle(c("collapsed"), collapsed);
      head.querySelector(`:scope > .${c("chev")}`)?.setAttribute("aria-expanded", String(!collapsed));
      for (const box of getBoxes()) box?.classList.toggle(c("collapsed"), collapsed);
    };
    addChevron(head);
    apply(isCollapsed(key));
    if (head.dataset[`${P}Collapse`]) return apply;
    head.dataset[`${P}Collapse`] = key;
    head.addEventListener("click", ev => {
      if (ev.target.closest(`.${c("help")}, input, button, select, a`)) return;
      const collapsed = !isCollapsed(key);
      saveCollapsed(key, collapsed);
      apply(collapsed);
      refit(app);
    });
    return apply;
  }

  return { refit, helpIcon, helpOf, addHelp, addChevron, isCollapsed, saveCollapsed, makeCollapsible };
}
