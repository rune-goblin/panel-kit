# Panel kit 4: one live editing behaviour for the lighting and wall suite

**Objective:** one library and UI kit for extending Foundry's lighting and wall controls, shared by Penumbra, Slow Doors, Wall Murals, Wall Profile and later Heightmaps. It covers two things the modules each solve alone today: attaching to Foundry's windows, and carrying an edit from a control to the map and the saved data.

**Approach:** build the fix directly, in steps that each ship. The decisions that the first draft's probe was to inform are made, and the designs come from code that works today. One question stays open, the worth of Svelte and a build step, and one small trial answers it without holding anything else up. Step 1 is done and approved. Work starts at step 2, under the rules in *Execution*.

**Live editing is the feature to keep.** While a window is open, the light, wall or door on the map stays the real one. The user drags it, aims it and changes its fields, and lights, shadows, doors and murals answer at once. Every module added this to Foundry, each in its own code:
- Penumbra edits the light itself, so it stays draggable and aimable, where Foundry's draft hides it behind a copy.
- Slow Doors saves each field as it changes, and its Loop switch runs the real door.
- Wall Murals redraws the mural and its shadows on the map as a field moves.
- Wall Profile applies each height as it is typed.

The kit's task is to give all four one shared way of doing it. Every part of this plan serves that behaviour, and a design that weakens it in any module fails.

**Review:** 2026-12-25, against the code of kit 3.0.0, Wall Murals 0.77.0, Slow Doors 2.1.0, Penumbra 2.6.0, Wall Profile 2.0.1 and Foundry 14.371. The review's changes are folded into the text, and the last two sections list them. A follow-up review the same day read the contracts against the same code, and the contracts were revised to answer it and then approved. Claims marked *(read)* come from reading code and still need a run in Foundry.

## Background
- **Foundry VTT 14** is a virtual tabletop that runs in the browser. Its windows are `ApplicationV2` classes that draw Handlebars templates. A redraw replaces each template part's element, so anything a module added inside that part is lost. The wall window has one part for its whole body. The light window has one part per tab.
- **Foundry's own draft.** The wall and light windows extend `PlaceableConfig`. It keeps `_preview`, a copy of the document. Every `change` in the form updates the copy and the map on this screen, a redraw draws the form from the copy, Update saves the form, and close discards the copy. Every named field in the form takes part, a module's `flags.*` fields included.
- **The modules:** Penumbra extends the light window, and adds to the token, scene and settings windows. Slow Doors and Wall Murals both extend the wall window (`WallConfig`). Wall Profile, which all three require, adds height fields to the wall, light, token, scene and sound windows. Other authors' modules add to these windows too (Tagger, Monk's Wall Enhancement, Perceptive).
- **Panel kit 3.0.0** is the shared npm dependency, pinned by git tag, about 3,600 lines. `lib/` is pure functions, `foundry/` holds helpers that need Foundry, and `components/` builds the interface from HTML strings in plain JavaScript. Each module carries its own copy under its own class prefix, so two modules on different kit versions run side by side. The kit and the modules have no build step today; adding one is agreed, and it reverses the decision of 2026-12-20 recorded in Penumbra's `docs/architecture.md`.
- **Size of the interface code:** Wall Murals 1,186 lines, Slow Doors 1,241, Penumbra 3,755. That is 16 to 19% of each module.
- **Kit 4.0.0** will be the new kit. Kit 3.0.x takes fixes only.

## Findings in today's code
- **Every module bypasses Foundry's draft, each in its own way.**
  - Penumbra turns the draft off for every light window (`DEFAULT_OPTIONS.preview = false` and five libWrapper wraps), saves each committed change to the light, previews drags on one screen, and writes the opening values back on close.
  - Slow Doors saves each of its fields at once with `render: false` and detaches them from the form. Its `liveWallConfig` setting (default on) also saves every other named field in the window at once, Wall Murals' fields included. Wall Profile's `applyImmediately` (default on) does the same when Slow Doors stands aside.
  - Wall Murals keeps its own map of unsaved values for the map preview and saves through the Update button. With the two settings above at their defaults its fields save at once anyway. Its Foundry specs turn both settings off first.
