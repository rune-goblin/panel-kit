import { expect, test } from "foundry-test";

const SCENE = "__e2e_panel_kit";
const ID = "panel-kit-fixture", flag = key => `flags.${ID}.${key}`;
/** The shared world holds releases from before the host, which save these windows themselves. */
const NEIGHBOURS = ["wall-profile", "penumbra", "slow-doors", "wall-murals"];

const ready = page => page.waitForFunction(() => globalThis.game?.ready && !canvas.loading && (canvas.ready || !game.scenes.viewed));

const watch = page => page.evaluate(() => {
  globalThis.writes = [];
  globalThis.watching = ["updateWall", "updateAmbientLight"].map(hook => [hook, Hooks.on(hook, (doc, changes, options, userId) => writes.push({ own: !!options.panelSession, mine: userId === game.user.id }))]);
});

/** `shows` holds the value on screen: a weighted slider's own value is only its place along the track. */
const KINDS = {
  wall: { collection: "walls", slider: `input[type="range"][name="${flag("size")}"]`, shows: `input[type="range"][name="${flag("size")}"]`, path: flag("size"), row: "move" },
  light: { collection: "lights", slider: `:has(> [name="config.alpha"]) input[type="range"]`, shows: `:has(> [name="config.alpha"]) input[type="text"]`, path: "config.alpha", row: "rotation" }
};

/** The document as the server's database has it, past every local preview. */
const onServer = (page, kind) => page.evaluate(async ({ collection, name }) => {
  const scene = game.scenes.getName(name), type = collection === "walls" ? "Wall" : "AmbientLight";
  const [doc] = await foundry.documents[type === "Wall" ? "BaseWall" : "BaseAmbientLight"].implementation.database.get(getDocumentClass(type), { query: {}, parent: scene });
  return doc.toObject();
}, { collection: KINDS[kind].collection, name: SCENE });
const at = (source, path) => path.split(".").reduce((value, key) => value?.[key], source);

const flat = (source, prefix = "") => Object.entries(source).flatMap(([key, value]) => (value?.constructor === Object && Object.keys(value).length ? flat(value, `${prefix}${key}.`) : [[prefix + key, value]]));
const changedPaths = (before, after) => Object.fromEntries(flat(after).filter(([path, value]) => JSON.stringify(at(before, path)) !== JSON.stringify(value)));

const local = (page, kind) => page.evaluate(({ collection, name }) => game.scenes.getName(name)[collection].contents[0].toObject(), { collection: KINDS[kind].collection, name: SCENE });
const writes = page => page.evaluate(() => globalThis.writes);

async function open(page, kind) {
  const id = await page.evaluate(async ({ collection }) => {
    const { sheet } = canvas.scene[collection].contents[0];
    await sheet.render({ force: true });
    return sheet.id;
  }, KINDS[kind]);
  const sheet = page.locator(`[id="${id}"]`);
  await expect(sheet.locator(".fixture-section")).toBeAttached();
  return sheet;
}
async function close(page, kind) {
  await page.evaluate(({ collection }) => canvas.scene[collection].contents[0].sheet.close(), KINDS[kind]);
}
const redraw = (page, kind) => page.evaluate(({ collection }) => canvas.scene[collection].contents[0].sheet.render(), KINDS[kind]);
async function update(page, sheet) {
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
}

/** Drags a slider with the mouse through several positions, and lets go when `release` is on. */
async function drag(page, sheet, kind, { release = true } = {}) {
  const slider = sheet.locator(KINDS[kind].slider);
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox(), y = box.y + box.height / 2, seen = new Set();
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  for (const part of [0.4, 0.5, 0.6, 0.7, 0.8]) {
    await page.mouse.move(box.x + box.width * part, y, { steps: 3 });
    await page.waitForTimeout(60);
    seen.add(at(await local(page, kind), KINDS[kind].path));
  }
  if (release) await page.mouse.up();
  return [...seen];
}

test.beforeAll(async ({ gmPage }) => {
  const switched = await gmPage.evaluate(async ids => {
    const on = ids.filter(id => game.modules.get(id)?.active);
    if (on.length) await game.settings.set("core", "moduleConfiguration", { ...game.settings.get("core", "moduleConfiguration"), ...Object.fromEntries(on.map(id => [id, false])) });
    return on.length;
  }, NEIGHBOURS);
  if (switched) await gmPage.reload();
  await ready(gmPage);
});

test.beforeEach(async ({ gmPage }) => {
  await ready(gmPage);
  await gmPage.evaluate(async name => {
    const scene = await Scene.create({ name, width: 2000, height: 1500, padding: 0, grid: { size: 100 }, walls: [{ c: [800, 400, 1200, 400] }], lights: [{ x: 1000, y: 800, config: { dim: 6, bright: 3, alpha: 0.2 } }] });
    await scene.activate();
    await scene.view();
  }, SCENE);
  await gmPage.waitForFunction(name => canvas.ready && canvas.scene?.name === name, SCENE);
  await gmPage.addStyleTag({ content: "#notifications, #notifications * { pointer-events: none !important; }" });
  await watch(gmPage);
});

