const ALPHA_CUT = 128;          // below this, a pixel counts as see-through
const MAX_HOLE_SHARE = 0.03;    // the largest hole filled, as a share of the image

/**
 * Fills the small enclosed holes in an alpha channel (Uint8Array, w × h), in place, and returns the number of pixels filled.
 * A see-through pixel is in a hole if it can't reach the image's edge through others. A ring's middle is too large to fill.
 */
export function fillHoles(alpha, w, h) {
  const n = w * h, state = new Uint8Array(n);   // 0 unseen, 1 outside, 2 counted
  const stack = new Int32Array(n);
  const clear = i => alpha[i] < ALPHA_CUT;
  let top = 0;
  const push = i => { if (state[i] === 0 && clear(i)) { state[i] = 1; stack[top++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  const spread = mark => {
    while (top) {
      const i = stack[--top], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || state[j] !== 0 || !clear(j)) continue;
        state[j] = mark; stack[top++] = j; if (mark === 2) member.push(j);
      }
    }
  };
  let member = [];
  spread(1);                                     // everything see-through reachable from the edge
  const limit = MAX_HOLE_SHARE * n;
  let filled = 0;
  for (let i = 0; i < n; i++) {
    if (state[i] !== 0 || !clear(i)) continue;
    member = [i]; state[i] = 2; stack[top++] = i;
    spread(2);
    if (member.length <= limit) { for (const j of member) alpha[j] = 255; filled += member.length; }
  }
  return filled;
}