- **A redraw loses unsaved mural edits** *(read)*. Wall Murals rebuilds its section from the saved flags, while Foundry draws its own rows from the draft.
- **Three ways to attach.** Each module has its own code for placing sections, surviving redraws, keeping order and cleaning up. In the wall window Slow Doors and Wall Murals each run a `MutationObserver` on the same form and move sections until both settle. Ordering against other modules rests on a microtask in one module and a zero-delay timer in the other.
- **Modules find each other by page markup.** Wall Murals locates Slow Doors' sections and wall-top row by CSS selector, then disables that row. Wall Profile learns which fields Slow Doors owns from a CSS class. Slow Doors hides Wall Profile's section and disables its inputs.
- **The named field is today's contract.** Foundry's submit and draft, Slow Doors' and Wall Profile's saving, Penumbra's live saving, the kit's preview card and its pop-out panel, and the Foundry specs all find a field by its `name` and act through `input` and `change` events.
- **Settings are described more than once.** Each module has a `core/flag-schema.js` with kind, default and stored limits. The rows repeat the limits and sometimes narrow them on purpose (a mural's rotation is stored to ±360 and offered to ±180). Words come from `lang/en.json` by key. Slow Doors also keeps a hand-written reader for speed.
- **Two faults found on the way** *(read)*: two GMs with one light open can undo each other's edits on close, because Penumbra's snapshot skips updates that carry its own option; and a mural's `glow` flag has no row, so the map preview shows it at its default.

## Architecture
From the bottom up. Each part imports only from the parts below it, and a test enforces that. Parts 1 to 4 are plain JavaScript with no framework import.

1. **`lib/`: pure code.** Maths, limits, snapping, motion, and the settings schema's shape and helpers. A module's `core/` reads its schema on hot paths, and the modules' dependency tests allow only the kit's `lib/` there.
2. **`foundry/`: Foundry adapters.** Today's rendering helpers, plus wrappers for Foundry's file picker, colour picker, menus and dialogs. Code that depends on a Foundry version lives here.
3. **Window host.** One per open window, shared by every module in it. One adapter each for the wall and light windows first; token, scene and settings follow when a module moves there. It offers:
   - named places in a fixed order, and a wrapper element per section that it keeps through a redraw and removes on close;
   - handles to any named field, Foundry's or a module's, with `lock`, `hide` and `dim`, each under a reason so that two modules can act on one row;
   - a module's section by its id, and the right to stand in for another section (Slow Doors' heights for Wall Profile's);
   - the window's own treatment: restoring on close, compact layout, pinned head and footer, scroll keeping and duplicate removal.
4. **Edit session.** One per open window, created by the host. It is a thin layer over the form and Foundry's draft:
   - `get`, `set` with an `input` or `change` phase, `subscribe`, the opening values, and `rebase` for the fields that an action wrote (a preset, a type change, Loop);
   - every named field in the form belongs to it, whoever drew the field, so Foundry's rows and other authors' rows follow the same saving rule;
   - the values are the real document's. Penumbra does this today by making the sheet's `_preview` the light itself, and Slow Doors and Wall Profile by writing each change to the wall. The object stays on the map, and a change made there (a dragged light, a moved target, a radius handle) reaches the window's fields through the session;
   - the session keeps no second copy of a saved value. It holds only a drag in progress, which previews on this screen until it rests. Scene and settings windows edit no placed object, so there the session keeps its own values until Foundry's button saves them. Wall Profile's Live Wall Points already keeps the real wall on the map, by handing Foundry an undrawn copy, and the wall adapter takes that over;
   - a field may name its own writer, for a value stored outside the document's own data path (wall heights go through Wall Profile's `wallBoundsUpdate`);
   - each section hands its schema to the host as it joins, and the session reads from it the field names, the stores and the actions. Two sections that claim one field name fail at registration;
   - one saving rule, live (see Decisions), one batched write per window, and outside changes pushed into the fields that this window has left alone;
   - a field previewed by `input` is saved on `change` even when the value equals the preview, with Foundry's diff off, as Penumbra's session does today. The contract's rule that an equal value does nothing would otherwise drop the save when a slider is released;
   - writes leave one at a time, in order, and each carries the session's id. The session knows its own writes by that id, and another GM's write counts as an outside change;
   - the session prepares what Update sends (see Decisions).
   - Effects on the map stay in each module, as subscribers.
5. **Components.** Section, row, slider, pair, choice, colour, file, icon, preview card, macro list. Each renders a real named field inside Foundry's form, takes its value from the session and answers with native `input` and `change` events. They know nothing about Foundry's windows. Today's string components serve steps 1 to 4. Svelte 5 replaces them if the trial says yes (see Decisions).
6. **Modules.** Each supplies its schema, its sections and its effects on the map.

### Schema
- **Two levels.** Stored facts: key, kind, default, stored limits. Shown facts: control, step, curve, unit, offered limits, and the rule that greys the row out. A row may offer less than the store takes.
- **Any shown fact may be a function** of the session's values and the window: Door Top's range follows Door Bottom, a default follows the door type or a world setting, a unit comes from the scene's grid, a choice list changes with the light's type, a blank field shows another field's value.
- **A blank follows the default,** as in kit 3.
- **The schema stays in its module.** The kit holds no content. Words stay in `lang/en.json`, found by key.
- **Hand-written readers stay** where speed needs them, and a test holds each to the schema.
- **A setting names the fields that follow it.** A mural's Fit "Wall height from image" makes the active GM's client save the wall's top. The session records the opening value of each such field when its setting is first edited, and close restores it with the setting.

