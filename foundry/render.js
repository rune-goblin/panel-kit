import { fillHoles } from "../lib/holes.js";

export const alive = texture => !!texture && !texture.destroyed && !!texture.baseTexture && !texture.baseTexture.destroyed;

/**
 * `rt` itself, resized where its size differs. PIXI fixes a texture's resolution and type at creation, so a mismatch
 * gets a new texture. `scaleMode` applies at creation only.
 */
export function sizedTarget(rt, width, height, { resolution = 1, type, scaleMode } = {}) {
  if (alive(rt) && madeWith(rt, resolution, type)) {
    if (rt.width !== width || rt.height !== height) rt.resize(width, height);
    return rt;
  }
  dropTarget(rt);
  return PIXI.RenderTexture.create({ width, height, resolution, ...(type === undefined ? {} : { type }), ...(scaleMode === undefined ? {} : { scaleMode }) });
}

const madeWith = (rt, resolution, type) => rt.resolution === resolution && (type === undefined || rt.baseTexture.type === type);

/** Returns null, for the field that held it. */
export function dropTarget(rt) {
  if (rt && !rt.destroyed) rt.destroy(true);
  return null;
}

/** Rebinds the render target bound before `draw`, or the screen when that target was destroyed meanwhile. */
export function restoreTargetAfter(renderer, draw) {
  const system = renderer.renderTexture;
  const was = system.current, source = system.sourceFrame.clone(), destination = system.destinationFrame.clone();
  try { return draw(); }
  finally {
    if (alive(was)) system.bind(was, source, destination);
    else system.bind(null);
  }
}

// Foundry empties and sorts its containers on a refresh, so callers place their parts again each time. Each function moves
// only a misplaced child and returns whether it moved it.

function moveTo(box, child, index) {
  if (child.parent) child.parent.removeChild(child);
  box.addChildAt(child, index(box.children));
  return true;
}

function indexOfSibling(children, sibling) {
  const at = children.indexOf(sibling);
  if (at < 0) throw new Error("the sibling a part is placed by is not in the container");
  return at;
}

export const keepFirst = (box, child) => box.children[0] !== child && moveTo(box, child, () => 0);

export const keepLast = (box, child) => box.children.at(-1) !== child && moveTo(box, child, children => children.length);

export const keepBefore = (box, child, sibling) => {
  const at = indexOfSibling(box.children, sibling);
  return (at === 0 || box.children[at - 1] !== child) && moveTo(box, child, children => indexOfSibling(children, sibling));
};

export const keepAfter = (box, child, sibling) =>
  box.children[indexOfSibling(box.children, sibling) + 1] !== child && moveTo(box, child, children => indexOfSibling(children, sibling) + 1);

const MAX_SIDE = 256;           // a copy's longest side (px)
const copies = new WeakMap();   // base texture -> { texture, sx, sy } | null

/**
 * A token's art for the vision mask, and how much to scale a sprite of it to stand where the original would. The mask is
 * blurred, which widens a see-through spot inside the art (a face's eyes) into a dark hole, so each image gets one copy with
 * its small holes filled. `unreadable(err)` hears of an image whose pixels can't be read; the original stands in for it.
 */
export function revealTexture(texture, unreadable) {
  const base = texture.baseTexture;
  if (!base) return { texture, sx: 1, sy: 1 };
  if (!copies.has(base)) {
    let made = null;
    try { made = makeCopy(texture); }
    catch (err) { unreadable(err); }
    copies.set(base, made);
  }
  return copies.get(base) ?? { texture, sx: 1, sy: 1 };
}

function makeCopy(texture) {
  const src = texture.baseTexture.resource?.source;
  if (!src) return null;
  if (src instanceof HTMLVideoElement) return null;   // video: as it is
  const f = texture.frame ?? { x: 0, y: 0, width: texture.width, height: texture.height };
  if (!(f.width > 0 && f.height > 0)) return null;
  const k = Math.min(1, MAX_SIDE / Math.max(f.width, f.height));
  const w = Math.max(1, Math.round(f.width * k)), h = Math.max(1, Math.round(f.height * k));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(src, f.x, f.y, f.width, f.height, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h), px = img.data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
  if (!fillHoles(alpha, w, h)) return null;      // nothing to fill: the original
  for (let i = 0; i < alpha.length; i++) px[i * 4 + 3] = alpha[i];
  ctx.putImageData(img, 0, 0);
  return { texture: PIXI.Texture.from(c), sx: texture.width / w, sy: texture.height / h };
}
