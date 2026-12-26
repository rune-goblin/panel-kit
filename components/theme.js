import { once } from "./once.js";

/** @type {Set<{ ref: WeakRef<Element>, measure: (el: Element) => void }>} */
const followers = new Set();   // weak, so a closed window can go
/** @type {MutationObserver | null} */
let themes = null;

/**
 * Calls measure(el) now, and on each change of theme while el is on the page: Foundry changes the theme on the body, and leaves
 * an open window as it is. key: measure's own name, for an element drawn again.
 * @param {Element} el @param {string} key @param {(el: Element) => void} measure
 */
export function followTheme(el, key, measure) {
  measure(el);
  if (!once(el, key)) return;
  followers.add({ ref: new WeakRef(el), measure });
  if (themes) return;
  themes = new MutationObserver(() => {
    for (const follower of followers) {
      const followed = follower.ref.deref();
      if (followed?.isConnected) follower.measure(followed);
      else followers.delete(follower);
    }
  });
  themes.observe(el.ownerDocument.body, { attributes: true, attributeFilter: ["class"] });
}
