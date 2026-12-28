import { beforeEach, expect, test, vi } from "vitest";
import { createKit } from "../components/index.js";
import { liveLightSheet } from "../host/light-sheet.js";
import { contribute, hosts } from "../host/registry.js";
import { HOST_MINOR } from "../host/version.js";
import { installPage, kitLightSheet, lightDocument, moment, offerCopy, plainLightSheet, section, type, wallDocument, wallSheet } from "./host-page.js";

let page;
beforeEach(() => {
  page = installPage();
  vi.restoreAllMocks();
});

const order = root => [...root.querySelectorAll("[data-panel-section], [data-application-part] > :is(fieldset, .form-group)")].map(el => el.dataset.panelSection ?? (el.className === "form-group" ? el.querySelector("[name]").name : el.className));
/** Opens a window with these sections, whichever sheet. */
async function opened(contributions, app = wallSheet(wallDocument())) {
  offerCopy("mod");
  contributions.forEach(contribute);
  hosts();
  await app.render();
  const host = hosts().of(app);
  return { app, host, doc: app.document, root: app.element, field: name => app.element.querySelector(`[name="${name}"]`) };
}

/* Two copies in one page */

test.each([["oldest first", ["old", "new"]], ["newest first", ["new", "old"]]])("two host versions in one page, %s: the newest minor is built, once, for both", (_, loaded) => {
  const versions = { old: { minor: 0, patch: 9 }, new: { minor: 1, patch: 0 } }, built = [];
  for (const module of loaded) offerCopy(module, versions[module], built);
  expect(hosts()).toBe(hosts());
  expect([built, new Set(page.wraps)]).toEqual([["new"], new Set(["new"])]);
});

test("of one minor, the highest patch is built", () => {
  const built = [];
  for (const patch of [1, 3, 2]) offerCopy(`p${patch}`, { minor: 0, patch }, built);
  hosts();
  expect(built).toEqual(["p3"]);
});

test("a newest copy that fails to start leaves the next one", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { offer } = await import("../host/registry.js"), built = [];
  offerCopy("old", { minor: 0 }, built);
  offer(() => { throw new Error("broken"); }, { minor: 5 });
  expect(hosts().minor).toBe(HOST_MINOR);
  expect(built).toEqual(["old"]);
});

test("Foundry's own numbers are dressed once, for two modules and through a redraw, and a module's number is left", async () => {
  const doc = wallDocument({ animation: { duration: 750 } });
  doc.schema = { getField: name => (name === "animation.duration" ? {} : undefined) };
  const { app, field } = await opened([section("a", "one", { keys: ["top"] }), section("b", "two")], wallSheet(doc));
  const row = () => field("animation.duration").closest(".form-group"), box = () => row().querySelector(".panel-wbox");
  expect([row().querySelectorAll("input").length, box().value, field("flags.a.top").hasAttribute("data-panel-number")]).toEqual([3, "750", false]);
  type(box(), "900");
  await moment();
  expect(doc._source.animation.duration).toBe(900);
  box().focus();
  const typing = box();
  await app.render(["body"]);
  expect([row().querySelectorAll("input").length, box().value, box() === typing, document.activeElement === box()]).toEqual([3, "900", false, true]);
});

test("sections declared by both copies, before and after the choice, open in one window with one session", async () => {
  offerCopy("a", { minor: 0 });
  contribute(section("a", "one"));
  offerCopy("b", { minor: 1 });
  contribute(section("b", "two"));
  hosts();
  contribute(section("c", "three"));
  const app = wallSheet(wallDocument());
  await app.render();
  expect(order(app.element).slice(-3)).toEqual(["a.one", "b.two", "c.three"]);
});

/* Places */

const everywhere = () => [section("m", "end"), section("z", "door", { place: "door" }), section("a", "door", { place: "door" }), section("b", "first", { place: "door", order: -1 }), section("m", "heights", { place: "heights" }), section("m", "head", { place: "head" }), section("m", "foot", { place: "footer" })];
const WALL_ORDER = ["m.head", "limits", "doors", "m.heights", "door-animation", "b.first", "a.door", "z.door", "m.end", "m.foot"];

test.each([["one order", list => list], ["the other", list => list.toReversed()]])("a wall's places hold their order, declared in %s, through redraws", async (_, arrange) => {
  const { app, root } = await opened(arrange(everywhere()));
  expect(order(root)).toEqual(WALL_ORDER);
  await app.render();
  expect(order(root)).toEqual(WALL_ORDER);
});

