import { createKit } from "../components/index.js";

const kit = createKit({ prefix: "pk", storeKey: "panel-kit.gallery" });
const { ui } = kit;
const form = document.querySelector("form");
const app = { element: document.querySelector(".application"), setPosition() {} };

const WORDS = {
  fit: "Fit", fitHint: "A select with a default: blank follows it.", fit_stretch: "Stretch", fit_cover: "Cover",
  size: "Size", sizeHint: "A plain slider, blank at its default.", gap: "Gap", gapHint: "mid puts 1 at the middle.",
  spin: "Spin", spinHint: "symmetric puts 0 in the middle.", speed: "Spin speed", speedHint: "needs: dims while Spin is 0.",
  angle: "Angle", angleHint: "dial: an arm on a circle.",
  opacity: "Opacity", opacityHint: "scale shows 0 to 1 as a percentage.", range: "Range", rangeHint: "none makes the far right blank.", range_none: "Infinite",
  height: "Height", heightHint: "free takes a value past the slider.", scale: "Scale", scaleHint: "pair, with a link.", scaleLink: "Keep both the same",
  tint: "Tint", tintHint: "A colour, blank at its default.", solid: "Solid", solidHint: "A tick.", image: "Image", imageHint: "A file.",
  tile: "Cover only", tileHint: "types: dims unless Fit is Cover."
};
const FIELDS = [
  { key: "fit", options: ["stretch", "cover"], default: "stretch" },
  { key: "tile", min: 0, max: 1, step: 0.1, default: 0, types: "cover" },
  { key: "size", min: 0, max: 10, step: 0.5, default: 4, unit: "ft" },
  { key: "gap", min: 0, max: 10, step: 0.01, default: 1, mid: 1 },
  { key: "spin", min: -90, max: 90, step: 1, default: 0, mid: 10, symmetric: true, unit: "°" },
  { key: "angle", dial: true, default: 0 },
  { key: "speed", min: 0, max: 5, step: 0.1, default: 1, needs: "spin" },
  { key: "opacity", min: 0, max: 1, step: 0.05, default: 0.5, scale: 100, unit: "%" },
  { key: "range", min: 0, max: 100, step: 1, mid: 10, none: true },
  { key: "height", min: 0, max: 100, step: 1, mid: 10, free: true, unit: "ft" },
  { key: "scale", pair: ["scaleX", "scaleY"], step: 0.05, default: 1, link: true },
  { key: "tint", colour: true, default: "#cc8844" },
  { key: "solid", tick: true, default: true },
  { key: "image", file: true, placeholder: "none" }
];

const fields = ui.section("gallery:fields", "Field descriptions", ui.grid(kit.rows.fields("", {}, FIELDS, { text: key => WORDS[key] })),
  { icon: "fa-solid fa-list", hint: "One row per kind, from rows.fields." });
const parts = ui.section("gallery:parts", "Section parts", [
  ui.note("A note under the legend."), ui.note("A warning.", { tone: "warning", icon: "fa-solid fa-triangle-exclamation" }),
  ui.sub("gallery:sub", "Sub-group", ui.row("Name", "ui.text", ui.text("name", "", { placeholder: "Unnamed" })) + ui.row("Seed", "ui.number with a button", ui.number("seed", 1, { min: 0, step: 1, after: ui.button("", { icon: "fa-solid fa-dice", hint: "Reroll" }) })), { hint: "ui.sub", note: "a note" }),
  ui.sub("gallery:na", "Dimmed sub-group", ui.row("Blend", "ends", ui.range("blend", 0.5, { min: 0, max: 1, step: 0.1, ends: ["Soft", "Hard"] })), { cls: "dimmed" }),
  ui.actions(ui.button("Reset", { icon: "fa-solid fa-rotate-left" }), ui.button("Save", { icon: "fa-solid fa-floppy-disk", hint: "ui.actions" }))
].join(""), { icon: "fa-solid fa-shapes", toggle: { name: "enabled", checked: true, hint: "The legend's switch" } });

kit.installStyles();
form.append(fields, parts);
for (const section of [fields, parts]) { ui.finish(app, section); kit.menu.basic(section); }
kit.followSelect(app.element, fields, '[name="fit"]');
kit.dim(parts.querySelector(".dimmed"), "gallery", true);
