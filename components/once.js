/** For wiring that a redraw repeats: true the first time it is asked about an element and a key. */
export function once(el, key) {
  if (el[key]) return false;
  el[key] = true;
  return true;
}
