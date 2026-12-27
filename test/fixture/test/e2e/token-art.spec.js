import { expect, test } from "foundry-test";

const RENDER = "/modules/panel-kit-fixture/kit/foundry/render.js";

test("a token's art is copied once, with its small holes filled", async ({ gmPage }) => {
  const seen = await gmPage.evaluate(async render => {
    const { revealTexture } = await import(render);
    const drawing = hole => {
      const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
      canvas.width = canvas.height = 512;
      ctx.fillRect(50, 50, 412, 412);
      ctx.clearRect(256 - hole / 2, 256 - hole / 2, hole, hole);
      return PIXI.Texture.from(canvas);
    };
    const failed = [], reveal = texture => revealTexture(texture, err => failed.push(String(err)));
    const spot = drawing(40), ring = drawing(300), made = reveal(spot);
    const alpha = (x, y) => made.texture.baseTexture.resource.source.getContext("2d").getImageData(x, y, 1, 1).data[3];
    return { side: made.texture.width, scale: [made.sx, made.sy], hole: alpha(128, 128), outside: alpha(5, 5), again: reveal(spot).texture === made.texture, ring: reveal(ring).texture === ring, failed };
  }, RENDER);
  expect(seen).toEqual({ side: 256, scale: [2, 2], hole: 255, outside: 0, again: true, ring: true, failed: [] });
});

test("a picture from a site that keeps its pixels to itself is revealed as it is, and reported once", async ({ gmPage }) => {
  const png = await gmPage.evaluate(() => document.createElement("canvas").toDataURL("image/png"));
  await gmPage.route("http://elsewhere.test/art.png", route => route.fulfill({ contentType: "image/png", body: Buffer.from(png.split(",")[1], "base64") }));
  const seen = await gmPage.evaluate(async render => {
    const { revealTexture } = await import(render);
    const image = new Image();
    image.src = "http://elsewhere.test/art.png";
    await image.decode();
    const texture = PIXI.Texture.from(image), failed = [];
    const same = [1, 2].map(() => revealTexture(texture, err => failed.push(err.name)).texture === texture);
    return { same, failed };
  }, RENDER);
  expect(seen).toEqual({ same: [true, true], failed: ["SecurityError"] });
});
