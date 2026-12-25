import { once } from "./once.js";
import { CardControl } from "./preview-control.js";

/** One CardControl for each open sheet, and which sheet was used last. */
export function createControls({ attempt, ...parts }) {
  const controls = new Map();   // app -> CardControl
  const recent = [];            // least recently used first
  const watchers = new Set();
  const wrapped = Symbol("closeCommits");

  /**
   * A step still waiting for its change is committed as close() is called. Later is too late: _preClose takes a
   * placeable sheet's preview away, and Foundry has no hook before it. A sheet closed because its document (or the
   * scene it's in) was deleted has nothing left to save to.
   */
  function commitOnClose(app) {
    if (typeof app?.close !== "function" || !once(app, wrapped)) return;
    const close = app.close;
    app.close = function (options, ...rest) {
      const ctl = controls.get(app);
      if (String(options?.renderContext ?? "").startsWith("delete")) ctl?.forget(); else ctl?.commit();
      return close.call(this, options, ...rest);
    };
  }

  function controlFor(app) {
    if (!controls.has(app)) { controls.set(app, new CardControl(app, { attempt, ...parts })); commitOnClose(app); }
    return controls.get(app);
  }
  const activeControl = () => recent.findLast(ctl => ctl.alive) ?? null;
  const leaveRecent = ctl => { const i = recent.indexOf(ctl); if (i >= 0) recent.splice(i, 1); };
  function tell() {
    const ctl = activeControl();
    for (const fn of [...watchers]) attempt("", () => fn(ctl));
  }

  /** This sheet was used (rendered, clicked, focused): the window follows it. */
  function touchControl(ctl) {
    if (!ctl) return;
    const was = activeControl();
    leaveRecent(ctl);
    recent.push(ctl);
    if (was !== ctl) tell();
  }
  /** The sheet closed: its controller goes; the window moves to the sheet used before (or none). Idempotent. */
  function dropControl(app) {
    const ctl = controls.get(app);
    if (!ctl) return;
    controls.delete(app);
    const was = activeControl();
    leaveRecent(ctl);
    ctl.close();
    if (was === ctl) tell();
  }
  const onActiveControl = fn => { watchers.add(fn); return () => watchers.delete(fn); };
  // Foundry fires close<Class> for every class up the chain, ApplicationV2 included: a closed sheet drops itself.
  globalThis.Hooks?.on?.("closeApplicationV2", app => dropControl(app));

  return { controlFor, activeControl, touchControl, dropControl, onActiveControl };
}