### Rules
- A module asks the window host for another module's section, or to lock a field. It never searches the page for it.
- The named field is the public contract. A component reacts to a value set from outside and to events it did not fire. Field names and saved data keep their current shape, and the modules' public APIs do too.
- Only plain data, DOM elements and callbacks cross from one module's copy of the kit to another's. Svelte's reactive state works inside one copy of its runtime, so the host and session expose `subscribe`, and each copy wraps that for its own components.
- The wall window is wrapped through hooks, because three of our modules and other authors' share it. The host lifts its sections out on `preRenderWallConfig` and puts them back on `renderWallConfig`.
- The light window gets a subclass of Foundry's `AmbientLightConfig`, registered as the default sheet. This is a new way of attaching for Penumbra, which uses hooks and wraps today. The subclass owns the draft and adds the Gobo and Volumetrics tabs as real parts. Foundry's own rows keep their templates and names, and `renderAmbientLightConfig` still fires for other modules. Wall Profile anchors on the `walls` and `elevation` rows there.
- Our own windows (preview window, performance panel) are an `ApplicationV2` frame around one Svelte mount, so Foundry still manages position, stacking and detaching.
- Foundry's `<file-picker>` and `<color-picker>` stay. Setting a picker's value fires Foundry's change events, and moving a picker rebuilds it. An adapter sets a value only when it differs, and never while the window closes. Slow Doors had this bug.
- One icon set covers the panels, and a module swaps an icon by name. Icons on the map, such as door controls, stay in each module's canvas code.

## Scope of the live rule
- **GM only** (decided by Mark, 2026-12-25), in the wall window as in the light window. A player who owns a wall or light gets Foundry's own saving. Slow Doors changes here: it saves live for any owner today.
- **Wall and light windows.** Every field in them is live, and close restores.
- **Token, scene, sound and settings windows** keep Foundry's own saving for now. Many other modules and the game system share the token window, and nothing in this plan needs it changed.

### Behaviour changes by module
- **Penumbra.** No change for the user in the light window. Live colour picking stops acting on other modules' windows. Its session code moves into the kit as the model for the others, the subclass replaces the five wraps and the global `preview = false`, and the two-GM fault is fixed. One change: close restores an edit made before a type change or a preset, which today's whole-light rebase keeps.
- **Slow Doors.** Closing the wall window without Update restores every field edited in it. `liveWallConfig` goes. Its own throttles and its saving of other modules' fields move to the session. A dragged slider previews on the GM's screen and saves once at rest. Today it saves several times during the drag, so other screens will see the door change at the end of a drag.
- **Wall Profile.** Closing without Update restores the heights. `applyImmediately` goes. Live Wall Points is always on: the real wall stays on the map with its points draggable, and that setting goes too. Advanced lighting is required, and its tick and world setting go. It stops asking `appliesWallChanges` and `ownsConfigField`, because one session saves every field. Slow Doors and Wall Murals keep answering those questions for one release, for an old Wall Profile beside them (see step 3).
- **Wall Murals.** Its fields save live by the session itself, where today they depend on Slow Doors' or Wall Profile's setting. Close restores them. An unsaved edit survives a redraw. Its map of unsaved values shrinks to a drag in progress, and `glow` keeps its value while previewing.
- **Each module's release notes** say that closing without Update now restores, and each module's `module.json` asks for the neighbours' versions that share the rule.

### Fewer settings
Mark's rule, 2026-12-25: a setting goes when it has a logical default that nobody would turn off, or when it is disabled or required in practice. No function is removed; the behaviour stays, always on. The rows in the wall and light windows matter most. The modules' Game Settings can be adjusted later.

#### Rows in the windows
- **A row that cannot apply is hidden, and shown when it can** (decided by Mark, 2026-12-25). The Bars, Fragments, Revolving and Airlock groups on a door type without them, a mural's "Turn to face each light" on a door, its two Fill rows where Fit leaves no fill. A swing door's Slow Doors section loses the Fragments, Revolving and Airlock groups, 11 of its 30 or so rows. The window changes height when the door type changes. Kit 3 dimmed these and left them in place.
- **A row that waits on another row's value stays, dimmed and usable** (decided by Mark, 2026-12-25). A mural's sway has Amount, Speed and Gust. While Amount is 0 there is no sway, so Speed and Gust change nothing until Amount rises. The same holds for bar randomness under two bars. Today these rows show dimmed and usable, and they stay that way. Hiding them would make rows appear under the pointer while Amount is dragged off 0, and a user could not set Speed first.
  - The contract tells the two cases apart, as `RowState.hide` and `RowState.dim`.
- **Advanced lighting** (decided by Mark, 2026-12-25): required. Every light and sound is stopped by walls at its own elevation and Range Top. The tick goes from the light and sound windows, and Wall Profile's world setting Advanced Lighting Everywhere goes with it. One behaviour ends: with the world setting off, a light without the tick followed the eye of the controlled token. Wall Profile's step migrates worlds that had the setting off, and its release notes say so.
- **Use Elevation** (Slow Doors; decided by Mark, 2026-12-25: always on, and the tick goes). On by default: Proximity and Walk Through react only to tokens at the doorway's height. Off, a token flying far overhead opens the door. Its hint says it needs Wall Profile, which is now required. Slow Doors' step treats a door saved with it off as on, and its release notes say so.
- **Preview switch.** It stays in the light window, where off compares the light with how it was. The wall window does not gain one. This answers the first contract question, unless Mark wants it there.
- **Kept as real choices:** Lock while moving, Solid bars, Destroyed, Closed Ring, Ring Roof, Ceiling and its two options, Open when near, Walk through, the two Invert ticks, Sight, the Dim light ticks and Shadow tint is dim light, Volumetrics' Enabled and Use defaults.
- Each module's step reads its remaining rows against the rule.

