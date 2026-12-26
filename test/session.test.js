import { expect, test, vi } from "vitest";
import { FakeDocument, moment, openWindow, operators, schemaOf, SESSION_OPTION } from "./document.js";

const OPACITY = "flags.mod.opacity", ENABLED = "flags.mod.enabled", TOP = "flags.wall-profile.top";
const number = { kind: "number", default: 1 };

/* The README's "Session lifecycle", rule by rule. */

test("1 preview: a slider dragged through five positions sends no write, and each position reaches a subscriber", async () => {
  const { doc, drag, heard, saved } = openWindow();
  for (const v of [11, 12, 13, 14, 15]) { drag("angle", v); await moment(); }
  expect(doc.writes).toEqual([]);
  expect(heard.map(({ value, previous, phase, origin }) => [value, previous, phase, origin])).toEqual([11, 12, 13, 14, 15].map(v => [v, v - 1, "input", "user"]));
  expect(saved("angle")).toBe(15);
});

test("2 commit: the drag released sends one write of the last value, with the diff off", async () => {
  const { doc, drag, change, heard, session } = openWindow();
  for (const v of [11, 12, 15]) drag("angle", v);
  change("angle", 15);
  await moment();
  expect(doc.writes).toEqual([{ changes: { angle: 15 }, options: { render: false, diff: false, [SESSION_OPTION]: session.id } }]);
  expect(heard.at(-1)).toMatchObject({ name: "angle", value: 15, previous: 10, phase: "change" });
});

test("2 commit: a save that was previewed first tells the document's other listeners what it changed", async () => {
  const { doc, drag, change } = openWindow({ source: { flags: { mod: { opacity: 0.2 } } } }), told = [];
  doc.listeners.add(changes => told.push(changes));
  drag("angle", 40);
  change("angle", 40);
  drag("flags.mod.opacity", 0.5);
  change("flags.mod.opacity", 0.5);
  await moment();
  expect(told).toEqual([{ angle: 40, flags: { mod: { opacity: 0.5 } } }]);
  expect(Object.hasOwn(doc, "updateSource")).toBe(false);
});

test("2 commit: a save that Foundry refuses leaves the document's own methods as they were", async () => {
  const { doc, drag, change } = openWindow();
  doc.refuse = new Error("no");
  drag("angle", 40);
  change("angle", 40);
  await moment();
  expect(Object.hasOwn(doc, "updateSource")).toBe(false);
  doc.remote({ angle: 25 });
  expect(doc._source.angle).toBe(25);
});

test("2 commit: a method that another module gave the document outlives a previewed save", async () => {
  const { doc, drag, change } = openWindow(), theirs = function (...args) { return FakeDocument.prototype.updateSource.apply(this, args); };
  doc.updateSource = theirs;
  drag("angle", 40);
  change("angle", 40);
  await moment();
  expect([doc.updateSource, doc._source.angle]).toEqual([theirs, 40]);
});

test("2 commit: the changes of one moment leave in one write, and an equal value sends none", async () => {
  const { doc, change, session, values } = openWindow();
  change("angle", 20);
  session.set("light", 0);
  change("name", "");
  await moment();
  expect(values()).toEqual([{ angle: 20, light: 0 }]);
  expect(doc.writes[0].options.diff).toBeUndefined();
});

test("3 order: two changes made while a write is in flight leave as one later write", async () => {
  const { doc, change, values } = openWindow();
  const release = doc.hold();
  change("angle", 20);
  await moment();
  change("name", "a");
  change("light", "0");
  await moment();
  expect(values()).toEqual([{ angle: 20 }]);
  release();
  await moment();
  expect(values()).toEqual([{ angle: 20 }, { name: "a", light: 0 }]);
});

test("4 own and outside: an update with another session's id changes the opening value and the field", async () => {
  const { doc, session, field, heard, change } = openWindow();
  change("angle", 20);
  await moment();
  expect(session.opening("angle")).toBe(10);
  doc.remote({ name: "theirs" }, { options: { [SESSION_OPTION]: "another" } });
  await moment();
  expect([session.opening("name"), field("name").value, session.edited("name")]).toEqual(["theirs", "theirs", false]);
  expect(heard.at(-1)).toMatchObject({ name: "name", value: "theirs", origin: "remote" });
});

