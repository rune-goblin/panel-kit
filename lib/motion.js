import { clamp, clamp01, isNum } from "./numbers.js";

/**
 * Image motion. The motions Penumbra's gobos and Wall Murals' murals share: Pulse, Spin, Drift (+ Direction), Swirl, Ripple, and
 * Tile (off / repeat / mirror). Each module still decides where an image is read (Penumbra: a gobo's map in its light
 * shader; Murals: a mural's image along its wall) and its own placement (Offset, Scale, Rotation, Fit). This file
 * gives the same maths to both, in two halves:
 *
 * 1. fxMove(look, t, size) (CPU, once per frame): Pulse, Spin and Drift together as one 2D affine map in image
 *    space, the same at every pixel. The module composes it with its own placement and sends the result as its
 *    uniforms, so these three cost nothing per pixel.
 * 2. FX_WARP_GLSL (per pixel): the motions that bend the image, Swirl then Ripple, on q after the module's map and
 *    before tiling, then fxTile. With both at 0, one uniform test skips the warp. fxWarpU / fxWarp are its CPU twin
 *    (tests and the preview card); GPU and CPU agree.
 *    Swirl speed turns the vortex itself: the image inside it goes round, faster towards the middle, for ever,
 *    without winding up. That takes two readings of the image crossfaded (fxWarp2 gives both), so a module reads its
 *    image twice only while Swirl speed is on; fxWarp alone shows the swirl still.
 *
 * Image space `q`: 0–1 across one copy of the image (x along it, y down it), its middle (0.5, 0.5), before tiling.
 * `size = { w, h }`: one copy's size in grid squares, so Drift, Ripple's wavelength and the turns read the same on a
 * 5 ft gobo and a 40 ft wall, and turns keep their shape on an image that isn't square. `t`: seconds on the module's
 * own clock (each client its own; fxTime + phaseOf keep neighbours out of step).
 *
 * The order (each on the result of the one before):
 *   (1) the module's placement, then Pulse (scale about the middle), Spin (turn about it), Drift (slide along the
 *       image's own axes as its Rotation sets them, so Spin doesn't steer it): fxMove, one map;
 *   (2) Swirl (a twist growing towards the whole image's middle: the frame's middle, never each copy's);
 *   (3) Ripple (a wobble of where the image is read, and a shimmer: a light multiplier in its troughs);
 *   (4) Tile: off (outside 0–1 is the module's Fill), repeat, or mirror (every other copy flipped: seamless).
 * Directions follow Rotation's: positive turns clockwise on screen (y down), as the image appears.
 */

/** Ripple's push at Ripple 1: this many squares per square of wavelength (Murals' old look: 0.02 of an image, 3 waves across it). */
export const RIPPLE_AMP = 0.06;
/** Ripple tint at 1: the crests this much lighter, the troughs this much darker (×2 at Ripple tint 2). */
export const RIPPLE_TINT = 0.12;
export const TILE_MODES = Object.freeze(["off", "repeat", "mirror"]);
export const PULSE_SHAPES = Object.freeze(["sine", "beat"]);

/** Every control, 0 = off: an image without them looks as it did. */
export const FX_DEFAULTS = Object.freeze({
  spin: 0, drift: 0, driftAngle: 0,
  pulse: 0, pulseSpeed: 0.5, pulseShape: "sine",
  swirl: 0, swirlRadius: 0.8, swirlSpeed: 0,
  ripple: 0, rippleSize: 1, rippleSpeed: 0.12, rippleAngle: null, rippleTint: 1,
  tile: "off"
});
export const FX_KEYS = Object.freeze(Object.keys(FX_DEFAULTS));

