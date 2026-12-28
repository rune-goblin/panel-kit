import { fieldsNamed } from "../session/fields.js";
import { firstIn, lastIn, partOf } from "./places.js";

/** @import { Store } from "../session/session" */
/** @import { Adapter } from "./window.js" */

const ENDS = [0, 1, 2, 3].map(i => `c.${i}`);

/** A wall's two ends are four numbers of one array, and an update replaces an array whole. @type {Store} */
const ends = {
  read: (document, name) => /** @type {any} */ (document)._source.c[ENDS.indexOf(name)],
  toUpdate: (changes, document) => ({ c: ENDS.map((name, i) => changes[name] ?? /** @type {any} */ (document)._source.c[i]) })
};

/** The block that a kit's compact layout keeps in view, whatever its prefix. It outlasts a redraw of the body. */
const PINNED = '[class$="-pin-top"]';

/** Sections of the releases from before the host. */
const OLD_SECTIONS = {
  "slow-doors.heights": "fieldset.sd-height",
  "slow-doors.door": "fieldset.sd-section:not(.wm-section), fieldset.slow-doors-config-fieldset",
  "wall-murals.mural": "fieldset.wm-mural"
};

/** @param {HTMLElement} root @param {string} name */
const fieldsetWith = (root, name) => fieldsNamed(root, name)[0]?.closest("fieldset") ?? null;

/** @type {Adapter} */
export const wall = {
  kind: "wall",
  documentName: "Wall",
  sheet: "WallConfig",
  places: ["head", "heights", "door", "end", "footer"],
  anchor(root, place, placed) {
    const body = partOf(root, "body");
    if (place === "footer") return firstIn(partOf(root, "footer"));
    if (place === "head") return firstIn(root.querySelector(PINNED)) ?? firstIn(body);
    const after = place === "end" ? null : fieldsetWith(root, place === "heights" ? "door" : "animation.duration");
    return after ? { after } : lastIn(body, placed);
  },
  oldSection(root, { module, id }) {
    if (module === "wall-profile") return fieldsetWith(root, "flags.wall-profile.top");
    const selector = OLD_SECTIONS[/** @type {keyof typeof OLD_SECTIONS} */ (`${module}.${id}`)];
    return selector ? root.querySelector(selector) : null;
  },
  own: {
    schema: { module: "foundry", name: key => key, text: key => key, settings: ENDS.map(key => ({ key, stored: { kind: "number", default: 0 }, store: "ends" })) },
    stores: { ends }
  },
  // Foundry gives a door's duration no maximum.
  ranges: { "animation.duration": { min: 100, max: 5000, curve: { mid: 1000 }, step: 50, free: true } },
  shape: ({ c }) => Object.fromEntries(ENDS.map((name, i) => [name, c[i]]))
};
