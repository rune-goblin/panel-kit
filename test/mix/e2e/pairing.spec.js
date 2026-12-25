import { ensureModulesActive, expect, joinAsFirstGm, test as base, watchErrors } from "foundry-test";
import { PAIRINGS } from "../pairings.js";

const SCENE = "__e2e_mix", PAIRING = process.env.PAIRING;
const IDS = ["wall-profile", "slow-doors", "wall-murals", "penumbra"];
const { old, without = [] } = PAIRINGS[PAIRING];
const active = IDS.filter(id => !without.includes(id)), isOld = id => old.includes(id), has = id => active.includes(id);
/** An old Slow Doors saves the wall window itself, and what it saves stands. */
const isLive = !isOld("slow-doors"), allOld = active.every(isOld);
/** Old Wall Profile then saves each field of the wall window at once, whatever Slow Doors is set to. */
const oldWall = active.filter(id => id !== "penumbra").every(isOld);

const BARS = "flags.slow-doors.bars", TOP = "sd-height-wallTop", TINT = "flags.wall-murals.mural.tint";
const RANGE = "flags.wall-profile.rangeTop", SAVED_TOP = "flags.wall-profile.top";
const EDITS = [[BARS, "8", BARS, 8], [TOP, "12", SAVED_TOP, 12], ["light", "0", "light", 0], ...(has("wall-murals") ? [[TINT, "#336699", TINT, "#336699"]] : [])];

const isOurs = tag => /src="[^"]*modules\/(wall-profile|slow-doors|wall-murals|penumbra)\//.test(tag);

/** Foundry runs the modules in the order of their script tags. */
function reversed(html) {
  const tags = (html.match(/<script[^>]*type="module"[^>]*><\/script>/g) ?? []).filter(isOurs), turned = [...tags].reverse();
  return html.replace(/<script[^>]*type="module"[^>]*><\/script>/g, tag => (isOurs(tag) ? turned.shift() : tag));
}

const test = base.extend({
  order: ["as Foundry has it", { option: true, scope: "worker" }],
  failures: [async ({}, use) => use([]), { scope: "worker" }],
  gm: [async ({ browser, order, failures }, use) => {
    // Chromium takes a page that a route fulfils for one from outside, and shuts it off from its own server.
    const context = await browser.newContext({ permissions: ["local-network-access"] }), page = await context.newPage();
    for (const id of active) watchErrors(page, { id }, failures, "gm");
    if (order === "reversed") await page.route("**/game", async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: reversed(await response.text()) });
    });
    await joinAsFirstGm(page);
    await ensureModulesActive(page, ["lib-wrapper", ...active]);
    await page.waitForFunction(() => game.ready && !canvas.loading);
    await use(page);
    await context.close();
  }, { scope: "worker" }]
});

const moduleOrder = page => page.evaluate(ids => [...document.scripts].map(({ src }) => ids.find(id => src.includes(`/modules/${id}/`))).filter((id, i, all) => id && all.indexOf(id) === i), IDS);
const writes = page => page.evaluate(() => globalThis.writes);
const setting = (page, id, key, value) => page.evaluate(([id, key, value]) => game.settings.set(id, key, value), [id, key, value]);

const stored = (page, kind) => page.evaluate(async kind => {
  const [doc] = await foundry.documents[`Base${kind}`].implementation.database.get(getDocumentClass(kind), { query: {}, parent: canvas.scene });
  return foundry.utils.flattenObject(doc.toObject());
}, kind);

async function openScene(page) {
  await page.evaluate(async name => {
    const scene = await Scene.create({
      name, width: 1400, height: 1000, padding: 0, grid: { size: 100, distance: 5, units: "ft" },
      walls: [{ c: [400, 500, 1000, 500], door: 1, animation: { type: "swing" }, flags: { "slow-doors": { name: "Mill door" }, "wall-profile": { bottom: 0, top: 10 }, "wall-murals": { mural: { enabled: true, image: "modules/wall-murals/assets/stained-glass.webp" } } } }],
      lights: [{ x: 700, y: 700, elevation: 5, config: { dim: 30, bright: 15 } }]
    });
    await scene.view();
  }, SCENE);
  await page.waitForFunction(name => canvas.ready && canvas.scene?.name === name, SCENE);
  await page.evaluate(() => {
    globalThis.writes = [];
    globalThis.watching = ["updateWall", "updateAmbientLight"].map(hook => [hook, Hooks.on(hook, (doc, { _id, ...changes }) => {
      const paths = Object.keys(foundry.utils.flattenObject(changes));
      if (paths.length) writes.push(paths);
    })]);
  });
}