/** Ranges for the rows and fxLook's clamps. scale: shown × this (a share shown as %). none: blank has a meaning. */
export const FX_RANGES = Object.freeze({
  spin: { min: -360, max: 360, step: 1, unit: "°/s", mid: 30, symmetric: true },
  drift: { min: -10, max: 10, step: 0.05, unit: "sq/s", mid: 1, symmetric: true },
  driftAngle: { min: 0, max: 360, step: 5, unit: "°" },
  pulse: { min: 0, max: 2, step: 0.01, unit: "", mid: 0.5 },
  pulseSpeed: { min: 0.05, max: 4, step: 0.05, unit: "/s", mid: 0.5 },
  pulseShape: { options: PULSE_SHAPES },
  swirl: { min: -720, max: 720, step: 5, unit: "°", mid: 120, symmetric: true },
  swirlRadius: { min: 0.05, max: 10, step: 0.05, unit: "×", mid: 1 },
  swirlSpeed: { min: -360, max: 360, step: 1, unit: "°/s", mid: 30, symmetric: true },
  ripple: { min: 0, max: 1, step: 0.05, unit: "" },
  rippleSize: { min: 0.1, max: 10, step: 0.1, unit: "sq", mid: 1 },
  rippleSpeed: { min: 0, max: 2, step: 0.01, unit: "/s" },
  rippleAngle: { min: 0, max: 360, step: 5, unit: "°", none: true },
  rippleTint: { min: 0, max: 2, step: 0.05, unit: "" },
  tile: { options: TILE_MODES }
});

const RAD = Math.PI / 180, TAU = 2 * Math.PI;
const fract = x => x - Math.floor(x);
const modp = (x, p) => x - p * Math.floor(x / p);   // GLSL's mod (always 0 … p)
const smooth01 = x => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const sideOf = v => (Number(v) > 0 ? Number(v) : 1);

const OLD_REPEAT = [true, "true", 1, "1"];
/** A Tile setting from anything older: true / "true" / 1 → repeat; false / 0 / blank → off; a mode as it is. */
export function tileOf(v, repeat) {
  if (TILE_MODES.includes(v)) return v;
  return OLD_REPEAT.includes(v === undefined ? repeat : v) ? "repeat" : "off";
}

const degrees = (v, none) => (isNum(v) ? modp(Number(v), 360) : none);
/** The keys that are not a number held to its range. */
const READERS = {
  tile: (v, o) => tileOf(v, o?.repeat),
  pulseShape: v => (PULSE_SHAPES.includes(v) ? v : "sine"),
  rippleAngle: v => degrees(v, null),
  driftAngle: v => degrees(v, 0)
};
const inRange = (v, key) => (isNum(v) ? clamp(Number(v), FX_RANGES[key].min, FX_RANGES[key].max) : FX_DEFAULTS[key]);

/** Clamp and fill: every key present, numbers within range, Tile a mode (reads `repeat` / old booleans), rippleAngle null = standing. */
export function fxLook(o = {}) {
  return Object.fromEntries(FX_KEYS.map(key => [key, READERS[key] ? READERS[key](o?.[key], o) : inRange(o?.[key], key)]));
}
/** Skips the clamping for a look that fxLook made. */
const lookOf = o => (o && "pulseShape" in o && "tile" in o ? o : fxLook(o));

const drifts = L => !!L.drift && L.tile !== "off";

/** Whether anything moves (for a preview's Play and a module's ticker). */
export function fxMoving(o = {}) {
  const L = fxLook(o);
  const swirls = L.swirlSpeed && L.swirl, ripples = L.ripple && L.rippleSpeed;
  return [L.spin, drifts(L), L.pulse, swirls, ripples].some(Boolean);
}

const BEAT_RISE = 0.15;   // the share of each beat that rises
const WAVES = {
  sine: u => Math.sin(TAU * u),
  beat: u => 2 * (u < BEAT_RISE ? Math.sin(Math.PI / 2 * u / BEAT_RISE) : ((1 - u) / (1 - BEAT_RISE)) ** 3) - 1
};

/** Pulse's scale at t (1: as placed). sine: smooth; beat: a quick rise, a slow fall. */
export function pulseScale(o, t = 0) {
  const L = lookOf(o);
  if (!L.pulse) return 1;
  const wave = WAVES[L.pulseShape] ?? WAVES.sine;
  // A ratio, so Pulse 2 swings between three times the size and a third of it.
  return (1 + L.pulse) ** wave(fract(L.pulseSpeed * t));
}

