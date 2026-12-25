import { foldCss } from "../components/folds.js";
import { WAITING } from "../session/index.js";

export const HIDE = "data-panel-hide";
export const DIM = "data-panel-dim";
export const SECTION = "data-panel-section";

const CSS = `${foldCss("panel")}
[data-panel-collapse] { cursor: pointer; user-select: none; }
fieldset.panel-collapsed { padding-bottom: 0 !important; border-bottom-color: transparent !important; border-inline-color: transparent !important; }
fieldset.panel-collapsed > :not(legend), .panel-hidden-by-header { display: none !important; }
[${HIDE}] { display: none !important; }
[${SECTION}] { display: contents; }
[${DIM}]:not([${SECTION}]), [${SECTION}][${DIM}] > * { opacity: 0.45; }
[${WAITING}] { font-style: italic; }
.panel-footer-row { display: flex; align-items: center; gap: 0.4rem; }
.panel-footer-row > button[type="submit"] { flex: 1; }
.panel-footer-switch { display: inline-flex; align-items: center; gap: 0.3rem; flex: 0 0 auto; white-space: nowrap; margin: 0 0.5rem 0 0; cursor: pointer; }
.panel-footer-switch input { margin: 0; }
`;

/** Foundry copies the first document's style sheets into a detached window as it opens. @param {Document} [page] */
export function installStyle(page = document) {
  const id = "panel-host-1";
  if (!page.getElementById(id)) page.head.append(Object.assign(page.createElement("style"), { id, textContent: CSS }));
}
