/** What a field fires as it is edited: input as it changes, change once it is done. */
export const EDITS = ["input", "change"];
export const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