test("5 outside change during a drag: the release saves the user's value, and close restores the other GM's", async () => {
  const { doc, drag, change, field, session, saved, values } = openWindow();
  drag("angle", 15);
  doc.remote({ angle: 40 });
  expect([field("angle").value, saved("angle"), session.opening("angle")]).toEqual(["15", 15, 40]);
  drag("angle", 16);
  change("angle", 16);
  await moment();
  expect(values()).toEqual([{ angle: 16 }]);
  await session.close();
  expect(saved("angle")).toBe(40);
});

test("6 action: it stands on close, and an earlier edit still restores", async () => {
  const { doc, change, session, saved, heard } = openWindow({ source: { flags: { mod: { opacity: 0.5 } }, ds: 0 } });
  change(OPACITY, 0.8);
  await session.act(async () => {
    expect(saved(OPACITY)).toBe(0.8);
    doc.remote({ ds: 1 }, { userId: "me" });
  });
  expect(heard.some(({ name, origin }) => name === "ds" && origin === "action")).toBe(false);
  await session.close();
  expect([saved(OPACITY), saved("ds")]).toEqual([0.5, 1]);
});

test("6 action: a field that was edited and then written by the action keeps the action's value", async () => {
  const { doc, change, session, saved, heard } = openWindow();
  change("angle", 20);
  await session.act(() => doc.remote({ angle: 90 }, { userId: "me" }));
  expect(heard.at(-1)).toMatchObject({ name: "angle", value: 90, origin: "action" });
  await session.close();
  expect(saved("angle")).toBe(90);
});

test("6 action: another GM's write during it is an outside change", async () => {
  const { doc, session, heard } = openWindow();
  await session.act(() => doc.remote({ angle: 90 }));
  await moment();
  expect(heard.at(-1)).toMatchObject({ value: 90, origin: "remote" });
});

test("6 action: a setting that is an action stands on close", async () => {
  const { change, session, saved } = openWindow({ schemas: [schemaOf("mod", [{ key: "opacity", stored: number, commit: "action" }])] });
  change(OPACITY, 0.2);
  await moment();
  await session.close();
  expect(saved(OPACITY)).toBe(0.2);
});

test("7 followers: a field that another client saved after an edit is restored with it", async () => {
  const { doc, change, session, saved, field } = openWindow({ source: { flags: { mod: { opacity: 0.5 }, "wall-profile": { top: 8 } } }, schemas: [schemaOf("mod", [{ key: "opacity", stored: number, follows: [TOP] }])] });
  change(OPACITY, 0.7);
  await moment();
  doc.remote({ [TOP]: 12 });
  expect([field(TOP).value, session.opening(TOP)]).toEqual(["12", 8]);
  await session.close();
  expect([saved(OPACITY), saved(TOP)]).toEqual([0.5, 8]);
});

test("7 followers: before the edit, the same field is an outside change", async () => {
  const { doc, change, session, saved } = openWindow({ source: { flags: { mod: { opacity: 0.5 }, "wall-profile": { top: 8 } } }, schemas: [schemaOf("mod", [{ key: "opacity", stored: number, follows: [TOP] }])] });
  doc.remote({ [TOP]: 12 });
  change(OPACITY, 0.7);
  await moment();
  await session.close();
  expect([saved(OPACITY), saved(TOP)]).toEqual([0.5, 12]);
});

const formData = { angle: 10, name: "", light: 20, flags: { mod: { enabled: true, opacity: 0.5 }, "wall-profile": { top: null } }, threshold: { light: null } };

test("8 submission: an untouched window sends none of its fields, and what Foundry added passes", () => {
  const { session } = openWindow();
  expect(session.submitData(formData)).toEqual({ threshold: { light: null } });
});

