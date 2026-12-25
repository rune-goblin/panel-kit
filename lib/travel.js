import { blank, clamp01, isNum, roundTo } from "./numbers.js";
import { snapNear0, weightedScale } from "./scale.js";

// The share of the travel that gives exactly the value at one end. Without it a curve that starts far from its first step
// (Drift 0 → 0.05) leaves a dead stretch there.
const SLIVER = 0.02;
const DEAD_STRETCH = 0.04;

function stepsOf({ snap, step }) {
  if (snap === "near0") return { round: snapNear0, first: 0.5 };
  const size = [snap, step].find(isNum);
  return { round: typeof snap === "function" ? snap : v => roundTo(v, Number(size ?? 1e-4)), first: Number(size ?? 0.01) };
}

const midWithin = (curve, lo, hi) => (isNum(curve?.mid) && curve.mid > lo && curve.mid < hi ? curve.mid : undefined);

/** From −max to max with 0 in the middle, the same curve each way. */
function symmetricScale({ min, max, curve }, first) {
  const top = Math.max(-min, max), low = Math.min(first, top / 2);
  const half = weightedScale({ min: low, max: top, mid: midWithin(curve, low, top), midAt: (0.5 - SLIVER) / (1 - SLIVER) });
  return {
    value(p) {
      const side = 2 * clamp01(p) - 1, away = Math.abs(side);
      return away < SLIVER ? 0 : Math.sign(side) * half.value((away - SLIVER) / (1 - SLIVER));
    },
    position(v) {
      const size = Math.abs(v);
      if (size < low / 2) return 0.5;
      const along = size <= low ? 0 : half.position(Math.min(size, top));
      return 0.5 + 0.5 * Math.sign(v) * (SLIVER + (1 - SLIVER) * along);
    }
  };
}

/** The curve, starting one step from the sliver's value where there is one. `mid` stays at the slider's halfway mark. */
function curvedScale({ min, max, curve, zeroAt }, first, sliver = null) {
  const { lo, hi, start, length } = besideSliver({ min, max }, first, sliver);
  const scale = weightedScale({ min: lo, max: hi, mid: midWithin(curve, lo, hi), zeroAt, below: curve?.below ?? 1.5, midAt: (0.5 - start) / length });
  return { value: p => scale.value((p - start) / length), position: v => start + length * scale.position(v) };
}
function besideSliver({ min, max }, first, sliver) {
  if (!sliver) return { lo: min, hi: max, start: 0, length: 1 };
  const length = 1 - SLIVER;
  if (sliver.at === "max") return { lo: min, hi: Math.min(max, sliver.value - first), start: 0, length };
  return { lo: Math.max(min, sliver.value + first), hi: max, start: SLIVER, length };
}

const isSymmetric = ({ min, max, curve, zeroAt, end }) => !!curve?.symmetric && min < 0 && max > 0 && !end && zeroAt === undefined;
const isBareCurve = ({ curve, zeroAt, end }) => !end && zeroAt === undefined && isNum(curve?.mid);

/** The part of the travel that gives one end's exact value, where the range needs one. */
function sliverOf(range, first) {
  const { min, end } = range;
  if (isNum(end?.value)) return { at: end.at, value: Number(end.value) };
  return isBareCurve(range) && curvedScale(range, first).position(min + first) > DEAD_STRETCH ? { at: "min", value: min } : null;
}

/**
 * A weighted slider's travel: position p (0–1) ↔ value, in steps.
 * range: { min, max, curve: { mid, below, symmetric }, zeroAt, end: { at, value } or null, snap, step }, as kit.weighted
 * takes them. `first` is its first step.
 */
export class SliderTravel {
  #end;
  #sliver;
  #scale;
  #round;

  constructor(range) {
    const { round, first } = stepsOf(range), symmetric = isSymmetric(range);
    this.first = first;
    this.#round = round;
    this.#end = range.end;
    this.#sliver = symmetric ? null : sliverOf(range, first);
    this.#scale = symmetric ? symmetricScale(range, first) : curvedScale(range, first, this.#sliver);
  }

  /** v is the value of the "none" end. */
  isEnd(v) {
    if (!this.#end) return false;
    const { value } = this.#end;
    return blank(value) ? blank(v) : isNum(v) && Number(v) === Number(value);
  }

  /** null for a word or a blank. */
  position(v) {
    if (this.isEnd(v)) return this.#end.at === "max" ? 1 : 0;
    if (!isNum(v)) return null;
    if (this.#isLowEnd(Number(v))) return 0;
    const p = this.#scale.position(Number(v));
    return Number.isFinite(p) ? p : null;
  }
  #isLowEnd(v) { return !this.#end && !!this.#sliver && v <= this.#sliver.value + this.first / 2; }

  valueAt(p) {
    const edge = this.#end ?? this.#sliver;
    return this.#isAt(edge, p) ? edge.value : this.#offSliver(this.#round(this.#scale.value(p)));
  }
  #isAt(edge, p) {
    const margin = this.#sliver ? SLIVER / 2 : 0;
    return !!edge && (edge.at === "max" ? p >= 1 - margin : p <= margin);
  }
  /** Rounding can land back on the sliver's value, which would leave a dead stretch of travel beside it. */
  #offSliver(v) {
    const { at, value } = this.#sliver ?? {};
    if (!this.#sliver || !isNum(v) || Math.abs(Number(v) - value) >= 1e-9) return v;
    return roundTo(value + (at === "max" ? -this.first : this.first), 1e-9);
  }
}