#### Game Settings
- **Decided, as part of the live rule:** Slow Doors `liveWallConfig`, Wall Profile `applyImmediately`, Wall Profile `liveWallPoints`.
- **Decided, with a fault to fix** (Mark, 2026-12-25): Penumbra `general.liveColors` (Live colour pickers) goes, and live colour picking is scoped to our own windows.
  - The fault: `scripts/ui/live-colors.js` listens on the whole document and fires a `change` after every `input` of every colour swatch in Foundry, in any module's or system's window. A sheet that saves on change then saves at every step of a drag.
  - The fix: the document listener goes. In a wall or light window the session already hears a swatch's `input` as a drag in progress, for the kit's colour rows and Foundry's own alike, so the colour follows the pointer there with no made-up `change`. Windows outside the kit keep Foundry's behaviour.
  - Penumbra's token and scene sections stay outside the live rule, so their swatches update when the picker closes, as Foundry's do. Say so if they should stay live too.
- **Decided:** Wall Profile `advancedLighting` goes (see above).
- **Later:** the two compact-layout settings, and the rest of each module's list.

### Edits and actions
Close restores edits. An action stands, and the session takes the fields that the action wrote as their new opening values. Every other field keeps its opening value: a GM who changes a mural's opacity, runs Loop and closes the window gets the old opacity back. The contracts step sorts every control into one or the other. Known actions: a preset, a change of light type, Loop, Destroyed, paste to selected doors, set as world default, and the name written when an unnamed door's window opens. Destroyed keeps today's behaviour (Mark, 2026-12-25): it acts at once and stands on close.

## Order of work
Each step ships. A step is done when its tests pass in Foundry and Mark has seen it.

1. **Contracts: done.** Approved by Mark on 2026-12-25, as revised after the follow-up review: `docs/contracts/`. The interfaces of the schema, session and window host as `.d.ts` files, checked against every section in the four modules and against *Cases the tests must cover*. `tsc --noEmit --strict` passes on all three. The README beside them holds:
   - **Session lifecycle:** fourteen rules of the session, each with its test;
   - **What Update sends:** the edited fields alone, through `Session.submitData`, called from Penumbra's subclass in the light window and from one libWrapper wrap of `_processSubmitData` in the wall window;
   - **Writers in a mix of releases:** the one writer of each window's fields for every pairing of old and new releases.
2. **Kit 4.0.0: host, session and schema shape.** Plain JavaScript beside today's components, which carry over unchanged. The session starts from Penumbra's `light-sheet/session.js`, the one working model of live editing with restore. Unit tests cover two host versions in one page, the newest winning.
   - **Done when** the unit tests pass, and a Foundry spec edits one real wall and one real light through the session: a drag sends no write while it moves and one when it rests, Update keeps, close restores, and the saved value survives a reload.
3. **The wall window, in Wall Profile, Slow Doors and Wall Murals together.**
   - One host places every section. The wall-top lock and the heights stand-in go through it. Both observers, the microtask and the timer go.
   - One session saves every field live and restores on close. The two settings go.
   - Each module keeps its selector fallback for one release, for a user who updates one module and not its neighbour. Placement is half of that. An old release also saves: Wall Profile 2.0.1 saves every eligible field at once unless a provider answers `appliesWallChanges`, and Slow Doors 2.1.0 saves other modules' fields. New Slow Doors and new Wall Murals keep answering that handshake, which keeps an old Wall Profile's listener off. No handshake stops an old Slow Doors, so a new neighbour stands the wall window down (`Hosts.standDown`) and the window saves as it does today until Slow Doors is updated. The contracts' README lists the one writer for every pairing.
   - **Done when** the sections keep today's order whichever module loads first; a mural and its shadows follow a slider drag as fast as today, and a height change moves sight and light at once; Update keeps, and the close button and Escape each restore; a redraw while typing keeps the text and caret, with the section moved and with it remounted; a second GM's edit reaches the open window and survives a close; each new module works beside its neighbour's last release, in both load orders, with one write per change; opening a window and pressing Update changes no stored data; and the recorded writes keep today's saved shape and side effects. Their count follows the live rule, none during a drag and one at rest, where Slow Doors' record test holds several per drag today.
4. **The light window, in Penumbra.** The kit's session replaces Penumbra's own, and the subclass replaces the wraps.
   - **Done when** the light can be dragged and its spotlight aimed on the map with the window open, and the fields follow; shadows, Bounce and Volumetrics answer a drag as fast as today; a type change, Preview off and another user's edit behave as today; the target light still opens its reduced sheet; Wall Profile's and Tagger's additions still appear; and a world with another module's light sheet registered falls back to hooks.