test("a section at the end stands below what another module drew in the body", async () => {
  const { app, root } = await opened([section("m", "end")]);
  page.Hooks.on("preRenderWallConfig", () => {});
  root.querySelector("[data-application-part=body]").insertAdjacentHTML("beforeend", `<fieldset class="theirs"></fieldset>`);
  hosts().of(app).drawn();
  expect(order(root).slice(-2)).toEqual(["theirs", "m.end"]);
});

test("a light's places follow Foundry's rows", async () => {
  const at = place => section("m", place, { window: "light", place });
  const { root } = await opened(["end", "appearance", "placement", "head"].map(at), kitLightSheet(lightDocument()));
  expect(order(root)).toEqual(["m.head", "elevation", "m.placement", "rotation", "m.appearance", "m.end"]);
  expect(root.firstElementChild.dataset.panelSection).toBe("m.head");
});

/* Sections through a redraw */

test("a redraw keeps the same section, mounted once, and leaves one of an untouched part in the page", async () => {
  const one = section("m", "one", { keys: ["x"] }), { app, root } = await opened([one]);
  const target = root.querySelector("[data-panel-section]"), removed = vi.spyOn(target, "remove");
  await app.render(["footer"]);
  expect(removed).not.toHaveBeenCalled();
  await app.render(["body"]);
  expect([root.querySelector("[data-panel-section]") === target, one.log]).toEqual([true, ["mount"]]);
  await app.close();
  expect(one.log).toEqual(["mount", "destroy"]);
});

test("focus, selection and unfinished text come back after a redraw, in a section and in Foundry's rows", async () => {
  const text = section("m", "one", { mount: target => { target.innerHTML = `<div class="form-group"><input type="text" name="flags.m.t"></div>`; return { destroy() {} }; } });
  const { app, field } = await opened([text]);
  field("flags.m.t").focus();
  type(field("flags.m.t"), "unfinished", "input");
  field("flags.m.t").setSelectionRange(2, 4);
  await app.render();
  expect([document.activeElement, document.activeElement.value, document.activeElement.selectionStart, document.activeElement.selectionEnd]).toEqual([field("flags.m.t"), "unfinished", 2, 4]);
  field("door").focus();
  type(field("door"), "1", "input");
  await app.render();
  expect([document.activeElement, field("door").value]).toEqual([field("door"), "1"]);
  await moment();
  expect(app.document.writes.map(({ changes }) => changes)).toEqual([{ "flags.m.t": "unfinished" }]);
});

test("when is asked again at each redraw", async () => {
  const door = section("m", "door", { when: ({ session }) => session.get("door") > 0 }), { app, host } = await opened([door]);
  expect(door.log).toEqual([]);
  host.session.set("door", 1);
  await app.render();
  expect([door.log, host.section(door.ref).present]).toEqual([["mount"], true]);
  host.session.set("door", 0);
  await app.render();
  expect([door.log, host.section(door.ref).present]).toEqual([["mount", "destroy"], false]);
});

test("a section that fails to open is reported, and the others open", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { root } = await opened([section("a", "bad", { mount() { throw new Error("no"); } }), section("b", "good")]);
  expect(order(root).at(-1)).toBe("b.good");
  expect(root.querySelector('[data-panel-section="a.bad"]')).toBe(null);
  expect(error).toHaveBeenCalledOnce();
});

test("onRedraw runs after a redraw and not after the first draw; signal aborts at close", async () => {
  const redrawn = vi.fn(), { app, host } = await opened([section("m", "one", { mount: (_, host) => { host.onRedraw(redrawn); return { destroy() {} }; } })]);
  expect(redrawn).not.toHaveBeenCalled();
  await app.render();
  expect([redrawn.mock.calls.length, host.signal.aborted]).toEqual([1, false]);
  await app.close();
  expect([host.signal.aborted, hosts().of(app)]).toEqual([true, null]);
});

/* Field handles */

test("a lock holds through a redraw until its last reason goes, with its note", async () => {
  const { app, host, field, root } = await opened([section("m", "one", { keys: ["x"] })]);
  const first = host.field("door").lock("one", "Held by one"), second = host.field("door").lock("two");
  await app.render();
  expect([field("door").disabled, [...root.querySelectorAll("p.hint")].map(el => el.textContent)]).toEqual([true, ["", "Held by one"]]);
  first();
  expect([field("door").disabled, root.querySelectorAll("p.hint").length]).toEqual([true, 1]);
  second();
  expect(field("door").disabled).toBe(false);
  const release = host.field("flags.m.x").lock("one");
  expect([...root.querySelectorAll("#m-one input")].map(el => el.disabled)).toEqual([true, true]);
  release();
  expect([...root.querySelectorAll("#m-one input")].map(el => el.disabled)).toEqual([false, false]);
});

