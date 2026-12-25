/** @typedef {Record<string, any>} Tree */

/** @param {unknown} v @returns {v is Tree} */
export const isPlain = v => !!v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

/** @param {unknown} tree @param {string} path @returns {any} */
export const getPath = (tree, path) => path.split(".").reduce((at, key) => (/** @type {any} */ (at))?.[key], tree);

/** @param {Tree} tree @param {string} path @param {unknown} value */
export function setPath(tree, path, value) {
  const keys = path.split("."), last = /** @type {string} */ (keys.pop());
  let at = tree;
  for (const key of keys) at = at[key] !== null && typeof at[key] === "object" ? at[key] : (at[key] = {});
  at[last] = value;
}

/** Removes a leaf, and with `prune` every parent that this leaves empty. @param {Tree} tree @param {string} path */
export function deletePath(tree, path, { prune = false } = {}) {
  const cut = path.lastIndexOf("."), parent = cut < 0 ? tree : getPath(tree, path.slice(0, cut));
  if (!parent || typeof parent !== "object") return;
  delete parent[path.slice(cut + 1)];
  if (prune && cut > 0 && !Object.keys(parent).length) deletePath(tree, path.slice(0, cut), { prune });
}

/** Dotted paths to values. Arrays, empty objects and class instances (Foundry's operators) are values. @param {Tree} tree @returns {Tree} */
export function flatten(tree, prefix = "") {
  /** @type {Tree} */
  const out = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix + key;
    if (isPlain(value) && Object.keys(value).length) Object.assign(out, flatten(value, `${path}.`));
    else out[path] = value;
  }
  return out;
}

/** @param {Tree} flat @returns {Tree} */
export function expand(flat) {
  /** @type {Tree} */
  const out = {};
  for (const [path, value] of Object.entries(flat)) setPath(out, path, value);
  return out;
}

/** Whether a change at one path reaches the value at the other. @param {string} a @param {string} b */
export const overlaps = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);

/** @param {unknown} v */
const isBlank = v => v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length);

/** Two values that mean the same: every blank is one blank, and numbers may differ by rounding. @param {any} a @param {any} b @returns {boolean} */
export function same(a, b) {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  if (typeof a === "number" && typeof b === "number") return a === b || Math.abs(a - b) < 1e-9;
  if (typeof a !== "object" || typeof b !== "object") return a === b;
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length && keys.every(key => key in b && same(a[key], b[key]));
}
