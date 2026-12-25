import { FX_DEFAULTS, FX_RANGES } from "../lib/motion.js";

const FX_ROW_ORDER = ["spin", "drift", "driftAngle", "pulse", "pulseSpeed", "pulseShape", "swirl", "swirlRadius", "swirlSpeed", "ripple", "rippleSize", "rippleSpeed", "rippleAngle", "rippleTint", "tile"];
const FX_NEEDS = { driftAngle: "drift", pulseSpeed: "pulse", pulseShape: "pulse", swirlRadius: "swirl", swirlSpeed: "swirl", rippleSize: "ripple", rippleSpeed: "ripple", rippleAngle: "ripple", rippleTint: "ripple" };
// Drift slides only while the image tiles.
const FX_TYPES = { drift: "repeat,mirror", driftAngle: "repeat,mirror" };

/**
 * The motion's fields as descriptions for kit.rows.fields: one per key, in the order a panel shows them. A module
 * passes the list as it is, or picks, reorders and changes entries (a shorter list of Tile's options, say).
 */
export const FX_FIELDS = Object.freeze(FX_ROW_ORDER.map(key => Object.freeze({
  key, ...FX_RANGES[key], default: FX_DEFAULTS[key],
  ...(FX_NEEDS[key] ? { needs: FX_NEEDS[key] } : {}), ...(FX_TYPES[key] ? { types: FX_TYPES[key] } : {})
})));
