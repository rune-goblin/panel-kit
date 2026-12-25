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
