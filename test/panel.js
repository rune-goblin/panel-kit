import { createKit } from "../components/index.js";

export const kit = createKit({ prefix: "pk", storeKey: "pk.collapsed" });

/** A sheet as Foundry keeps it: the window element lasts, and each redraw replaces its form's contents. */
export function openSheet() {
  document.body.innerHTML = `<div class="application"><form></form></div>`;
  const element = document.querySelector(".application");
  return { element, form: element.querySelector("form"), setPosition() {} };
}

export function drawSection(app, rows, key = "pk:test") {
  app.form.innerHTML = `<fieldset class="pk-section" data-pk-key="${key}"><legend>Test</legend><div class="pk-grid">${rows}</div></fieldset>`;
  const section = app.form.firstElementChild;
  kit.ui.finish(app, section);
  return section;
}

export const field = (root, name) => root.querySelector(`[name="${name}"]`);

export function type(el, value) {
  el.value = value;
  for (const kind of ["input", "change"]) el.dispatchEvent(new Event(kind, { bubbles: true }));
}

/** Counts the listeners an element still holds. */
export function countListeners(element) {
  let held = 0;
  const add = element.addEventListener;
  element.addEventListener = function (kind, listener, options) {
    held++;
    options?.signal?.addEventListener("abort", () => held--);
    return add.call(this, kind, listener, options);
  };
  return () => held;
}