test("a control that was disabled already stays disabled on release", async () => {
  const { host, field } = await opened([]);
  field("door").disabled = true;
  host.field("door").lock("one")();
  expect(field("door").disabled).toBe(true);
});

test("hide and dim act on the field's row, by reason, and through a redraw", async () => {
  const { app, host } = await opened([]), door = host.field("door");
  const show = door.hide("a"), undim = door.dim("b");
  await app.render();
  expect([door.row.hasAttribute("data-panel-hide"), door.row.hasAttribute("data-panel-dim")]).toEqual([true, true]);
  show();
  undim();
  expect(door.row.getAttributeNames()).toEqual(["class"]);
  expect([host.field("nothing").element, host.field("nothing").row]).toEqual([null, null]);
});

test("the footer switch stays beside Update through a redraw, and its change stays out of the form", async () => {
  const { app, host, root } = await opened([]), onChange = vi.fn(), heard = vi.fn();
  root.addEventListener("change", heard);
  const release = host.footerSwitch({ key: "loop", label: "Loop", checked: false, onChange });
  await app.render();
  const box = root.querySelector(".panel-footer-switch input");
  expect(box.closest("label").nextElementSibling.type).toBe("submit");
  box.click();
  expect([onChange.mock.calls, heard.mock.calls]).toEqual([[[true]], []]);
  release();
  expect(root.querySelector(".panel-footer-switch")).toBe(null);
});

/* Stand-ins and neighbours */

const heights = () => section("low", "heights", { place: "heights", keys: ["top"] });

test("a section stood in for is hidden, locked and out of the saving, and comes back when the stand-in goes", async () => {
  const standIn = section("high", "heights", { place: "heights", keys: ["top"], standsInFor: [{ module: "low", id: "heights" }], when: ({ session }) => session.get("door") !== 9 });
  const { app, host, field, root, doc } = await opened([standIn, heights()]);
  const low = root.querySelector('[data-panel-section="low.heights"]');
  expect([low.hasAttribute("data-panel-hide"), field("flags.low.top").disabled, host.section({ module: "low", id: "heights" }).present]).toEqual([true, true, false]);
  expect(host.session.submitData({ flags: { low: { top: 4 } } })).toEqual({});
  doc.remote({ door: 9 });
  await app.render();
  expect([low.hasAttribute("data-panel-hide"), field("flags.low.top").disabled, host.section({ module: "low", id: "heights" }).present]).toEqual([false, false, true]);
  type(field("flags.low.top"), "7");
  await moment();
  expect(doc.writes.map(({ changes }) => changes)).toEqual([{ "flags.low.top": 7 }]);
});

test("a stand-in may hold the very fields of the section it replaces", async () => {
  const schema = heights().schema;
  const { host, doc } = await opened([heights(), section("high", "heights", { place: "heights", schema, standsInFor: [{ module: "low", id: "heights" }] })]);
  host.session.set("flags.low.top", 3);
  await moment();
  expect(doc.writes).toHaveLength(1);
});

test("the section of a neighbour from before the host is found by its markup", async () => {
  const { app, host, root } = await opened([section("new", "heights", { place: "heights", standsInFor: [{ module: "wall-profile", id: "heights" }] })]);
  page.Hooks.on("renderWallConfig", (_, el) => { if (!el.querySelector(".old")) el.querySelector("[data-application-part=body]").insertAdjacentHTML("beforeend", `<fieldset class="old"><input type="number" name="flags.wall-profile.top"></fieldset><fieldset class="wm-mural"></fieldset>`); });
  await app.render();
  await app.render();
  await moment();
  expect([root.querySelector(".old").hasAttribute("data-panel-hide"), host.section({ module: "wall-murals", id: "mural" }).present, host.section({ module: "slow-doors", id: "heights" }).present]).toEqual([true, true, false]);
});

test("a second section with a field that another holds is refused with an error", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { root } = await opened([heights(), { ...section("other", "copy"), schema: heights().schema }]);
  expect([error.mock.calls.length, root.querySelector('[data-panel-section="other.copy"]')]).toEqual([1, null]);
});

/* The wall window */

test("a wall's window edits the real wall: a drag sends nothing, its release one write, close restores", async () => {
  const { app, field, doc } = await opened([section("m", "one", { keys: ["x"] })]);
  expect(app._preview).toBe(doc);
  for (const v of ["3", "4", "5"]) type(field("flags.m.x"), v, "input");
  await moment();
  expect([doc.writes, doc._source.flags]).toEqual([[], { m: { x: 5 } }]);
  type(field("flags.m.x"), "5");
  await moment();
  expect(doc.writes).toHaveLength(1);
  await app.close();
  expect([doc._source.flags, app._preview]).toEqual([{}, null]);
});