async function openWindow(page, collection) {
  const id = await page.evaluate(async from => {
    const { sheet } = canvas.scene[from].contents[0];
    await sheet.render({ force: true });
    return sheet.id;
  }, collection);
  const sheet = page.locator(`[id="${id}"]`);
  // An old release places its section a moment after the window draws.
  await page.waitForTimeout(300);
  return sheet;
}

const setField = (sheet, name, value) => sheet.locator(`[name="${name}"]`).first().evaluate((el, value) => {
  el.value = value;
  for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
}, value);

const sectionOrder = sheet => sheet.evaluate(root => {
  const marks = { "Foundry's door": "door", Heights: "sd-height-wallTop", "Slow Doors": "flags.slow-doors.bars", Mural: "flags.wall-murals.mural.image" };
  const found = Object.entries(marks).flatMap(([label, name]) => [...root.querySelectorAll(`[name="${name}"]`)].map(el => ({ label, el })));
  return found.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).map(({ label }) => label);
});

test.beforeEach(({ gm }) => openScene(gm));
test.afterEach(async ({ gm, failures }) => {
  await gm.evaluate(async name => {
    for (const [hook, id] of globalThis.watching) Hooks.off(hook, id);
    await Promise.all([...foundry.applications.instances.values()].filter(app => /Wall|AmbientLight/.test(app.document?.documentName)).map(app => app.close()));
    await Scene.deleteDocuments(game.scenes.filter(scene => scene.name === name).map(scene => scene.id));
  }, SCENE);
  expect(failures.splice(0)).toEqual([]);
});

test("the modules load in the order asked for", async ({ gm, order }) => {
  const loaded = await moduleOrder(gm), natural = await gm.evaluate(ids => [...game.modules.keys()].filter(id => ids.includes(id)), active);
  expect([...loaded].sort()).toEqual([...active].sort());
  expect(loaded).toEqual(order === "reversed" ? natural.reverse() : natural);
});

test("the sections stand in today's order, once each, and after a redraw", async ({ gm }) => {
  const sheet = await openWindow(gm, "walls"), today = ["Foundry's door", "Heights", "Slow Doors", ...(has("wall-murals") ? ["Mural"] : [])];
  await expect.poll(() => sectionOrder(sheet)).toEqual(today);
  await gm.evaluate(() => canvas.walls.placeables[0].document.sheet.render());
  await gm.waitForTimeout(300);
  expect(await sectionOrder(sheet)).toEqual(today);
});

const folds = sheet => sheet.evaluate(root => [...root.querySelectorAll("fieldset")].filter(el => el.checkVisibility() && el.querySelectorAll(".form-group, [class$='-row']").length > 1)
  .map(el => [el.querySelector(":scope > legend")?.textContent.trim(), el.querySelectorAll(':scope > legend > [class*="-chev"]').length]));

for (const [kind, collection] of [["wall", "walls"], ["light", "lights"]]) {
  test(`each section of the ${kind} window has one arrow, and after a redraw`, async ({ gm }) => {
    test.skip(allOld, "the releases from before the host left some sections without one");
    const sheet = await openWindow(gm, collection), wrong = async () => (await folds(sheet)).filter(([, arrows]) => arrows !== 1);
    if (kind === "wall") expect((await folds(sheet)).length).toBeGreaterThan(2);
    expect(await wrong()).toEqual([]);
    await gm.evaluate(from => canvas.scene[from].contents[0].sheet.render(), collection);
    await gm.waitForTimeout(300);
    expect(await wrong()).toEqual([]);
  });
}