/** Swirl's falloff at distance r of a reach `radius` (the same units): 1 at the middle, 0 at the reach and past it, smooth. */
export function swirlFalloff(r, radius) { return radius > 0 ? 1 - smooth01(r / radius) : 0; }

/** A stable share 0–1 for an id (a light's, a wall's): adding phaseOf(id) × a span keeps neighbours out of step. */
export function phaseOf(id) {
  let h = 2166136261;
  for (const ch of String(id ?? "")) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return (h >>> 0) / 4294967296;
}

/**
 * Seconds for the motions: since `epoch` (ms, this client's own clock; default: since the page loaded), plus the id's
 * phase (up to `span` seconds). Every motion is wrapped on the CPU, so any t works; still,
 * prefer this client's own clock over Date.now() since 1970 (the CPU's sums stay exact).
 */
export function fxTime({ now = performance.now(), epoch = 0, id = null, span = 600 } = {}) {
  return (now - epoch) / 1000 + (id === null ? 0 : phaseOf(id) * span);
}

/**
 * Pulse, Spin and Drift at t, as one affine map in image space, for sampling: the module computes q from its own
 * placement as now, then reads the image at
 *   q' = (a·q.x + c·q.y + tx,  b·q.x + d·q.y + ty)   (map.apply(q))
 * which shows the image pulsed, spun about its middle and drifted. (The PIXI Matrix layout: a b c d tx ty.) Drift
 * only while it tiles, wrapped to one copy (two with mirror), so numbers stay small. A module that moves its
 * placement instead (Murals' animatedLook) can read the parts: scale, angle (degrees), shift ({ x, y }, shares).
 * center: where the frame's middle reads the image (for the warp's Swirl, which stays on it whatever Drift does).
 */
export function fxMove(o, t = 0, size = { w: 1, h: 1 }) {
  const L = fxLook(o), w = sideOf(size?.w), h = sideOf(size?.h);
  const scale = pulseScale(L, t), angle = L.spin ? modp(L.spin * t + 180, 360) - 180 : 0;
  const shift = driftShift(L, t, w, h);
  const cs = Math.cos(angle * RAD), sn = Math.sin(angle * RAD);
  // Sampling: q' = m + (1/scale) · S⁻¹ R(−angle) S · (q − m − shift), S = diag(w, h) (turns keep their shape).
  const a = cs / scale, c = sn * (h / w) / scale, b = -sn * (w / h) / scale, d = cs / scale;
  const mx = 0.5 + shift.x, my = 0.5 + shift.y;
  const tx = 0.5 - (a * mx + c * my), ty = 0.5 - (b * mx + d * my);
  return {
    a, b, c, d, tx, ty, scale, angle, shift,
    center: { x: a * 0.5 + c * 0.5 + tx, y: b * 0.5 + d * 0.5 + ty },
    moving: [L.spin, L.pulse, drifts(L)].some(Boolean),
    apply(q) { const x = q.x ?? q[0], y = q.y ?? q[1]; return { x: a * x + c * y + tx, y: b * x + d * y + ty }; },
    /** This map after the module's own (another { a, b, c, d, tx, ty } giving q): one map to send as uniforms. */
    after(m) { return { a: a * m.a + c * m.b, b: b * m.a + d * m.b, c: a * m.c + c * m.d, d: b * m.c + d * m.d, tx: a * m.tx + c * m.ty + tx, ty: b * m.tx + d * m.ty + ty }; }
  };
}

function driftShift(L, t, w, h) {
  if (!drifts(L)) return { x: 0, y: 0 };
  const far = L.drift * t, angle = L.driftAngle * RAD, period = L.tile === "mirror" ? 2 : 1;
  return { x: modp(Math.cos(angle) * far / w, period), y: modp(Math.sin(angle) * far / h, period) };
}

