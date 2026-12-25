/** What a field fires as it is edited: input as it changes, change once it is done. */
export const EDITS = ["input", "change"];
export const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));

const handMade = new WeakSet();
/** Fires an edit that the user made through the kit: an arrow key, a drag on a number box. */
export function fireUsers(el, type) {
  const ev = new Event(type, { bubbles: true });
  handMade.add(ev);
  el.dispatchEvent(ev);
}
export const isUsers = ev => ev.isTrusted || handMade.has(ev);
