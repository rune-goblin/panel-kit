// Panel Kit 4 – Live editing guided test: one real wall and one real light. Build it with `npm run guide` in the kit.
(async () => {
  const test = "Panel Kit 4 – Live editing", ID = "panel-kit-fixture";
  if (!game.user.isGM) return ui.notifications.warn(`${test}: GM only.`);
  const guided = game.modules.get("guided-test");
  if (!guided?.active || !game.modules.get(ID)?.active) return ui.notifications.error(`${test}: needs the Guided Test and Panel Kit Fixture modules. Build it with npm run guide.`);
  // Their present releases save these windows themselves.
  const neighbours = ["wall-profile", "penumbra", "slow-doors", "wall-murals"].filter(id => game.modules.get(id)?.active);
  if (neighbours.length) {
    await game.settings.set("core", "moduleConfiguration", { ...game.settings.get("core", "moduleConfiguration"), ...Object.fromEntries(neighbours.map(id => [id, false])) });
    return { reload: true };
  }

  const size = `flags.${ID}.size`, AT = { left: 650, top: 60 };
  const sheet = (type, id) => ({ do: "sheet", type, id, position: AT });
  const close = { do: "close" };
  const field = (name, value) => ({ do: "field", name, value });
  const data = darkness => ({
    width: 2000, height: 1200, padding: 0, grid: { size: 100, distance: 5, units: "ft" }, tokenVision: false, fog: { mode: CONST.FOG_EXPLORATION_MODES.DISABLED },
    environment: { darknessLevel: darkness, globalLight: { enabled: false } }
  });
  const text = (words, x, y) => ({ x, y, shape: { type: "r", width: 260, height: 40 }, strokeWidth: 0, fillType: 0, strokeColor: "#ffffff", fillColor: "#ffffff", text: words, fontSize: 26, textColor: "#ffffff", interface: true });

  const wall = {
    key: "wall", title: "A wall's window", data: data(0),
    make: async scene => {
      await scene.createEmbeddedDocuments("Wall", [{ c: [1300, 300, 1300, 800], flags: { "guided-test": { id: "wall" } } }]);
      await scene.createEmbeddedDocuments("Drawing", [text("Wall", 1170, 230)]);
    },
    baseline: [close, { do: "update", type: "Wall", id: "wall", changes: { [size]: 0 } }, { do: "pan", x: 820, y: 550, scale: 1 }],
    steps: [
      {
        title: "A drag shows on the map", conditions: "The wall's window is open and Size is 0.", you: "In Test section, drag the Size slider to the right and keep the button held.",
        expect: "A blue bar on the wall, under the word Wall, grows thicker while the slider moves.", pass: "The bar follows the slider.", fail: "The bar appears only on release, or never.",
        setup: [sheet("Wall", "wall")]
      },
      {
        title: "A drag saves once, at rest", conditions: "The wall's window is open and Saves reads 0.", you: "Drag the Size slider, hold it for a moment, then let go.",
        expect: "The Saves line reads 0 while the slider is held and 1 after you let go.", pass: "It reads 0, then 1.", fail: "It counts while the slider is held, or passes 1.",
        setup: [sheet("Wall", "wall")]
      },
      {
        title: "Close restores the wall", conditions: "Size was set to 60 in the open window, so the wall has a thick blue bar.", you: "Press Close the window.",
        expect: "The blue bar leaves the wall as the window closes.", pass: "The bar is gone.", fail: "The bar stays.",
        setup: [sheet("Wall", "wall"), field(size, 60)], press: [{ label: "Close the window", actions: [close], back: { label: "Open it and set Size to 60", actions: [sheet("Wall", "wall"), field(size, 60)] } }]
      },
      {
        title: "Update keeps the wall", conditions: "Size was set to 60 in the open window, so the wall has a thick blue bar.", you: "Click Update at the foot of the wall's window.",
        expect: "The window closes and the thick blue bar stays on the wall.", pass: "The bar stays.", fail: "The bar leaves, or the window stays open.",
        setup: [sheet("Wall", "wall"), field(size, 60)]
      }
    ]
  };

  const DIM = 0.1, BRIGHT = 1;
  const light = {
    key: "light", title: "A light's window", data: data(1),
    make: async scene => {
      await scene.createEmbeddedDocuments("AmbientLight", [{ x: 1350, y: 550, config: { dim: 15, bright: 8, color: "#ff2200", alpha: DIM }, flags: { "guided-test": { id: "light" } } }]);
    },
    baseline: [close, { do: "update", type: "AmbientLight", id: "light", changes: { "config.alpha": DIM } }, { do: "pan", x: 820, y: 550, scale: 1 }],
    steps: [
      {
        title: "A drag shows on the map", conditions: "The light's window is open and Color Intensity is 0.1.", you: "Scroll down to Color Intensity, then drag its slider to the right and keep the button held.",
        expect: "The light on the map turns a deeper red while the slider moves.", pass: "The colour follows the slider.", fail: "The colour changes only on release, or never.",
        setup: [sheet("AmbientLight", "light")]
      },
      {
        title: "Close restores the light", conditions: "Color Intensity was set to 1 in the open window, so the light is deep red.", you: "Press Close the window.",
        expect: "The light goes back to a faint red as the window closes.", pass: "The red is faint.", fail: "The light stays deep red.",
        setup: [sheet("AmbientLight", "light"), field("config.alpha", BRIGHT)], press: [{ label: "Close the window", actions: [close], back: { label: "Open it and set intensity to 1", actions: [sheet("AmbientLight", "light"), field("config.alpha", BRIGHT)] } }]
      },
      {
        title: "Update keeps the light", conditions: "Color Intensity was set to 1 in the open window, so the light is deep red.", you: "Click Update Ambient Light at the foot of the light's window.",
        expect: "The window closes and the light stays deep red.", pass: "The light stays deep red.", fail: "The light goes back to a faint red, or the window stays open.",
        setup: [sheet("AmbientLight", "light"), field("config.alpha", BRIGHT)]
      }
    ]
  };

  return guided.api.build({ test, report: { modules: [ID], settings: [], calls: [] }, scenes: [wall, light] });
})();