/**
 * The warp's uniforms at t: four vec4s for FX_WARP_GLSL's fxWarp / fxWarp2 (and fxWarpU).
 *   A = (twist, swirlRadius, ripple, rippleSize): twist in radians at the middle (Swirl);
 *   B = (ripple phase in radians, cos, sin of Ripple's direction, mode: −1 no warp; else Ripple tint (0–2) for
 *       standing waves, 10 + Ripple tint for travelling ones);
 *   C = (centre x, centre y, w, h): the frame's middle as fxMove reads it, and one copy's size in squares;
 *   D = (turn A, turn B, mix, on): Swirl speed's two readings (swirlFlow): each turns the vortex by its own angle
 *       (radians, never more than ±90°), crossfaded by mix (0: A only, 1: B only); on 0: Swirl speed is off.
 * Pass the frame's map (fxMove's) so the twist stays on the frame's middle; without it, the image's middle.
 */
export function fxUniforms(o, t = 0, size = { w: 1, h: 1 }, map = null) {
  const L = fxLook(o), twist = L.swirl * RAD, angle = (L.rippleAngle ?? 0) * RAD;
  const flow = swirlFlow(L, t), centre = map?.center ?? { x: 0.5, y: 0.5 };
  return {
    A: [twist, L.swirlRadius, L.ripple, L.rippleSize],
    B: [TAU * fract(L.rippleSpeed * t), Math.cos(angle), Math.sin(angle), warpMode(L)],
    C: [centre.x, centre.y, sideOf(size?.w), sideOf(size?.h)],
    D: [flow.a, flow.b, flow.mix, flow.on ? 1 : 0]
  };
}

function warpMode(L) {
  if (!L.swirl && !L.ripple) return -1;
  return (L.rippleAngle === null ? 0 : 10) + L.rippleTint;
}

/**
 * Swirl speed's vortex at t: two readings of the swirl, each turned further than the twist by its own angle, which grows
 * with time and starts again from the other end. Whichever is starting again is faded out, so the image keeps going
 * round, faster towards the middle (the twist's own falloff), without ever winding up. A period is 180° of turning (1 to
 * 30 s): a shorter one shows as a snap back. Swirl speed turns the swirl, so nothing moves while Swirl is 0.
 * → { a, b (radians), mix (B's share), on }. Penumbra's Omni map can use it as it is (its twist + a, its twist + b).
 */
export function swirlFlow(o, t = 0) {
  const L = lookOf(o), speed = L.swirlSpeed;
  if (!speed || !L.swirl) return { a: 0, b: 0, mix: 0, on: false };
  const period = clamp(180 / Math.abs(speed), 1, 30);
  const first = fract(t / period), second = fract(t / period + 0.5);
  return { a: speed * period * (first - 0.5) * RAD, b: speed * period * (second - 0.5) * RAD, mix: 1 - Math.abs(2 * second - 1), on: true, period };
}

/** One frame's worth: the move map, the warp's uniforms, and whether anything moves. */
export function fxFrame(o, t = 0, size = { w: 1, h: 1 }) {
  const map = fxMove(o, t, size);
  return { map, uniforms: fxUniforms(o, t, size, map), moving: fxMoving(o) };
}

/**
 * GLSL's fxBend, step for step. A card reads its image through this hundreds of thousands of times a drawing, so
 * numbers pass by position and only the result is an object.
 */
function bend(x, y, twist, { A, B, C }) {
  if (twist === 0) return rippled(x, y, A, B, C);
  const vx = x - C[0], vy = y - C[1], w = C[2], h = C[3];
  const angle = twist * (1 - smooth01(Math.hypot(vx * 2, vy * 2) / Math.max(A[1], 1e-4)));
  const cs = Math.cos(angle), sn = Math.sin(angle), wx = vx * w, wy = vy * h;
  return rippled(C[0] + (cs * wx + sn * wy) / w, C[1] + (-sn * wx + cs * wy) / h, A, B, C);
}

