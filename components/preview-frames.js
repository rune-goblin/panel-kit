const LEAST = 24;        // an area smaller than this isn't laid out yet
// The longest side the window's card is drawn at (px), at rest and while something moves.
const FULL_MAX = 640, DRAFT_MAX = 320;

/**
 * The two places a card is drawn. measure(box, draft): what to draw at (canvas pixels, how many of them make a display
 * pixel, and the room left round the card), or null before it is laid out. onScreen: display pixels per canvas pixel.
 * sizeOf: what a redraw depends on. drafts: whether a slow drawing gets a smaller one while something moves.
 */
export const windowFrame = {
  where: "window",
  drafts: true,
  sizeOf: box => `${box.clientWidth} × ${box.clientHeight}`,
  /** The drawing is scaled up to the area. */
  onScreen: (box, width, scale) => 1 / scale,
  measure(box, draft) {
    const { clientWidth: width, clientHeight: height } = box;
    if (Math.min(width, height) < LEAST) return null;
    const scale = Math.min(1, (draft ? DRAFT_MAX : FULL_MAX) / Math.max(width, height));
    const drawn = side => Math.max(LEAST, Math.floor(side * scale));
    const frame = Math.round(Math.max(40, Math.min(width, height) * 0.08) * scale);
    return { width: drawn(width), height: drawn(height), scale, display: { width, height }, frame, draft };
  }
};

/** card: the module's { width, height, frame }. */
export const cardFrame = ({ width, height = 320, frame = 12 } = {}) => ({
  where: "card",
  drafts: false,
  // Its height follows its drawing, so a redraw for a new height would loop.
  sizeOf: box => box.clientWidth,
  /** The drawing keeps its size, narrowed to fit. */
  onScreen: (box, width) => Math.min(1, box.clientWidth / width),
  measure(box, draft) {
    if (box.clientWidth < LEAST) return null;
    const drawn = { width: Math.floor(Math.min(box.clientWidth, width || Infinity)), height: Math.floor(height) };
    return { ...drawn, scale: 1, display: drawn, frame: Math.round(frame), draft };
  }
});