test("Update sends the edited fields alone and keeps them", async () => {
  const { app, field, doc } = await opened([section("mod", "own")]), before = structuredClone(doc._source);
  type(field("move"), "0");
  await app.submit({ move: 0, door: 0, animation: null });
  expect(doc.writes.map(({ changes }) => changes)).toEqual([{ move: 0 }, { move: 0, animation: null }]);
  expect(doc._source).toEqual({ ...before, move: 0 });
});

test("a window whose scene was deleted closes with no write and no complaint", async () => {
  const { app, field, doc } = await opened([section("mod", "own")]), scenes = new Set(["scene"]);
  doc.parent = { id: "scene", collection: scenes };
  type(field("move"), "0");
  await moment();
  scenes.clear();
  await app.close();
  expect([doc.writes.length, page.notices]).toEqual([1, []]);
});

test("a wall's ends save as one array and restore as one", async () => {
  const { app, host, doc } = await opened([section("mod", "own")]);
  host.session.setMany({ "c.0": 10, "c.3": 30 });
  await moment();
  expect(doc.writes[0].changes).toEqual({ c: [10, 0, 100, 30] });
  await app.close();
  expect(doc._source.c).toEqual([0, 0, 100, 0]);
});

test("a wall dragged on the canvas reaches the session, and one let go of goes back", async () => {
  const { host, doc } = await opened([]), heard = vi.fn(), object = { document: Object.assign(doc, { c: [0, 0, 100, 0] }) }, preview = { isPreview: true, _original: object, document: { c: [5, 0, 100, 0] } };
  host.session.subscribe(heard);
  page.Hooks.callAll("refreshWall", preview);
  await moment();
  page.Hooks.callAll("destroyWall", preview);
  await moment();
  expect(heard.mock.calls.flat(2)).toEqual([[5, 0], [0, 5]].map(([value, previous]) => ({ name: "c.0", value, previous, phase: "input", origin: "map" })));
});

test("an undrawn copy that an old Wall Profile left is replaced by the wall", async () => {
  const app = wallSheet(wallDocument());
  offerCopy("mod");
  contribute(section("mod", "own"));
  hosts();
  app._createPreview = async () => ({ _source: app.document._source });
  await app.render();
  expect([app._preview === app.document, hosts().of(app).session.live]).toEqual([true, true]);
});

/* A window that is not live */

test.each([
  ["a player's", () => { page.game.user.isGM = false; }],
  ["one stood down", () => { vi.spyOn(console, "info").mockImplementation(() => {}); hosts().standDown("wall", "an old neighbour saves it"); }]
])("%s window saves nothing by itself and submits the whole form", async (_, arrange) => {
  offerCopy("mod");
  contribute(section("mod", "own"));
  arrange();
  const app = wallSheet(wallDocument());
  hosts();
  await app.render();
  type(app.element.querySelector("[name=move]"), "0");
  await moment();
  expect([hosts().of(app).session.live, app._preview === app.document, app.document.writes]).toEqual([false, false, []]);
  await app.submit({ move: 0, door: 0 });
  expect(app.document.writes.map(({ changes }) => changes)).toEqual([{ move: 0, door: 0 }]);
});

test("a wall window that no module gave a section stays Foundry's, preview and saving both", async () => {
  const { app, host, field, doc } = await opened([]);
  type(field("move"), "0");
  await moment();
  expect([host.session.live, app._preview.copy, doc.writes]).toEqual([false, true, []]);
});

test("standing down one kind leaves an open window and the other kind live", async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  const { host } = await opened([section("mod", "own")]);
  hosts().standDown("wall", "reason");
  const light = kitLightSheet(lightDocument());
  await light.render();
  expect([host.session.live, hosts().of(light).session.live]).toEqual([true, true]);
});

/* The light window */

test("an older copy's light sheet finds the host's five methods under the contract's symbols", () => {
  offerCopy();
  const methods = hosts()[Symbol.for("rune-goblin.panel-sheet.1")];
  expect(Object.keys(methods).sort()).toEqual(["createPreview", "destroyPreview", "preClose", "previewChanges", "processSubmitData"]);
  expect(liveLightSheet(class {})[Symbol.for("rune-goblin.panel-live-sheet.1")]).toBe(true);
});