5. **The Svelte trial** (below), any time after step 2. Mark decides on its report.
6. **Components,** if the trial says yes: Wall Murals first, then Slow Doors, then Penumbra, then the preview window and performance panel. Each module keeps today's components until its own move is finished. Markup snapshots are regenerated and read once per move. This is a later major version of the kit.

## The Svelte trial
The one question left that evidence can change: do Svelte components and a build step pay for themselves here. A few days, on a branch of the kit and of Wall Murals, thrown away afterwards. Mark sets limits for window opening time, drag frame time and bundle size before it starts, and the report measures against them.

- **Build.** Vite builds Wall Murals into `dist/`, one output file per source file at the same path under the module, because Foundry specs import single files by URL and must get the running module's own instance.
- **Reference.** The trial is the one place for the `foundry-module` skill's `references/svelte-in-applicationv2.md`: the shell for a window of our own, mounted once in `_renderHTML` and unmounted in `_preClose`. Its examples are TypeScript, and the trial's components stay JavaScript. The build follows this section, with one output file per source file, where the skill's `vite-build.md` describes a single bundle.
- **Components.** The mural Colour group (four sliders, a colour, a tick) and the image picker as Svelte components on the kit 4 session, in the sheet and in the preview window's panel.
- **It reports:**
  - whether every unit test and Foundry spec passes on the built module, and what had to change in the tests, the release zip and its allowlist test;
  - whether a drag and a typed value keep focus and caret through a redraw, with the section kept and with it remounted;
  - whether the window works detached into its own browser window;
  - lines of code for the two groups beside today's, and the size of the snapshot churn;
  - window opening time and drag frame time beside today's.
- **A no** costs nothing already built: steps 1 to 4 stand, and the components stay in today's style.