test.afterEach(async ({ gmPage }) => {
  await gmPage.mouse.up();
  await gmPage.evaluate(async name => {
    for (const [hook, id] of globalThis.watching ?? []) Hooks.off(hook, id);
    for (const app of foundry.applications.instances.values()) if (/Wall|AmbientLight/.test(app.document?.documentName)) await app.close();
    await Scene.deleteDocuments(game.scenes.filter(scene => scene.name === name).map(scene => scene.id));
  }, SCENE);
});

for (const kind of ["wall", "light"]) {
  const { path, row } = KINDS[kind];

  test(`${kind}: a drag sends no write while it moves and one when it rests, and close restores`, async ({ gmPage }) => {
    const before = await onServer(gmPage, kind), sheet = await open(gmPage, kind);
    expect((await drag(gmPage, sheet, kind, { release: false })).length).toBeGreaterThan(3);
    expect(await writes(gmPage)).toEqual([]);
    expect(await onServer(gmPage, kind)).toEqual(before);
    await gmPage.mouse.up();
    await expect.poll(() => writes(gmPage)).toHaveLength(1);
    expect(await writes(gmPage)).toEqual([{ own: true, mine: true }]);
    const rested = at(await local(gmPage, kind), path);
    expect(rested).not.toBe(at(before, path));
    expect(changedPaths(before, await onServer(gmPage, kind))).toEqual({ [path]: rested });
    await close(gmPage, kind);
    expect(await onServer(gmPage, kind)).toEqual(before);
    expect(await local(gmPage, kind)).toEqual(before);
  });

  test(`${kind}: Update keeps, and the saved value survives a reload`, async ({ gmPage }) => {
    const before = await onServer(gmPage, kind), sheet = await open(gmPage, kind);
    await drag(gmPage, sheet, kind);
    const rested = at(await local(gmPage, kind), path);
    await update(gmPage, sheet);
    await gmPage.reload();
    await ready(gmPage);
    const after = await local(gmPage, kind);
    expect(at(after, path)).toBe(rested);
    expect(rested).not.toBe(at(before, path));
  });

  test(`${kind}: a window opened and submitted untouched writes nothing`, async ({ gmPage }) => {
    const before = await onServer(gmPage, kind), sheet = await open(gmPage, kind);
    await expect(sheet.locator(`[name="${flag("tick")}"]`)).toBeChecked();
    await update(gmPage, sheet);
    expect(await onServer(gmPage, kind)).toEqual(before);
    expect(await writes(gmPage)).toEqual([]);
  });

  test(`${kind}: an action stands on close, and an earlier edit is restored`, async ({ gmPage }) => {
    const sheet = await open(gmPage, kind);
    await drag(gmPage, sheet, kind);
    await sheet.locator(".fixture-section button").click();
    await expect.poll(async () => at(await onServer(gmPage, kind), flag("count"))).toBe(1);
    const before = kind === "light" ? 0.2 : undefined;
    await close(gmPage, kind);
    const after = await onServer(gmPage, kind);
    expect([at(after, path), at(after, flag("count"))]).toEqual([before, 1]);
  });

  test(`${kind}: another GM's edit stays, and a field that follows an edit is restored`, async ({ gmPage, joinAs }) => {
    const other = await joinAs("Assistant");
    await other.waitForFunction(name => game.scenes.getName(name), SCENE);
    const save = changes => other.evaluate(({ collection, name, changes }) => game.scenes.getName(name)[collection].contents[0].update(changes).then(() => true), { collection: KINDS[kind].collection, name: SCENE, changes });
    const before = await onServer(gmPage, kind), sheet = await open(gmPage, kind);
    await sheet.locator(`[name="${flag("fit")}"]`).check();
    await expect.poll(async () => at(await onServer(gmPage, kind), flag("fit"))).toBe(true);
    await save({ [flag("fitted")]: 12, [flag("size")]: 40 });
    await expect(sheet.locator(`[name="${flag("fitted")}"]`)).toHaveValue("12");
    await expect(sheet.locator(`[name="${flag("size")}"]`)).toHaveValue("40");
    await close(gmPage, kind);
    expect((await onServer(gmPage, kind)).flags).toEqual({ ...before.flags, [ID]: { size: 40 } });
  });

  test(`${kind}: a redraw by Foundry keeps the section, the focus and a drag's value`, async ({ gmPage }) => {
    const sheet = await open(gmPage, kind), box = sheet.locator(`[name="${flag("fitted")}"]`);
    const section = await sheet.locator(".fixture-section").elementHandle();
    await box.fill("7");
    await gmPage.evaluate(({ collection }) => canvas.scene[collection].contents[0].sheet.render(), KINDS[kind]);
    await expect(box).toBeFocused();
    await expect(box).toHaveValue("7");
    expect(await section.evaluate(el => el.isConnected)).toBe(true);
    expect(await writes(gmPage)).toEqual([]);
    await box.press("Tab");
    await expect.poll(async () => at(await onServer(gmPage, kind), flag("fitted"))).toBe(7);
    await expect(sheet.locator(`[name="${row}"]`)).toBeAttached();
  });

  test(`${kind}: a value half typed in a weighted slider's box is saved when the box is left, after a redraw by Foundry`, async ({ gmPage }) => {
    const sheet = await open(gmPage, kind), box = sheet.locator(`:has(> [name="${flag("gain")}"]) .pkf-wbox`), gain = async () => at(await onServer(gmPage, kind), flag("gain"));
    await box.click();
    await gmPage.keyboard.type("1.25");
    await gmPage.keyboard.press("ArrowLeft");
    await redraw(gmPage, kind);
    await expect(box).toBeFocused();
    expect(await box.evaluate(el => [el.value, el.selectionStart])).toEqual(["1.25", 3]);
    expect(await writes(gmPage)).toEqual([]);
    await box.press("Tab");
    await expect.poll(gain).toBe(1.25);
    await close(gmPage, kind);
    expect(await gain()).toBeUndefined();
  });

  test(`${kind}: a redraw by Foundry under a slider's drag saves the value it shows, once`, async ({ gmPage }) => {
    const sheet = await open(gmPage, kind);
    await drag(gmPage, sheet, kind, { release: false });
    const shown = Number(await sheet.locator(KINDS[kind].shows).inputValue());
    await redraw(gmPage, kind);
    await gmPage.mouse.up();
    await expect.poll(async () => at(await onServer(gmPage, kind), KINDS[kind].path)).toBe(shown);
    await expect(sheet.locator(KINDS[kind].shows)).toHaveValue(String(shown));
    expect((await writes(gmPage)).length).toBe(1);
  });
}