test("8 submission: only edited fields pass, and one submitted with the window closing stands", async () => {
  const { session, change, saved, doc } = openWindow();
  change("light", "0");
  const send = vi.fn((data, options) => doc.update(data, options));
  await session.submit({ ...formData, light: 0 }, {}, send);
  expect(send).toHaveBeenCalledWith({ light: 0, threshold: { light: null } }, { [SESSION_OPTION]: session.id });
  expect(await session.close()).toBe("kept");
  expect([saved("light"), saved(ENABLED)]).toEqual([0, undefined]);
});

test("8 submission: a drag not yet released is saved by it", async () => {
  const { session, drag, values } = openWindow();
  drag("angle", 15);
  await session.submit({ ...formData, angle: 15 }, {}, async () => {});
  expect(values()).toEqual([{ angle: 15 }]);
});

test("9 kept: a submit that throws keeps nothing, and close restores", async () => {
  const { session, change, saved } = openWindow();
  change("angle", 20);
  await expect(session.submit({ ...formData, angle: 20 }, {}, async () => { throw new Error("invalid"); })).rejects.toThrow("invalid");
  expect(await session.close()).toBe("restored");
  expect(saved("angle")).toBe(10);
});

test("9 kept: an edit made after a submit restores to what was submitted", async () => {
  const { session, change, saved, doc } = openWindow();
  change("angle", 20);
  await session.submit({ ...formData, angle: 20 }, {}, (data, options) => doc.update(data, options));
  change("angle", 30);
  await moment();
  await session.close();
  expect(saved("angle")).toBe(20);
});

test("10 restore: a save in flight at close is followed by one restoring write", async () => {
  const { doc, change, session, saved, values, heard } = openWindow();
  const release = doc.hold();
  change("angle", 20);
  change("name", "a");
  await moment();
  const closed = session.close();
  expect(session.state).toBe("closing");
  change("angle", 99);
  release();
  expect(await closed).toBe("restored");
  expect(await session.closed).toBe("restored");
  expect(values()).toEqual([{ angle: 20, name: "a" }, { angle: 10, name: "" }]);
  expect([saved("angle"), saved("name"), session.state]).toEqual([10, "", "closed"]);
  expect(heard.filter(({ origin }) => origin === "restore").map(({ name, value }) => [name, value])).toEqual([["angle", 10], ["name", ""]]);
});

test("10 restore: a field another GM changed after this window's last write keeps their value", async () => {
  const { doc, change, session, saved } = openWindow();
  change("angle", 20);
  change("name", "mine");
  await moment();
  doc.remote({ angle: 70 });
  await session.close();
  expect([saved("angle"), saved("name")]).toEqual([70, ""]);
});

test("10 restore: a drag never released goes back on this client, with no write", async () => {
  const { doc, drag, session, saved } = openWindow();
  drag("angle", 15);
  await session.close();
  expect([doc.writes, saved("angle")]).toEqual([[], 10]);
});

test("10 restore: flags the document lacked are taken out again, with the objects that came with them", async () => {
  const { doc, change, drag, session } = openWindow({ source: { animation: null } });
  const before = structuredClone(doc._source);
  drag(OPACITY, 0.4);
  change(OPACITY, 0.4);
  change(ENABLED, false);
  session.set("animation.type", "swing");
  await moment();
  doc.remote({ "animation.duration": 750 }, { options: { [SESSION_OPTION]: session.id } });
  await session.close();
  expect(doc._source).toEqual(before);
});

test("10 restore: another module's new flag beside a removed one stays", async () => {
  const { doc, change, session } = openWindow();
  change(OPACITY, 0.4);
  await moment();
  doc.remote({ "flags.mod.theirs": 1 });
  await session.close();
  expect(doc._source.flags).toEqual({ mod: { theirs: 1 } });
});

test("11 rejected save: the field takes the document's value again, subscribers hear it, and the user is told once", async () => {
  const { doc, drag, change, field, heard, told, saved, session } = openWindow();
  doc.refuse = new Error("no");
  drag("angle", 15);
  change("angle", 15);
  change("light", "0");
  await moment();
  expect([field("angle").value, field("light").value, saved("angle")]).toEqual(["10", "20", 10]);
  expect(heard.filter(({ origin }) => origin === "rejected").map(({ name, value }) => [name, value])).toEqual([["angle", 10], ["light", 20]]);
  expect([told, session.edited()]).toEqual([[["rejected", "no"]], false]);
});