function rippled(x, y, A, B, C) {
  const ripple = A[2], size = A[3], mode = B[3];
  if (ripple === 0) return { x, y, k: 1 };
  const X = x * C[2], Y = y * C[3], kw = TAU / Math.max(size, 1e-4), amp = RIPPLE_AMP * size * ripple;
  const travels = mode > 5, tint = (travels ? mode - 10 : mode) * RIPPLE_TINT * Math.min(1, 4 * ripple);
  const across = kw * Y + B[0], down = kw * (4 / 3) * X - 0.7 * B[0];
  const height = travels
    ? Math.sin(kw * (X * B[1] + Y * B[2]) - B[0])
    : 0.5 * (Math.sin(across + 0.8 * Math.sin(kw * 0.6 * X)) + Math.sin(down + 0.8 * Math.sin(kw * 0.7 * Y)));
  const dx = travels ? -B[2] * height : Math.sin(across), dy = travels ? B[1] * height : Math.sin(down);
  return { x: x + amp * dx / C[2], y: y + amp * dy / C[3], k: 1 + tint * height };
}

/**
 * The warp on the CPU, on packed uniforms, step for step as FX_WARP_GLSL's fxWarp2: Swirl, then Ripple.
 * q: { x, y } after the module's map. → { x, y, k } (k: Ripple tint, multiply the light by it: above 1 on the crests,
 * below in the troughs), and while Swirl speed is on (flow: true) the second reading { x2, y2 } with its share `mix`:
 * read the image at both (each tiled) and mix them by `mix`. Tile after it.
 */
export function fxWarpU(q, U) {
  const x = q.x ?? q[0], y = q.y ?? q[1];
  if (U.B[3] < -0.5) return { x, y, k: 1, x2: x, y2: y, mix: 0, flow: false };
  const D = U.D ?? [0, 0, 0, 0];
  const a = bend(x, y, U.A[0] + D[0], U);
  if (!(D[3] > 0.5)) return { ...a, x2: a.x, y2: a.y, mix: 0, flow: false };
  const b = bend(x, y, U.A[0] + D[1], U);
  return { x: a.x, y: a.y, k: a.k + (b.k - a.k) * D[2], x2: b.x, y2: b.y, mix: D[2], flow: true };
}

/** The warp on the CPU from a look (fxWarpU with fxFrame's uniforms). */
export function fxWarp(q, o, t = 0, size = { w: 1, h: 1 }) {
  return fxWarpU(q, fxFrame(o, t, size).uniforms);
}

/** Tile on q: "off" (as it is: outside 0–1 is the module's Fill), "repeat", "mirror". mode: a name or 0 / 1 / 2. */
export function fxTile(q, mode) {
  const m = typeof mode === "number" ? mode : Math.max(0, TILE_MODES.indexOf(mode));
  const x = q.x ?? q[0], y = q.y ?? q[1];
  if (m === 1) return { x: fract(x), y: fract(y) };
  if (m === 2) return { x: 1 - Math.abs(modp(x, 2) - 1), y: 1 - Math.abs(modp(y, 2) - 1) };
  return { x, y };
}
/** Tile's number for the shader's fxTile (0 off, 1 repeat, 2 mirror). */
export const tileIndex = mode => Math.max(0, TILE_MODES.indexOf(tileOf(mode)));

/**
 * The warp and Tile in GLSL (ES 1.00 and 3.00 alike): include it once in a shader, call it once per sample.
 *   vec2 qB; float k; vec2 qA = fxWarp2(q, uFxA, uFxB, uFxC, uFxD, qB, k);
 *   vec4 c = read(fxTile(qA, uFxTile));
 *   if (uFxD.w > 0.5) c = mix(c, read(fxTile(qB, uFxTile)), uFxD.z);   // only while Swirl speed is on
 *   // the light × k
 * (fxWarp(q, uFxA, uFxB, uFxC, k) is the one-reading form: the swirl still.) Declare the uniforms yourself (any
 * names; fxUniformsGlsl("uFx") writes them) and send fxUniforms(…).A / .B / .C / .D and tileIndex(look.tile). One
 * uniform test skips everything when Swirl, Swirl speed and Ripple are 0.
 */
