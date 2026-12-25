import { escapeHtml } from "./text.js";

const EDGE = 4;   // px kept between the menu and the window's edge

/** The menu itself: one open at a time. items: [{ info, label } | { label, icon, disabled, action }]. */
export function createPopup({ P, c, i18n }) {
  const className = c("field-menu");
  // The open menu's document listeners; a menu that closes by a choice drops them too, or they would close the next menu.
  let listeners = null, opener = null;

  function close() {
    document.querySelectorAll(`.${className}`).forEach(menu => menu.remove());
    listeners?.abort();
    listeners = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  function itemHtml(item, i) {
    if (item.info) return `<div class="${c("menu-info")}">${escapeHtml(item.label)}</div>`;
    return `<button type="button" role="menuitem" data-i="${i}"${item.disabled ? " disabled" : ""}><i class="${item.icon ?? "fa-solid fa-angle-right"}"></i>${escapeHtml(item.label)}</button>`;
  }

  async function run(item) {
    close();
    try { await item.action(); }
    catch (err) {
      console.error(`${P} | panel menu`, err);
      if (i18n.menuError) globalThis.ui?.notifications?.error(i18n.menuError);
    }
  }

  function place(menu, x, y) {
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(EDGE, Math.min(x, innerWidth - width - EDGE))}px`;
    menu.style.top = `${Math.max(EDGE, Math.min(y, innerHeight - height - EDGE))}px`;
  }

  function onKey(ev, buttons) {
    const at = buttons.indexOf(document.activeElement), last = buttons.length - 1;
    const moves = { ArrowDown: at >= last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1, Home: 0, End: last };
    const closes = ev.key === "Escape" || ev.key === "Tab";
    if (!closes && !(ev.key in moves)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (closes) close(); else buttons[moves[ev.key]]?.focus();
  }

  function open(x, y, items) {
    close();
    const focused = document.activeElement;
    const menu = Object.assign(document.createElement("nav"), { className, innerHTML: items.map(itemHtml).join("") });
    menu.setAttribute("role", "menu");
    document.body.append(menu);
    place(menu, x, y);
    menu.addEventListener("click", ev => {
      const button = ev.target.closest("button[data-i]");
      if (button && !button.disabled) run(items[Number(button.dataset.i)]);
    });
    opener = focused === document.body ? null : focused;
    const buttons = [...menu.querySelectorAll("button:not([disabled])")];
    buttons[0]?.focus({ preventScroll: true });
    listenOutside(menu, buttons);
    return menu;
  }

  function listenOutside(menu, buttons) {
    const watch = listeners = new AbortController(), options = { capture: true, signal: watch.signal };
    const away = ev => { if (!menu.contains(ev.target)) { opener = null; close(); } };
    // After this event: the click that opened the menu would close it.
    setTimeout(() => {
      document.addEventListener("pointerdown", away, options);
      document.addEventListener("keydown", ev => onKey(ev, buttons), options);
    });
  }

  return { open, close };
}