test("11 rejected save: Foundry may answer with no document in place of an error", async () => {
  const { doc, drag, change, field, told, saved, session } = openWindow();
  doc.update = async () => undefined;
  drag("angle", 15);
  change("angle", 15);
  await moment();
  expect([field("angle").value, saved("angle"), told, session.edited()]).toEqual(["10", 10, [], false]);
});

test("11 rejected save: a drag that began meanwhile goes on, and its close goes back past the refused value", async () => {
  const { doc, drag, change, field, saved, session } = openWindow();
  const release = doc.hold();
  drag("angle", 15);
  change("angle", 15);
  await moment();
  drag("angle", 18);
  doc.refuse = new Error("no");
  release();
  await moment();
  expect([field("angle").value, saved("angle")]).toEqual(["18", 18]);
  await session.close();
  expect(saved("angle")).toBe(10);
});

test("12 failed restore: the user is told, and closed still answers restored", async () => {
  const { doc, change, session, told } = openWindow();
  change("angle", 20);
  await moment();
  doc.refuse = new Error("gone");
  expect(await session.close()).toBe("restored");
  expect([await session.closed, told]).toEqual(["restored", [["restore", "gone"]]]);
});

test("14 not live: values and changes are reported, nothing is sent or restored, and the form data passes whole", async () => {
  const { doc, drag, change, session, heard, saved } = openWindow({ live: false });
  drag("angle", 15);
  change("angle", 16);
  await moment();
  expect(heard.map(({ value, phase }) => [value, phase])).toEqual([[15, "input"], [16, "change"]]);
  expect([session.get("angle"), saved("angle"), session.submitData(formData)]).toEqual([16, 10, formData]);
  doc.remote({ angle: 16 }, { userId: "me" });
  await session.close();
  expect([doc.writes, saved("angle")]).toEqual([[], 16]);
});

test("not live: another user's change shows in the fields, so Update cannot send the value it replaced", () => {
  const { doc, field, drag, session } = openWindow({ live: false });
  doc.remote({ angle: 30, name: "theirs" });
  expect([field("angle").value, field("name").value, session.get("angle")]).toEqual(["30", "theirs", 30]);
  drag("angle", 31);
  doc.remote({ angle: 40 });
  expect(field("angle").value).toBe("31");
});

/* Values and fields */

test("two sessions on one document: each GM's edit survives the other's close", async () => {
  const first = openWindow(), second = openWindow({ document: first.doc });
  first.session.set("angle", 20);
  second.session.set("name", "b");
  await moment();
  expect([first.session.opening("name"), second.session.opening("angle")]).toEqual(["b", 20]);
  await first.session.close();
  expect([first.saved("angle"), first.saved("name")]).toEqual([10, "b"]);
});

test("a write that lands under a drag in progress leaves the drag's value", async () => {
  const { doc, change, drag, saved, session } = openWindow();
  const release = doc.hold();
  change("angle", 12);
  await moment();
  drag("angle", 18);
  release();
  await moment();
  expect([saved("angle"), session.get("angle")]).toEqual([18, 18]);
  await session.close();
  expect(saved("angle")).toBe(10);
});

test("a half-typed value waits: nothing is previewed until Foundry takes it", async () => {
  const { session, saved, heard } = openWindow();
  session.set("angle", "bad", "input");
  await moment();
  expect([saved("angle"), heard]).toEqual([10, []]);
});

test("a number box emptied under the caret waits for the next digit", () => {
  const { field, drag, saved } = openWindow();
  field("angle").focus();
  drag("angle", "");
  expect(saved("angle")).toBe(10);
});

test("a field left with no change event is saved, or let go when it came back to where it was", async () => {
  const { doc, field, drag, values, session } = openWindow();
  field("angle").focus();
  drag("angle", 15);
  field("angle").blur();
  await moment();
  expect(values()).toEqual([{ angle: 15 }]);
  field("angle").focus();
  drag("angle", 16);
  drag("angle", 15);
  field("angle").blur();
  await moment();
  expect(doc.writes).toHaveLength(1);
  doc.remote({ angle: 50 });
  expect([field("angle").value, session.opening("angle")]).toEqual(["50", 50]);
});