## Decisions
- **One way to save: live.**
  - The window edits the real object. Each committed change is saved, a drag previews on your screen and saves when it rests, and the object stays interactive on the map. This holds in every window that edits a placed object, for every field in it, whoever drew the field.
  - Foundry's draft goes from our windows. There is no second mode and no setting: Slow Doors' `liveWallConfig` and Wall Profile's `applyImmediately` are removed, and the session, the tests and the words in each window describe one behaviour.
  - **Update keeps, close restores** (decided by Mark, 2026-12-25: Penumbra's way, for every module). The window ends in Foundry's one button, "Update Wall" or "Update Ambient Light", with its own word and submit path. Closing the window without Update, by its close button or Escape, restores the opening values. This is Foundry's convention and Penumbra's behaviour today. No Cancel button is added.
  - Slow Doors and Wall Profile change: both keep edits on close today.
  - Close restores a field only while the document still holds the value this window wrote, so another user's later edit stands. Foundry has no transaction, so a write by another GM that lands while the restore travels wins or loses by arrival order, as any two Foundry edits do.
  - Close waits for a save in flight and then restores. A save that Foundry rejects puts the document's value back in the field and tells the user, and a restore that fails does the same.
  - "Kept" means that the submit succeeded. Penumbra marks a click on Update today, so an invalid form followed by close keeps the edits. Foundry 14.371 closes with `{ submitted: true }` after a submit that succeeded, and returns without closing after one that threw. The option reaches `_preClose` and no hook, so the adapter marks "kept" when `_processSubmitData` resolves, in both windows.
  - Update sends the fields edited in this window and nothing else. A rejoined field would otherwise send what it shows: Slow Doors' Enabled tick shows the world setting while the door has no flag of its own, and saving that tick would stop the door following the setting. Made-up names such as `sd-height-wallTop` stay out of the update, and a field with a store goes through its store. The light window's subclass owns its submit. The wall window has no subclass of ours, so the copy of the kit that builds the host wraps `WallConfig.prototype._processSubmitData` once through libWrapper, which all four modules already require. Foundry calls that method on a real submit alone; it calls `_prepareSubmitData` on every change as well, to feed its preview.
  - Wall Murals' specs, which switch live saving off today, are rewritten to the live rule before its move.
  - The session carries the drag path that Penumbra has today: a local preview at drag quality, a full rebuild when the drag rests, and one save. Each module still decides what its fields cost to preview.
- **The kit stays bundled in each module, and the host is shared at run time.** Each copy registers its host under a global symbol that carries the contract's major version. The first window opened takes the newest registered minor. A minor only adds. No new module for players to install.
  - One host manages a window. Contract 1 is the only major today. A later major must carry contract 1's sections in its own host, and its tests then cover both majors in one page.
  - A shared library module would tie every module to one kit version. The kit took two new major versions in four days (2.0.0 on 2026-12-22, 3.0.0 on 2026-12-25), and each module working alone is a stated goal of kit 3.
  - Kit 3 already shares its clipboard and scroll keeper between copies this way, and the checks panel already picks the newest copy.
- **Svelte 5 for components, and for nothing below them.** The faults found above are in attaching and saving, and plain JavaScript fixes them. Svelte earns its place in the rows that depend on each other, in the two views of one edit, and in our own windows, where the performance panel diffs its DOM by hand today. Lit matches Foundry's own custom elements, but its element names are global to the page and two kit versions would collide. The trial is the test: if the build and the snapshot churn cost more than the components save, parts 1 to 4 stand as they are and the components stay in kit 3's style.
- **A kept section, with remounting as the ground rule.** A section must draw correctly from the session at any moment, because Foundry reopens a window on the same application and a type change redraws everything. The host also keeps the mounted wrapper through a redraw, to hold a drag in progress and an open menu. Lifting the wrapper out of the page drops focus, so the host records the focused field, its selection and its unfinished text before the redraw and puts them back after it. The wrapper is Svelte's mount target and moves as one piece: Svelte handles delegated events at the mount target, and a section moved out of its target would hear `change` after Foundry does.
- **Look.** Today's look stays through the migration, and one redesign follows it. The recorded markup and the Foundry specs are the migration's check, and a new look would remove that check.
- **Icons.** Kit 4.0.0 covers the panels' icons alone, through one registry by name. Scene-control and window-header icons wait for the redesign.
- **Language.** Plain JavaScript, with the three contracts typed in `.d.ts` files and checked by `tsc --checkJs`. The modules' unit tests import source files directly, the dependency tests parse them with acorn, and Node will not strip types from a kit installed under `node_modules`.
- **Meaning of "the update".** The flow of an edit: preview, save and outside changes. Upgrading saved data in existing worlds is outside this plan. Recorded writes in the tests hold the saved shape steady.

### Approved by Mark, 2026-12-25
- Slow Doors' `liveWallConfig` and Wall Profile's `applyImmediately` go.
- Penumbra's light sheet becomes a registered subclass.
- Wall Profile joins as the fourth module in the wall window.
- Every module restores on close, as Penumbra does.
- The fix takes kit 4.0.0, and Svelte a later major.
- Live Wall Points is always on, and Wall Profile's setting for it goes.
- The contracts in `docs/contracts/`, as revised after the follow-up review.
- The kit stays bundled. Mark weighed a shared kit module and a host inside Wall Profile, whose own job is heights and vision, and kept one copy per module with one host for the page.
- The light sheet's link joins `host.d.ts`: two symbols and five methods.

### For Mark to approve
- The limits for the Svelte trial: window opening time, drag frame time and bundle size.

## Review answers
- **The two seams.** The host is right. The session as first written did too much and held a second copy of values that Foundry already holds. It is now a layer over the form and the draft, and map effects moved out to the modules.
- **One session for three saving behaviours.** One behaviour serves all: live. The modules differ today only in what close does, and one answer to that removes the last difference. The present mix inside one window is the defect.
- **Putting a mounted section back.** It holds when the host moves the mount target itself, lifted out before the redraw, and restores focus and selection afterwards. Remounting from the session must also work and is the fallback. Foundry's pickers rebuild on any move, so their adapters restore the value quietly.
- **A run-time contract between bundled copies.** It is sound under three conditions: the newest copy wins, a minor only adds, and no framework state crosses. Step 2's unit tests and step 3's mixed releases cover it.

### Use of a trial
The first draft's probe was to bring evidence for five choices: saving, run-time sharing, look, icons and language. All five are decided. What it would still have taught falls into three kinds.
- **Known from working code.** Live editing with restore runs in Penumbra. Placement and locks run in three modules. The fix gathers them, and a trial of it would be the work itself done twice.
- **Risks with a fallback.** The light sheet subclass can fall back to today's hooks and wraps. Keeping a mounted section can fall back to remounting. Each is tested inside its step.
- **One open choice.** Svelte and the build. Evidence can change it, so it keeps a trial.

### Cases the tests must cover
- Two host versions in one page, and a new module beside an old release of its neighbour.
- Live saving in the wall window, which the mural specs switch off today. Those specs are rewritten in step 3.
- Wall Profile's part in the wall window.
- A second GM on the same document: an edit to the field that this GM is dragging, and a write that lands during a restore.
- A drag: no write while it moves, one when it rests, and the value there after a reload.
- An edit, then an action, then close: the edit restores and the action stands.
- A live save still in flight when the window closes, a save that Foundry rejects, and an invalid form submitted and then closed.
- A window opened and submitted untouched: no stored data changes, and a door without its own `enabled` flag still follows the world setting.
- A field that follows a setting: the wall top after "Wall height from image" is picked and the window closed.
- Slow Doors' height controls reaching Wall Profile's flags through the registered store.
- Old beside new in both load orders: section order, and one write per change.
- Foundry reopening a window on the same application.
- A window detached into its own browser window, where the kit's injected styles and Svelte's document listeners belong to the first document.
- Other authors' sections: Tagger's repeats, Monk's Wall Enhancement's header button, Perceptive's late rows.
- Every action that stands on close (see *Edits and actions*). Destroyed also changes Foundry's door type.
- Fields with no row (`glow`), hidden fields (a spotlight's `role` and `targetId`), and a store outside the document (wall heights).
- The spotlight as two documents, each with its own sheet.
- Recorded markup: Slow Doors' wall-window snapshot is 27,000 lines and cannot pass unchanged once markup moves.
- Release: each module's zip allowlist and its test, the checks panel that a spec imports by URL, and `import.meta.url` in that panel.
- Keyboard and screen-reader behaviour that kit 3.0.0 added.

## Execution
For whoever carries the plan out, person or model. Read this plan, then `docs/contracts/` whole, then the code that the step names.

### Repositories
Siblings under one folder: `panel-kit`, `wall-profile-active` (the module `wall-profile`), `slow-doors`, `wall-murals`, `penumbra`. Each is on `main`. Work on a branch named `kit-4` in every repository that a step touches.

### Rules
- **One step per session.** Finish the step's tasks, run its checks, report, and stop. Mark looks at the result in Foundry before the next step starts.
- **The contracts are approved.** If the work shows that a contract must change, stop and tell Mark what and why. A `.d.ts` file changes only at his word.
- **A step's "Done when" list is its definition of done.** If a line cannot be met, say so in the report. Never weaken a test or a snapshot to pass it.
- **Behaviour changes are listed** in *Behaviour changes by module*. Any other change a user could notice is a fault or a question for Mark.
- **Field names, saved data and public APIs keep their shape.**
- **Commit on the branch** at the end of each task, with a message in the repository's own style. Mark tags and releases.
- **Tests.** `npm test` in every repository runs the unit tests. `npm run test:e2e` in a module runs its Foundry specs: the `foundry-test` harness boots a headless Foundry on port 30005 with the shared world `foundry-test`. It holds libWrapper and all four modules. Report a spec as passing only after running it, and stop every Foundry you start (`npx foundry-test stop`).
- **Two GMs in a spec.** `gmPage` is the Gamemaster, and `joinAs("Assistant")` is a second GM. `game.users.activeGM` is the Gamemaster while both are in the world, so a write made "on the active GM" (the wall top from an image) comes from the other client when the Assistant edits.
- **Mark's look at each step is a guided test.** Write one per step with the `guided-test` skill, one check per line of the step's "Done when" that a person must judge, and give Mark the command that opens it.
- **A module under work takes the kit from the local branch.** Point its `panel-kit` dependency at the sibling folder while the step is open, and back at the git tag once Mark has tagged the kit.

### Skills
The `foundry` plugin from `rune-goblin/foundry-test` is enabled in `panel-kit`, `slow-doors`, `wall-profile-active` and `penumbra` through `.claude/settings.json`; copy that file into `wall-murals` when step 3 reaches it. Two of its skills serve this work.
- `foundry-testing`: the test tiers, the harness, the shared world, and the rules for a spec. Read it before the first spec, and `references/pairing.md` before joining a world beside Mark.
- `guided-test`: the check scenes for Mark's look at each step.

**This plan and each repository's own style decide how code is written.** These five repositories are plain JavaScript with no build step, and the kit's contracts are `.d.ts` files checked by `tsc --checkJs`. The plugin's `foundry-module` skill is written for modules built from the TypeScript and Svelte templates. It may load by itself when Foundry is mentioned. Take one thing from it: Foundry 14's own classes, `ApplicationV2`, `DialogV2` and `DataModel`, and nothing from the v1 namespace. Leave its TypeScript, Svelte, Vite, `src/` and `dist/` conventions alone in steps 2 to 4. Where a skill and this plan disagree, the plan wins; if the gap matters, tell Mark.

### Test harness
Brought up to date on 2026-12-25.
- `foundry-test` is at tag 0.12.3, and Slow Doors, Wall Murals, Wall Profile and Penumbra all pin it.
- Wall Murals is linked into Foundry's modules folder beside the other three.
- The shared world `foundry-test` is rebuilt with libWrapper, Wall Profile, Penumbra, Slow Doors and Wall Murals on, and with three users: Gamemaster, Assistant and Player. Each repository's clone is refreshed.
- Tagger and Monk's Wall Enhancement are installed. **Perceptive is absent**, so its late rows have no spec until Mark installs it.

### Foundry's code
Foundry is closed, and its client code ships readable with the application: `/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app/client/` (14.371). Read a method there before wrapping or overriding it. The contracts' README, under *What Update sends*, records what was read for the submit and close path, with one warning for the adapters: `PlaceableConfig._postRender` previews the whole form onto `_preview` after every redraw.

### Step 2 in tasks
1. Move each contract beside its code (`lib/schema.d.ts`, and the session and host each in a folder of its own above `foundry/`, as *Architecture* orders them), fix the boundary test so that it skips `.d.ts` files, and add a `typecheck` script that runs `tsc --checkJs --strict` over the three parts.
2. The schema's shape and helpers in `lib/`, with unit tests: stored and shown facts, a shown fact as a function, a blank following its default.
3. The session, started from Penumbra's `scripts/ui/light-sheet/session.js`, with one unit test for each rule of the README's *Session lifecycle* that names a test.
4. The host and its registry: places, kept wrappers, field handles with reasons, stand-ins, focus kept through a redraw, `standDown`, and the choice of the newest copy. Unit tests cover two host versions in one page.
5. The wall and light adapters, with the wall's `c` store and the submit wrap.
6. The Foundry spec of step 2's "Done when", on one real wall and one real light, with a section made for the test. The harness reads `module.json` from the folder it runs in, and the kit has none. Give the kit a fixture module for its specs (a folder under `test/` with its own `module.json`, a link to the kit's code, and one test section in each window), add `foundry-test` at its newest tag as a dev dependency, and keep the fixture out of the published package. If the harness cannot run from a sub-folder, say so and put the spec in Slow Doors and Penumbra on their `kit-4` branches.
7. Report: what was built, the test results, what waits for Foundry, and each place where the code differs from Penumbra's session and why.

### Step 3 in tasks
Wall Profile first, because the others require it. Then Slow Doors, then Wall Murals.
0. Wall Profile has no kit today and pins `foundry-test` at 0.2.1. Add the kit as its dependency, with the copy under its own class prefix and in its release zip as the other modules do, and move `foundry-test` to its newest tag for `joinAs` and the Guided Test module.
1. In each module: a schema in the contract's shape built from its `core/flag-schema.js`, with a test that holds the old reader to it.
2. In each module: its sections as contributions. Its own placing code, observers and timers go. Its selector fallback stays for an old neighbour.
3. In each module: its saving moves to the session. The three settings go (`liveWallConfig`, `applyImmediately`, `liveWallPoints`), with the rows of *Fewer settings* and the migrations named there.
4. The mix of releases: the provider answers in Slow Doors and Wall Murals, the `standDown` calls, and a spec for every pairing in the README's *Writers in a mix of releases*, in both load orders.
5. Wall Murals' specs rewritten to the live rule. Markup snapshots regenerated, and each diff read before it is accepted.
6. Release notes and `module.json` requirements for each module.
7. Report against step 3's "Done when", line by line.

### Step 4 in tasks
1. Penumbra's light sheet as a registered subclass of `AmbientLightConfig`, with the Gobo and Volumetrics tabs as parts, and the fallback to hooks for a world with another module's light sheet.
2. The kit's session in place of `light-sheet/session.js`. Its five cost paths stay in Penumbra as subscribers.
3. `live-colors.js` goes, with its setting.
4. Specs for the two-GM fault and for an edit made before a type change.
5. Report against step 4's "Done when", line by line.

### Steps 5 and 6
Both wait for Mark: the trial needs his limits first, and step 6 needs his decision on its report.

## Changes made by the review
- Wall Profile added as a participant.
- Foundry's draft named, and the session rebuilt on the form: the real document, edited live.
- Live editing of the real object on the map, which every module added, stated as the feature every stage must keep.
- The schema split into stored and shown facts and moved into `lib/`.
- The named field made the permanent contract; the first draft treated it as a temporary bridge.
- The four-stage probe replaced by direct steps that each ship, with its pass conditions kept as each step's tests, and by one small Svelte trial.
- The fix (host, session, one live rule) separated from the framework, and given to kit 4.0.0.
- Behaviour changes listed per module, with edits told apart from actions.
- "Every current test passes" narrowed to behaviour tests, with markup snapshots reviewed.
- The open decisions resolved, with the contracts left for Mark to approve.
- Saving reduced to one rule, live, with no draft mode and no setting: Update keeps and close restores, as Penumbra does.

## Changes made by the follow-up review
An outside review read the three contracts against the four modules. The checks made here against the contracts and the cited code confirm its findings, and Foundry's client code confirms the `{ submitted: true }` signal.

- A previewed field is saved on release even when its value equals the preview.
- An action rebases the fields it wrote. The first contract rebased the whole document, which made earlier edits permanent.
- Writes are ordered and carry the session's id. Rules added for a save in flight at close, a rejected save, a failed restore and a failed submit. The review's per-field ledger of origins is left out: the opening value and the last value written already decide a restore, and no ledger closes the race with another GM's write.
- Update sends the edited fields alone, so an untouched tick cannot write an inherited default.
- Sections hand their schemas to the host, which binds field names to stores.
- The saving handshake stays for the compatibility release, with one writer per field in every pairing.
- A setting names the fields that follow it, and close restores them together. This replaces the review's proposal to trace each secondary write to its edit, which fails when another GM's client makes the write.
- Recorded writes are held to shape and side effects, with counts set by the live rule. Slow Doors' several saves per drag become one.
- Focus and selection are restored by the host after a redraw; moving the wrapper alone loses them.
- One host per window stated as a rule. The test of two contract majors waits for a second major.
- Step 2 gained a pass condition in Foundry, and the Svelte trial gained limits set in advance.
- Two rules written while revising the contracts. An old Slow Doors cannot be told to stop saving, so a new neighbour stands the wall window down and it saves as today. The light window is live where Penumbra's subclass is the sheet; with no Penumbra, or with another module's light sheet, it keeps Foundry's saving.
- **Declined:** treating Destroyed as an edit. Mark decided on 2026-12-25 that it acts at once and stands on close.
- The review's answers on Live Wall Points, the Preview switch and players match decisions already made.
