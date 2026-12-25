import { fieldsNamed, rowOf } from "../session/fields.js";
import { firstIn, lastIn, partOf } from "./places.js";

/** @import { Adapter } from "./window.js" */

/** @type {Adapter} */
export const light = {
  kind: "light",
  documentName: "AmbientLight",
  sheet: "AmbientLightConfig",
  places: ["head", "placement", "appearance", "end", "footer"],
  anchor(root, place, placed) {
    const tabs = partOf(root, "tabs"), basic = partOf(root, "basic");
    if (place === "footer") return firstIn(partOf(root, "footer"));
    if (place === "head") return tabs ? { before: tabs } : firstIn(basic);
    const elevation = place === "placement" ? rowOf(fieldsNamed(root, "elevation")[0]) : null;
    return elevation ? { after: elevation } : lastIn(basic, placed);
  },
  oldSection(root, { module }) {
    return module === "wall-profile" ? rowOf(fieldsNamed(root, "flags.wall-profile.rangeTop")[0]) : null;
  },
  shape: ({ x, y, rotation, config }) => ({ x, y, rotation, "config.dim": config.dim, "config.bright": config.bright })
};