export const FX_WARP_GLSL = `
// Panel kit lib/motion.js: Swirl, then Ripple, then Tile. Keep in step with fxWarpU.
vec2 fxBend(vec2 q, float twist, vec4 fxA, vec4 fxB, vec4 fxC, out float shimmer) {
  shimmer = 1.0;
  if (twist != 0.0) {
    vec2 v = q - fxC.xy;
    float rho = length(v * 2.0) / max(fxA.y, 1e-4);
    float ang = twist * (1.0 - smoothstep(0.0, 1.0, rho));
    float cs = cos(ang), sn = sin(ang);
    vec2 w = v * fxC.zw;
    q = fxC.xy + vec2(cs * w.x + sn * w.y, -sn * w.x + cs * w.y) / fxC.zw;
  }
  if (fxA.z != 0.0) {
    vec2 P = q * fxC.zw;
    float kw = 6.283185307179586 / max(fxA.w, 1e-4);
    float amp = ${RIPPLE_AMP.toFixed(4)} * fxA.w * fxA.z;
    bool travel = fxB.w > 5.0;
    float tint = (travel ? fxB.w - 10.0 : fxB.w) * ${RIPPLE_TINT.toFixed(4)} * min(1.0, 4.0 * fxA.z);
    vec2 d;
    float hgt;
    if (!travel) {
      d = amp * vec2(sin(kw * P.y + fxB.x), sin(kw * (4.0 / 3.0) * P.x - 0.7 * fxB.x));
      hgt = 0.5 * (sin(kw * P.y + fxB.x + 0.8 * sin(kw * 0.6 * P.x)) + sin(kw * (4.0 / 3.0) * P.x - 0.7 * fxB.x + 0.8 * sin(kw * 0.7 * P.y)));
    } else {
      hgt = sin(kw * (P.x * fxB.y + P.y * fxB.z) - fxB.x);
      d = amp * hgt * vec2(-fxB.z, fxB.y);
    }
    shimmer = 1.0 + tint * hgt;
    q += d / fxC.zw;
  }
  return q;
}
// One reading: the swirl still (Swirl speed ignored).
vec2 fxWarp(vec2 q, vec4 fxA, vec4 fxB, vec4 fxC, out float shimmer) {
  shimmer = 1.0;
  if (fxB.w < -0.5) return q;
  return fxBend(q, fxA.x, fxA, fxB, fxC, shimmer);
}
// Both readings (Swirl speed): read the image at the result and, while fxD.w > 0.5, at qB too; mix them by fxD.z.
vec2 fxWarp2(vec2 q, vec4 fxA, vec4 fxB, vec4 fxC, vec4 fxD, out vec2 qB, out float shimmer) {
  shimmer = 1.0; qB = q;
  if (fxB.w < -0.5) return q;
  vec2 qA = fxBend(q, fxA.x + fxD.x, fxA, fxB, fxC, shimmer);
  qB = qA;
  if (fxD.w < 0.5) return qA;
  float kB;
  qB = fxBend(q, fxA.x + fxD.y, fxA, fxB, fxC, kB);
  shimmer = mix(shimmer, kB, fxD.z);
  return qA;
}
vec2 fxTile(vec2 q, float mode) {
  if (mode > 1.5) return 1.0 - abs(mod(q, 2.0) - 1.0);
  if (mode > 0.5) return fract(q);
  return q;
}
`;

/** Uniform declarations for the warp: uFxA, uFxB, uFxC, uFxD (vec4) and uFxTile (float), under any prefix. */
export const fxUniformsGlsl = (name = "uFx") => `uniform vec4 ${name}A;\nuniform vec4 ${name}B;\nuniform vec4 ${name}C;\nuniform vec4 ${name}D;\nuniform float ${name}Tile;\n`;
