// @vitest-environment node
import { expect, test } from "vitest";
import { fxWarp } from "../lib/motion.js";

const SIZE = { w: 200, h: 100 }, POINT = { x: 0.3, y: 0.6 };

test.each([
  ["at rest", {}, [0.3, 0.6, 1]],
  ["with a swirl", { swirl: 90 }, [0.3705588, 0.8209048, 1]],
  ["with a ripple", { ripple: 0.5, rippleSpeed: 1 }, [0.3, 0.5997573, 0.951459]],
  ["with a ripple that travels", { ripple: 0.5, rippleSpeed: 1, rippleAngle: 30 }, [0.299982, 0.6000622, 1.0287283]],
  ["with both", { swirl: -45, ripple: 0.3, rippleSpeed: 2 }, [0.2943903, 0.467629, 0.9923886]]
])("the warp %s", (name, look, expected) => {
  const { x, y, k } = fxWarp(POINT, look, 1.5, SIZE);
  for (const [i, v] of [x, y, k].entries()) expect(v).toBeCloseTo(expected[i], 6);
});