test(`each change is written once, and close ${isLive ? "restores" : "keeps"} it`, async ({ gm }) => {
  const before = await stored(gm, "Wall"), sheet = await openWindow(gm, "walls");
  for (const [name, value, path, saved] of EDITS) {
    await gm.evaluate(() => { globalThis.writes = []; });
    await setField(sheet, name, value);
    await expect.poll(async () => (await stored(gm, "Wall"))[path], name).toBe(saved);
    await gm.waitForTimeout(400);
    expect((await writes(gm)).filter(paths => paths.includes(path)), name).toHaveLength(1);
  }
  await gm.evaluate(() => canvas.walls.placeables[0].document.sheet.close());
  await gm.waitForTimeout(400);
  const after = await stored(gm, "Wall");
  if (isLive) expect(after).toEqual(before);
  else expect(EDITS.map(([, , path]) => after[path])).toEqual(EDITS.map(([, , , saved]) => saved));
});

const isBlank = value => value === null || value === "" || value === false;

test(`opening the window and pressing Update stores nothing${isLive ? "" : " but Foundry's blanks for untouched rows"}`, async ({ gm }) => {
  const before = await stored(gm, "Wall");
  await openWindow(gm, "walls");
  await gm.evaluate(() => canvas.walls.placeables[0].document.sheet.submit());
  await gm.waitForTimeout(400);
  const after = await stored(gm, "Wall");
  if (isLive) expect(after).toEqual(before);
  else expect(Object.entries(after).filter(([path, value]) => !(isBlank(value) && before[path] === undefined) && JSON.stringify(before[path]) !== JSON.stringify(value))).toEqual([]);
});

test("with the old Slow Doors' live saving off, a mural and a Foundry field wait for Update", async ({ gm }) => {
  test.skip(isLive || oldWall, "only an old Slow Doors beside a new module waits for Update");
  await setting(gm, "slow-doors", "liveWallConfig", false);
  try {
    const sheet = await openWindow(gm, "walls");
    await setField(sheet, "light", "0");
    await setField(sheet, TINT, "#336699");
    await gm.waitForTimeout(400);
    expect(await writes(gm)).toEqual([]);
    await gm.evaluate(() => canvas.walls.placeables[0].document.sheet.submit());
    await expect.poll(async () => { const { light, [TINT]: tint } = await stored(gm, "Wall"); return [light, tint]; }).toEqual([0, "#336699"]);
  } finally {
    await setting(gm, "slow-doors", "liveWallConfig", true);
  }
});

test("Range Top in the light window is written once at most, and Update keeps it", async ({ gm }) => {
  const sheet = await openWindow(gm, "lights");
  await expect(sheet.locator(`[name="${RANGE}"]`)).toHaveCount(1);
  await setField(sheet, RANGE, "12");
  await gm.waitForTimeout(400);
  expect((await writes(gm)).filter(paths => paths.includes(RANGE)).length).toBeLessThanOrEqual(1);
  await gm.evaluate(() => canvas.scene.lights.contents[0].sheet.submit());
  await expect.poll(async () => (await stored(gm, "AmbientLight"))[RANGE]).toBe(12);
  await gm.waitForTimeout(200);
  expect((await writes(gm)).filter(paths => paths.includes(RANGE))).toHaveLength(1);
});

test("a change in the light window is written once, and close restores it", async ({ gm }) => {
  test.skip(!has("penumbra"), "Foundry saves the light window on Update alone");
  const before = await stored(gm, "AmbientLight"), sheet = await openWindow(gm, "lights");
  for (const [name, value, saved] of [["config.dim", "40", 40], [RANGE, "12", 12]]) {
    await gm.evaluate(() => { globalThis.writes = []; });
    await setField(sheet, name, value);
    await expect.poll(async () => (await stored(gm, "AmbientLight"))[name], name).toBe(saved);
    await gm.waitForTimeout(400);
    expect((await writes(gm)).filter(paths => paths.includes(name)), name).toHaveLength(1);
  }
  await gm.evaluate(() => canvas.scene.lights.contents[0].sheet.close());
  await expect.poll(async () => { const { "config.dim": dim, [RANGE]: range } = await stored(gm, "AmbientLight"); return [dim, range ?? null]; }).toEqual([before["config.dim"], before[RANGE] ?? null]);
});
