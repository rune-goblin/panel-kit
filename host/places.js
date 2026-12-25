import { SECTION } from "./style.js";

/** @import { Anchor } from "./window.js" */

/** @param {HTMLElement} root @param {string} name @returns {HTMLElement | null} */
export const partOf = (root, name) => root.querySelector(`[data-application-part="${name}"]`);

/** @param {Element} el */
const isOurs = el => el.hasAttribute(SECTION);

/** Above all that Foundry and other modules drew in a part. @param {Element | null} part @returns {Anchor | null} */
export function firstIn(part) {
  const first = [...part?.children ?? []].find(el => !isOurs(el));
  return first ? { before: first } : null;
}

/** Below all of it, and below the sections already placed there. @param {Element | null} part @param {HTMLElement[]} placed @returns {Anchor | null} */
export function lastIn(part, placed) {
  const last = [...part?.children ?? []].findLast(el => !isOurs(el) || placed.includes(/** @type {HTMLElement} */ (el)));
  return last ? { after: last } : null;
}