test("a wall opens as itself, with no copy in its place, and a drag of its end stands on close", async ({ gmPage }) => {
  const sheet = await open(gmPage, "wall");
  expect(await gmPage.evaluate(() => {
    const [wall] = canvas.walls.placeables;
    return [wall.document.sheet._preview === wall.document, wall.hasPreview, canvas.walls._configPreview.children.length];
  })).toEqual([true, false, 0]);
  await drag(gmPage, sheet, "wall");
  await gmPage.evaluate(() => canvas.scene.walls.contents[0].update({ c: [700, 400, 1200, 400] }));
  await close(gmPage, "wall");
  const after = await onServer(gmPage, "wall");
  expect([after.c, after.flags[ID]]).toEqual([[700, 400, 1200, 400], undefined]);
});

test("a light's Reset button resets through the session, and close restores", async ({ gmPage }) => {
  await gmPage.evaluate(() => canvas.scene.lights.contents[0].update({ "config.contrast": 0.4 }));
  const sheet = await open(gmPage, "light");
  await sheet.locator('[data-tab="advanced"]').first().click();
  await sheet.locator('button[data-action="reset"]').click();
  await expect.poll(async () => (await onServer(gmPage, "light")).config.contrast).toBe(0);
  await close(gmPage, "light");
  expect((await onServer(gmPage, "light")).config.contrast).toBe(0.4);
});

test("a player's wall window is not live", async ({ gmPage, playerPage }) => {
  await playerPage.waitForFunction(name => canvas.ready && canvas.scene?.name === name, SCENE);
  const live = await playerPage.evaluate(async id => {
    const { sheet } = canvas.scene.walls.contents[0], { hosts } = game.modules.get(id).api;
    try { await sheet.render({ force: true }); } catch { return "no window"; }
    const host = hosts().of(sheet), answer = host ? host.session.live : "no window";
    await sheet.close();
    return answer;
  }, ID);
  expect(["no window", false]).toContain(live);
  expect(await writes(gmPage)).toEqual([]);
});

test("wall: a choice in Foundry's own row acts on this screen, and close takes it back", async ({ gmPage }) => {
  const sheet = await open(gmPage, "wall"), light = () => gmPage.evaluate(() => canvas.scene.walls.contents[0].edge.light);
  const before = await light();
  await sheet.locator('[name="light"]').selectOption("0");
  await expect.poll(light).toBe(0);
  await close(gmPage, "wall");
  await expect.poll(light).toBe(before);
});

for (const [kind, titles] of Object.entries({ wall: ["Wall Restrictions", "Door Configuration", "Test section"], light: ["Light Placement", "Light Appearance", "Test section"] })) {
  test(`${kind}: every section folds with no help from a module, and the window fits what is left`, async ({ gmPage: page }) => {
    const sheet = await open(page, kind), heads = sheet.locator("fieldset > legend[data-panel-collapse]:visible");
    await expect(heads).toHaveText(titles);
    const height = async () => (await sheet.boundingBox()).height, before = await height();
    for (const head of await heads.all()) await head.click();
    await expect(sheet.locator("fieldset .form-group:visible")).toHaveCount(0);
    expect(await height()).toBeLessThan(before);
    await close(page, kind);
    const again = await open(page, kind), folded = again.locator("fieldset.panel-collapsed > legend:visible");
    await expect(folded).toHaveText(titles);
    for (const title of titles) await folded.filter({ hasText: title }).click();
    await expect(folded).toHaveCount(0);
    await close(page, kind);
  });
}