test("the kit's light sheet is live, and Foundry's own is not and keeps its preview", async () => {
  const { app, field, doc } = await opened([], kitLightSheet(lightDocument()));
  type(field("elevation"), "9");
  await moment();
  expect([app._preview === doc, doc.writes.length]).toEqual([true, 1]);
  await app.close();
  expect(doc._source.elevation).toBe(5);
  const plain = plainLightSheet(lightDocument());
  await plain.render();
  expect([hosts().of(plain).session.live, plain._preview.copy]).toEqual([false, true]);
});

test("a save that fails tells the user once, and the server's own refusal is left to Foundry", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { doc, field } = await opened([section("mod", "own")]);
  doc.refuse = new Error("no");
  type(field("move"), "0");
  await moment();
  expect(page.notices).toHaveLength(1);
  doc.refuse = new page.foundry.helpers.SocketError("no");
  type(field("move"), "0");
  await moment();
  expect(page.notices).toHaveLength(1);
});

test.each([["live", () => {}], ["not live", () => { page.game.user.isGM = false; }]])("%s: a box left half-typed fires its change as the window goes, when Foundry has dropped its preview", async (_, given) => {
  given();
  const { app } = await opened([]);
  await app.close();
  expect(() => app._previewChanges({ door: 1 })).not.toThrow();
});

test("leaves a head section in the block that a kit pins at the top, with its focus", async () => {
  offerCopy("a");
  hosts().contribute(section("a", "name", { keys: ["name"], place: "head" }));
  const app = wallSheet(wallDocument());
  await app.render();
  await moment();
  const name = app.element.querySelector('[data-panel-section="a.name"]'), pinned = Object.assign(document.createElement("div"), { className: "sd-pin-top", innerHTML: "<fieldset></fieldset>" });
  app.element.prepend(pinned);
  pinned.prepend(name);
  name.querySelector('[type="number"]').focus();
  await app.render(["body"]);
  await moment();
  expect(pinned.firstElementChild).toBe(name);
  expect(document.activeElement).toBe(name.querySelector('[type="number"]'));
});

/* Folding */

const arrowsOf = el => el.querySelectorAll(':scope > legend > [class*="-chev"]').length;
const twoRows = '<legend>Limits</legend><div class="form-group"><input name="a"></div><div class="form-group"><input name="b"></div>';
const plain = (id, rest = {}) => ({ ...section("mod", id), mount(target) { target.innerHTML = `<fieldset id="${id}">${twoRows}</fieldset>`; return { destroy() {} }; }, ...rest });
const roomy = app => { const { draw } = app; app.draw = source => ({ ...draw(source), body: `<fieldset class="limits">${twoRows}</fieldset>` }); return app; };

test("Foundry's sections and a module's fold with no call from a module, and stay folded through a redraw and a new window", async () => {
  localStorage.clear();
  const { app, root } = await opened([plain("one")], roomy(wallSheet(wallDocument())));
  await moment();
  const limits = () => root.querySelector(".limits"), one = () => root.querySelector("#one");
  expect([arrowsOf(limits()), arrowsOf(one())]).toEqual([1, 1]);
  limits().querySelector("legend").click();
  expect(limits().classList.contains("panel-collapsed")).toBe(true);
  await app.render();
  await moment();
  expect([limits().classList.contains("panel-collapsed"), arrowsOf(limits()), arrowsOf(one())]).toEqual([true, 1, 1]);
  await app.close();
  const again = roomy(wallSheet(wallDocument()));
  await again.render();
  await moment();
  expect(again.element.querySelector(".limits").classList.contains("panel-collapsed")).toBe(true);
});

test("a section with folds: false gets no arrow, from the host or from its own kit", async () => {
  localStorage.clear();
  const kit = createKit({ prefix: "pk", storeKey: "pk" });
  const own = { ...section("mod", "own"), folds: false, mount(target, host) {
    const made = kit.ui.section("pk:own", "Own", '<input name="c">');
    target.append(made);
    kit.ui.finish(host.app, made);
    return { destroy() {} };
  } };
  const { root } = await opened([plain("still", { folds: false }), own, plain("folds")]);
  await moment();
  expect([root.querySelector("#still"), root.querySelector(".pk-section"), root.querySelector("#folds")].map(arrowsOf)).toEqual([0, 0, 1]);
});

test("a section that its own kit folds gets one arrow", async () => {
  const { root } = await opened([plain("old", { mount(target) {
    target.innerHTML = `<fieldset id="old">${twoRows}</fieldset>`;
    target.querySelector("legend").dataset.pnCollapse = "fs:Limits";
    return { destroy() {} };
  } })]);
  await moment();
  expect(root.querySelector("#old .panel-chev")).toBeNull();
});