test("values are typed as the document keeps them, and an emptied flag is null", async () => {
  const { change, values } = openWindow({ source: { flags: { mod: { opacity: 1 } }, name: "x" } });
  change("light", "0");
  change(ENABLED, false);
  change(TOP, "");
  await moment();
  change(TOP, "12.5");
  await moment();
  expect(values()).toEqual([{ light: 0, [ENABLED]: false }, { [TOP]: 12.5 }]);
});

test("set shows the value, tells the page's own listeners, and saves once", async () => {
  const { session, field, form, values } = openWindow(), events = [];
  for (const type of ["input", "change"]) form.addEventListener(type, ev => events.push([type, ev.target.value]));
  session.set("light", 0);
  session.set("light", 0);
  await moment();
  expect([field("light").value, events, values()]).toEqual(["0", [["input", "0"], ["change", "0"]], [{ light: 0 }]]);
});

test("a listener that sets another field as the first one changes is heard", async () => {
  const { session, form, change, values } = openWindow();
  form.addEventListener("change", ({ target }) => { if (target.name === "angle") session.set("name", "follows"); });
  change("angle", 11);
  await moment();
  expect(values()).toEqual([{ angle: 11, name: "follows" }]);
});

test("subscribers hear exact names or a prefix, and one that left hears nothing", async () => {
  const { session, change } = openWindow(), exact = vi.fn(), prefix = vi.fn(), gone = vi.fn();
  session.subscribe(exact, ["angle"]);
  session.subscribe(prefix, ["flags.mod."]);
  session.subscribe(gone)();
  change("angle", 11);
  session.setMany({ [OPACITY]: 0.3, [ENABLED]: false });
  await moment();
  expect(exact).toHaveBeenCalledTimes(1);
  expect(prefix.mock.calls.map(([changes]) => changes.map(({ name }) => name))).toEqual([[OPACITY, ENABLED]]);
  expect(gone).not.toHaveBeenCalled();
});

test("an attached panel and the form show one value, whichever is edited", async () => {
  const { session, change, field, values } = openWindow();
  const panel = Object.assign(document.createElement("div"), { innerHTML: `<input type="number" name="angle">` }), box = panel.firstElementChild;
  document.body.append(panel);
  const detach = session.attach(panel);
  expect(box.value).toBe("10");
  change("angle", 12);
  expect(box.value).toBe("12");
  box.value = "14";
  box.dispatchEvent(new Event("change", { bubbles: true }));
  await moment();
  expect([field("angle").value, values()]).toEqual(["14", [{ angle: 14 }]]);
  detach();
  change("angle", 16);
  expect(box.value).toBe("14");
});

test("a picker of images is a field, though its type reads like an image button's", async () => {
  if (!customElements.get("file-picker")) customElements.define("file-picker", class extends HTMLElement { get name() { return this.getAttribute("name"); } get type() { return this.getAttribute("type"); } });
  const { field, form, session, values } = openWindow({ html: `<file-picker type="image" name="flags.mod.roof"></file-picker><input type="image" name="send">` });
  field("flags.mod.roof").value = "";
  expect(session.submitData({ flags: { mod: { roof: "" } } })).toEqual({});
  field("flags.mod.roof").value = "roof.webp";
  field("flags.mod.roof").dispatchEvent(new Event("change", { bubbles: true }));
  form.querySelector("[name=send]").dispatchEvent(new Event("change", { bubbles: true }));
  await moment();
  expect(values()).toEqual([{ "flags.mod.roof": "roof.webp" }]);
});

test("a field its module gave to another form is left alone", async () => {
  const { doc, form } = openWindow({ html: `<input type="number" name="sd-height-top" form="sd-detached">` });
  form.firstElementChild.dispatchEvent(new Event("change", { bubbles: true }));
  await moment();
  expect(doc.writes).toEqual([]);
});

