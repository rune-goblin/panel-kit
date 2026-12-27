import { createKit } from "./kit/components/index.js";
import { contribute, hosts, liveLightSheet, offerHost, SESSION_OPTION } from "./kit/host/index.js";

const ID = "panel-kit-fixture";
const name = key => `flags.${ID}.${key}`;
const kit = createKit({ prefix: "pkf", storeKey: `${ID}.collapsed` });

const settings = [
  { key: "size", stored: { kind: "number", default: 0 } },
  { key: "tick", stored: { kind: "boolean", default: true } },
  { key: "fit", stored: { kind: "boolean", default: false }, follows: [name("fitted")] },
  { key: "fitted", stored: { kind: "number", default: 0 } },
  { key: "gain", stored: { kind: "number", default: 1 } },
  { key: "reach", stored: { kind: "number", default: 30 } },
  { key: "spread", stored: { kind: "number", default: 45 } },
  { key: "soft", stored: { kind: "boolean", default: true } },
  { key: "steps", stored: { kind: "number", default: 3 } },
  { key: "tint", stored: { kind: "number", default: 0.5 } },
  { key: "style", stored: { kind: "string", default: "plain" } }
];

const saves = new Map();
const countSave = (document, _changes, options) => {
  if (options[SESSION_OPTION]) saves.set(document.id, (saves.get(document.id) ?? 0) + 1);
};

const row = (label, control) => `<div class="form-group"><label>${label}</label><div class="form-fields">${control}</div></div>`;

function mount(target, host) {
  const { session, document, signal } = host;
  const size = session.get(name("size")) ?? 0, ticked = value => (value ? "checked" : "");
  target.innerHTML = `<fieldset class="fixture-section"><legend>Test section</legend>
    ${row("Size", `<input type="range" name="${name("size")}" min="0" max="100" step="1" value="${size}">`)}
    ${row("Saves", `<output></output>`)}
    ${row("Tick", `<input type="checkbox" name="${name("tick")}" ${ticked(session.get(name("tick")) ?? true)}>`)}
    ${row("Fit", `<input type="checkbox" name="${name("fit")}" ${ticked(session.get(name("fit")))}>`)}
    ${row("Fitted", `<input type="number" name="${name("fitted")}" value="${session.get(name("fitted")) ?? ""}">`)}
    ${row("More", `<input type="checkbox" data-fixture="more">`)}
    ${["Detail one", "Detail two"].map(label => kit.ui.row(label, "", "<span>A row that More shows</span>", { attrs: { "data-fixture-detail": true, hidden: true } })).join("")}
    ${row("Hide Gain", `<input type="checkbox" data-fixture="hide-gain">`)}
    ${kit.ui.row("Gain", "", kit.ui.range(name("gain"), session.get(name("gain")), { min: 0, max: 4, step: 0.01, placeholder: 1, curve: { mid: 1 } }))}
    ${row("Advanced", `<input type="checkbox" data-fixture="advanced">`)}
    ${advancedRows(session).map(([label, control]) => kit.ui.row(label, "", control, { attrs: { "data-fixture-advanced": true, hidden: true } })).join("")}
    ${row("Action", `<button type="button">Add one to the count</button>`)}</fieldset>`;
  kit.ui.finish(host.app, target.querySelector("fieldset"));
  showAndHide(target, host);
  const readout = target.querySelector("output");
  const showSaves = () => { readout.textContent = `${saves.get(document.id) ?? 0} since the window opened; size ${session.get(name("size")) ?? 0}`; };
  const hook = `update${document.documentName}`, listener = Hooks.on(hook, changed => { if (changed === document) showSaves(); });
  signal.addEventListener("abort", () => Hooks.off(hook, listener));
  target.querySelector("button").addEventListener("click", () => session.act(() => document.update({ [name("count")]: (document.getFlag(ID, "count") ?? 0) + 1 })), { signal });
  const leave = session.subscribe(() => { showSaves(); drawOnMap(document); });
  saves.set(document.id, 0);
  showSaves();
  return { destroy: leave };
}

/** Six rows of several kinds, for a block taller than a row or two. */
function advancedRows(session) {
  const { ui } = kit, at = key => session.get(name(key));
  return [
    ["Reach", ui.range(name("reach"), at("reach") ?? 30, { min: 0, max: 120, step: 1, unit: "ft", curve: { mid: 30 } })],
    ["Spread", ui.range(name("spread"), at("spread") ?? 45, { min: 0, max: 360, step: 1, unit: "°" })],
    ["Soft edge", ui.checkbox(name("soft"), at("soft") ?? true)],
    ["Steps", ui.number(name("steps"), at("steps") ?? 3, { min: 0, max: 12, step: 1 })],
    ["Tint", ui.range(name("tint"), at("tint") ?? 0.5, { min: 0, max: 1, step: 0.01 })],
    ["Style", ui.select(name("style"), at("style") ?? "plain", [["plain", "Plain"], ["ornate", "Ornate"], ["ruined", "Ruined"]])]
  ];
}

/** More shows its rows with the hidden attribute, and Hide Gain hides a row through the host. */
function showAndHide(target, host) {
  const { signal } = host, box = id => target.querySelector(`[data-fixture="${id}"]`);
  box("more").addEventListener("change", ({ target: more }) => {
    for (const detail of target.querySelectorAll("[data-fixture-detail]")) detail.hidden = !more.checked;
  }, { signal });
  box("advanced").addEventListener("change", ({ target: advanced }) => {
    for (const el of target.querySelectorAll("[data-fixture-advanced]")) el.hidden = !advanced.checked;
  }, { signal });
  let show = null;
  box("hide-gain").addEventListener("change", ({ target: hide }) => {
    show?.();
    show = hide.checked ? host.field(name("gain")).hide("fixture") : null;
  }, { signal });
}

const bars = new Map();
/** A bar along a wall, as thick as its size, so that a drag shows on the map. A light draws itself again. */
function drawOnMap(document) {
  const { object } = document;
  if (document.documentName === "AmbientLight") {
    object?.renderFlags.set({ refresh: true });
    object?.initializeLightSource();
    return;
  }
  bars.get(document.id)?.destroy();
  bars.delete(document.id);
  const size = document.flags[ID]?.size;
  if (!size || document.parent !== canvas.scene || !document.collection.has(document.id)) return;
  const [x0, y0, x1, y1] = document.c, bar = new PIXI.Graphics().lineStyle({ width: size, color: 0x3aa0ff }).moveTo(x0, y0).lineTo(x1, y1);
  bar.eventMode = "none";
  bars.set(document.id, canvas.interface.addChild(bar));
}

offerHost({ module: ID });

Hooks.once("init", () => {
  kit.installStyles();
  for (const window of ["wall", "light"]) contribute({ ref: { module: ID, id: window }, window, place: "end", schema: { module: ID, name, text: key => key, settings }, mount });
  const { AmbientLightConfig } = foundry.applications.sheets, { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(CONFIG.AmbientLight.documentClass, ID, liveLightSheet(AmbientLightConfig), { makeDefault: true, label: "Panel Kit Fixture" });
  game.modules.get(ID).api = { hosts, name };
});

for (const kind of ["Wall", "AmbientLight"]) Hooks.on(`update${kind}`, countSave);
Hooks.on("updateWall", drawOnMap);
Hooks.on("deleteWall", drawOnMap);
Hooks.on("canvasReady", () => {
  bars.clear();
  canvas.scene.walls.forEach(drawOnMap);
});
