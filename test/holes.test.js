// @vitest-environment node
import { describe, expect, it, test, vi } from "vitest";
import { revealTexture } from "../foundry/render.js";
import { fillHoles } from "../lib/holes.js";

function image(rows) {
  const h = rows.length, w = rows[0].length, alpha = new Uint8Array(w * h);
  rows.forEach((row, y) => [...row].forEach((c, x) => { alpha[y * w + x] = c === "#" ? 255 : 0; }));
  return { alpha, w, h };
}

describe("fillHoles", () => {
  const { alpha, w, h } = image([
    "............",
    "..########..",
    ".##########.",
    ".##..##..##.",
    ".##..##..##.",
    ".##########.",
    ".#####.####.",
    ".#####.####.",
    "..####.###..",
    "...###.##...",
    "............",
    "............"]);
  const filled = fillHoles(alpha, w, h), at = (x, y) => alpha[y * w + x];
  it("fills the two enclosed eyes", () => {
    expect([filled, at(3, 3), at(8, 4)]).toEqual([8, 255, 255]);
  });
  it("leaves a notch that reaches the edge, and the outside", () => {
    expect([at(6, 6), at(6, 9), at(0, 0), at(11, 11)]).toEqual([0, 0, 0, 0]);
  });
  it("leaves a ring's middle open", () => {
    const ring = image(["##########", "#........#", "#........#", "#........#", "#........#", "##########"]);
    expect([fillHoles(ring.alpha, ring.w, ring.h), ring.alpha[24]]).toEqual([0, 0]);
  });
  it("counts a faint pixel inside as a hole", () => {
    const faint = new Uint8Array(49).fill(255);
    faint[24] = 60;
    expect([fillHoles(faint, 7, 7), faint[24]]).toEqual([1, 255]);
  });
});

test("art with no base texture is revealed as it is", () => {
  const texture = {}, unreadable = vi.fn();
  expect(revealTexture(texture, unreadable)).toEqual({ texture, sx: 1, sy: 1 });
  expect(unreadable).not.toHaveBeenCalled();
});