test("a drag on the canvas reaches the fields, and its drop joins the opening values", async () => {
  const { doc, session, field, heard } = openWindow();
  session.mapMoved({ angle: 30 });
  await moment();
  expect([field("angle").value, doc.writes, session.get("angle")]).toEqual(["30", [], 10]);
  doc.remote({ angle: 30 }, { userId: "me" });
  await moment();
  expect(heard.map(({ origin, phase }) => [origin, phase])).toEqual([["map", "input"], ["map", "change"]]);
  expect([session.opening("angle"), session.edited("angle")]).toEqual([30, false]);
});

test("a drag on the canvas that is given up shows the saved value again", () => {
  const { session, field } = openWindow();
  session.mapMoved({ angle: 30 });
  session.mapMoved({ angle: 10 });
  expect(field("angle").value).toBe("10");
});

/* Stores */

/** Heights kept elsewhere and written as a pair. */
const heights = {
  read: (doc, name) => doc._source.bounds?.[name === "h-top" ? 1 : 0],
  toUpdate: (changes, doc) => ({ bounds: ["h-bottom", "h-top"].map((name, i) => (name in changes ? changes[name] : doc._source.bounds?.[i])) })
};
const heightSchema = { module: "mod", name: key => `h-${key}`, text: key => key, settings: ["bottom", "top"].map(key => ({ key, stored: number, store: "heights" })) };
const withHeights = () => openWindow({ source: { bounds: [0, 10] }, stores: { "mod.heights": heights }, schemas: [heightSchema], html: `<input type="number" name="h-bottom"><input type="number" name="h-top"><input type="number" name="angle">` });

test("a store writes its share of the one update, and restores through it", async () => {
  const { change, drag, session, values, doc } = withHeights();
  drag("h-top", 14);
  change("h-top", 15);
  change("angle", 20);
  await moment();
  expect(values()).toEqual([{ angle: 20, bounds: [0, 15] }]);
  await session.close();
  expect(doc._source).toMatchObject({ bounds: [0, 10], angle: 10 });
});

test("another GM's change of a stored value joins the opening value of that field alone", async () => {
  const { change, session, doc } = withHeights();
  change("h-top", 15);
  await moment();
  doc.remote({ bounds: [3, 15] });
  expect([session.opening("h-bottom"), session.opening("h-top")]).toEqual([3, 10]);
  await session.close();
  expect(doc._source.bounds).toEqual([3, 10]);
});

test("Update sends a stored field through its store and keeps its form name out", () => {
  const { change, session } = withHeights();
  change("h-top", 15);
  expect(session.submitData({ "h-top": 15, "h-bottom": 0, angle: 10 })).toEqual({ bounds: [0, 15] });
});

test("Update sends an emptied stored field as empty, whatever its field shows", () => {
  const { change, session } = withHeights();
  change("h-top", 15);
  expect(session.submitData({ "h-top": null, "h-bottom": 0 })).toEqual({ bounds: [0, null] });
});

test("a store id used twice throws, and so does a setting whose store is missing", () => {
  const { session } = withHeights();
  expect(() => session.registerStore("mod.heights", heights)).toThrow("mod.heights");
  expect(() => session.learn({ ...heightSchema, module: "other" })).toThrow("heights");
});

test("a field left out for a stand-in is neither saved nor sent", async () => {
  const { session, change, doc } = openWindow();
  const back = session.leaveOut(["angle"]);
  change("angle", 20);
  await moment();
  expect([doc.writes, session.submitData({ angle: 20 })]).toEqual([[], {}]);
  back();
  change("angle", 21);
  await moment();
  expect(doc.writes).toHaveLength(1);
});

/* The Preview switch, redraws and rebasing */

test("held: the document goes back for everyone while the edits wait, marked, and released they are written again", async () => {
  const { session, change, drag, field, saved, form } = openWindow();
  change("angle", 20);
  await moment();
  drag("light", "0");
  session.hold(true);
  await moment();
  expect([saved("angle"), saved("light"), field("angle").value, field("light").value]).toEqual([10, 20, "20", "0"]);
  expect(form.querySelectorAll("[data-panel-waiting]")).toHaveLength(4);
  change("name", "later");
  await moment();
  expect(saved("name")).toBe("");
  session.hold(false);
  await moment();
  expect([saved("angle"), saved("light"), saved("name"), form.querySelectorAll("[data-panel-waiting]").length]).toEqual([20, 0, "later", 0]);
  await session.close();
  expect([saved("angle"), saved("light"), saved("name")]).toEqual([10, 20, ""]);
});

