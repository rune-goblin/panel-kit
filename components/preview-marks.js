const COLOUR = "#5ad1ff";
const EDGE = 10, ARM = 7, ARROW = 9;   // display pixels

/** The space the marks are drawn in: display pixels for a function's marks, else the canvas's. */
function spaceOf(result, { canvas, px, width, height }) {
  if (typeof result.marks === "function") {
    return { width, height, unit: 1, perCanvasPx: px, viewBox: `0 0 ${Math.round(width)} ${Math.round(height)}` };
  }
  const w = result.w ?? canvas.width, h = result.h ?? canvas.height;
  return { width: w, height: h, unit: 1 / px, perCanvasPx: 1, viewBox: `0 0 ${w} ${h}` };
}

const markup = (marks, { px, width, height }) => String((typeof marks === "function" ? marks({ px, W: width, H: height }) : marks) ?? "");

function cross(x, y, { unit }, cls) {
  const d = ARM * unit, line = 1.5 * unit;
  return `<g class="${cls}" stroke="${COLOUR}" stroke-width="${line}" fill="none"><circle cx="${x}" cy="${y}" r="${d * 0.55}" stroke="#000" stroke-width="${line * 2.2}" opacity="0.5"/><circle cx="${x}" cy="${y}" r="${d * 0.55}"/><line x1="${x - d}" y1="${y}" x2="${x + d}" y2="${y}"/><line x1="${x}" y1="${y - d}" x2="${x}" y2="${y + d}"/></g>`;
}

function edgeArrow(x, y, { width, height, unit }, cls) {
  const cx = width / 2, cy = height / 2, dx = x - cx, dy = y - cy, edge = EDGE * unit, size = ARROW * unit;
  const reach = Math.min((cx - edge) / Math.max(Math.abs(dx), 1e-6), (cy - edge) / Math.max(Math.abs(dy), 1e-6));
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  return `<g class="${cls} ${cls}-off" transform="translate(${cx + dx * reach} ${cy + dy * reach}) rotate(${angle})"><path d="M ${size} 0 L ${-size * 0.6} ${-size * 0.7} L ${-size * 0.6} ${size * 0.7} Z" fill="${COLOUR}" stroke="#000" stroke-width="${unit}"/></g>`;
}

/**
 * The image's turning point (draw's `axis`, canvas pixels): a small cross where Spin and Rotation turn it;
 * off the card, an arrow at the card's edge pointing to it.
 */
function axisMark(axis, space, cls) {
  if (!Number.isFinite(axis?.x) || !Number.isFinite(axis?.y)) return "";
  const x = axis.x * space.perCanvasPx, y = axis.y * space.perCanvasPx;
  const inside = x >= 0 && y >= 0 && x <= space.width && y <= space.height;
  return (inside ? cross : edgeArrow)(x, y, space, cls);
}

/** Puts the marks a draw returned over its canvas. shown: { canvas, px (display px per canvas px), width, height }. */
export function showMarks(svg, result, shown, { c, attempt }) {
  const space = spaceOf(result, shown);
  const html = attempt(" marks", () => markup(result.marks, shown), "") + axisMark(result.axis, space, c("pv-axis"));
  svg.setAttribute("width", String(Math.round(shown.width)));
  svg.setAttribute("height", String(Math.round(shown.height)));
  svg.setAttribute("viewBox", space.viewBox);
  if (svg.innerHTML !== html) svg.innerHTML = html;
}