test("held and then submitted, the waiting edits are kept", async () => {
  const { session, change, saved, doc } = openWindow();
  change("angle", 20);
  session.hold(true);
  change("name", "n");
  await session.submit({ ...formData, angle: 20, name: "n" }, {}, (data, options) => doc.update(data, options));
  await session.close();
  expect([saved("angle"), saved("name")]).toEqual([20, "n"]);
});

test("a rebased field keeps its value on close", async () => {
  const { session, change, saved } = openWindow();
  change("angle", 20);
  change("name", "a");
  session.rebase(["angle"]);
  await moment();
  await session.close();
  expect([saved("angle"), saved("name")]).toEqual([20, ""]);
});

test("after a redraw a field shows the change still on its way, and what arrived while it was out of the page", async () => {
  const { session, doc, form, change, field } = openWindow();
  doc.hold();
  change("angle", 20);
  session.suspend();
  doc.remote({ name: "theirs" });
  form.innerHTML = `<input type="number" name="angle" value="10"><input type="text" name="name" value="">`;
  session.redrawn();
  expect([field("angle").value, field("name").value]).toEqual(["20", "theirs"]);
});

const ROW = `<div class="m-row"><input type="range" class="slider"><input type="text" class="box"><input type="number" name="angle" value="10" hidden></div><input type="text" name="name" value="">`;

test("a value that a box hands over as a redraw takes it out of the page is previewed, and saved when the box is left", async () => {
  const { session, doc, form, change, saved } = openWindow({ html: ROW });
  form.querySelector(".box").focus();
  session.suspend();
  change("angle", 20);
  change("name", "drawn by a script");
  expect(session.isTyping("angle")).toBe(true);
  session.redrawn();
  await moment();
  expect([saved("angle"), saved("name"), doc.writes]).toEqual([20, "", []]);
  form.querySelector('[name="name"]').focus();
  await moment();
  expect(doc.writes.map(({ changes }) => changes)).toEqual([{ angle: 20 }]);
});

test("a redraw ends a slider's drag, and its value is saved", async () => {
  const { session, form, drag, values } = openWindow({ html: ROW });
  form.querySelector(".slider").focus();
  drag("angle", 15);
  session.suspend();
  session.redrawn();
  await moment();
  expect(values()).toEqual([{ angle: 15 }]);
});

test("a deleted document takes no write", async () => {
  const doc = new FakeDocument({ angle: 10 }), { LiveSession } = await import("../session/index.js");
  let there = true;
  const session = new LiveSession({ document: doc, live: true, operators, writable: () => there });
  session.set("angle", 20);
  await moment();
  there = false;
  await session.close();
  expect(doc.writes).toHaveLength(1);
});

test("8 submission: a hidden input that a script changed is sent, and one left as it was drawn is not", async () => {
  const { form, field, session, doc } = openWindow({ html: `<input type="hidden" name="flags.tagger.tags" value="old"><input type="hidden" name="flags.mod.role" value="source">` });
  const formData = tags => ({ flags: { tagger: { tags }, mod: { role: "source" } } });
  field("flags.tagger.tags").value = "drawn";
  await moment();
  expect(session.submitData(formData("drawn"))).toEqual({});
  field("flags.tagger.tags").value = "drawn,lamp";
  expect(session.submitData(formData("drawn,lamp"))).toEqual({ flags: { tagger: { tags: "drawn,lamp" } } });
  session.redrawn();
  await moment();
  expect(session.submitData(formData("drawn,lamp"))).toEqual({ flags: { tagger: { tags: "drawn,lamp" } } });
  form.innerHTML = `<input type="hidden" name="flags.tagger.tags" value="again">`;
  session.redrawn();
  await moment();
  expect(session.submitData({ flags: { tagger: { tags: "again" } } })).toEqual({});
  expect(doc.writes).toEqual([]);
});
