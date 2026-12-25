# Panel kit 4 contracts

Step 1 of `docs/plans/panel-kit-4.md`. Three interfaces, approved by Mark on 2026-12-25 as revised after the follow-up review. A change to any of them needs his word.

- `lib/schema.d.ts`: a module's settings, as stored and as shown. Pure data and functions, for the kit's `lib/`.
- `session/session.d.ts`: the one live editing behaviour of a wall or light window.
- `host/host.d.ts`: sections, places, field handles, and the registry through which copies of the kit share one host.

Each sits beside its code. `npm run typecheck` holds the code to them with `tsc --checkJs --strict`. The code beside a contract takes another file name (`lib/settings.js`, `session/index.js`, `host/index.js`), because `tsc` drops a `.js` file whose `.d.ts` has the same name.

## Check against the modules

Each line names something a module does today and the contract member that carries it.

### Wall Murals
- 53 named fields, `flags.wall-murals.mural.<key>` and `.motion.sway.<key>`: `Schema.name`.
- `glow`, a flag with no row: a `Setting` without `shown`. The session reads the document, so a preview keeps its value.
- Rotation stored to ±360 and offered to ±180: `Stored.min/max` beside `Shown.min/max`.
- `patternGapY` blank shows `patternGap`; `fillTransparency` defaults by door state; units from the scene grid: `Shown.default` and `Shown.unit` as functions of `Context`.
- Rows dimmed in place, the two Fill rows disabled, `face` disabled on a door: `Shown.state`.
- The map preview of unsaved values: `Session.subscribe` with phase "input". The module's own map of unsaved values goes, because the session updates the document's source on this client.
- Section placed after the last of the wall's blocks, and the observer that keeps it there: `Contribution` with `place: "end"`.
- The wall-top lock, found by Slow Doors' selector today: `host.field(name).lock(reason, note)`.
- Ticking Mural sets Foundry's `light` field to None and unticking puts it back: `Session.set` on Foundry's field.
- Fit "Wall height from image", which makes the active GM's client save the wall's top: `Setting.follows`, naming Wall Profile's top field. Close restores the two together.
- Preview card and its pop-out panel, which mirror fields by name: `Session.attach(root)` for the panel, `Session.set` for a gesture.
- The first image picked ticks Mural on; the "@door" button: `Session.setMany`.
- Sight row dimmed when Slow Doors is active: a fact in `Context.facts`.

### Slow Doors
- 37 edited flags, `flags.slow-doors.<key>`: `Schema.name`. The hand-written reader stays in the module.
- Heights, named `sd-height-<key>`, written through Wall Profile's `wallBoundsUpdate` and as flags in one update: `Setting.store` naming a `Store` in `Contribution.stores`, whose `toUpdate` gives its share of the batch.
- Door Top's range follows Door Bottom; ends of ∞ and −∞; Auto while blank: `Shown.min` as a function, `Shown.end`, `Shown.default`.
- Rows dimmed by door type, bars under 2, louvres: `Shown.state`.
- Three throttles and the saving of Foundry's and other modules' fields: the session's one batched write.
- Fields detached from the form so that Update does not send them twice: they rejoin the form, and `Session.submitData` passes only the fields edited in this window. The Enabled tick shows the world setting while the door has no flag of its own, and it stays out of an Update that never touched it.
- A clamped value shown and then saved through its own change event: `Session.set` with phase "change".
- Heights standing in for Wall Profile's section, hidden and disabled today: `Contribution.standsInFor`.
- Sections in the order Door Configuration, Heights, Door Animation, Slow Doors: places "heights" and "door".
- Name block in the pinned head: place "head".
- Loop, which runs the real door: `host.footerSwitch`, and `commit: "action"`.
- Paste to selected doors, turn-on defaults, the second update after a type change: `Session.act`, which rebases the fields those writes changed and no others.
- The name written when an unnamed door's window opens: written before the session takes its opening values.
- Macro list (add, remove, eight ticks per entry): one `Setting` of kind "list"; the component is the module's.
- Perceptive's select, disabled: `host.field(name).lock`.
- The guard for a closing window: `Session.state`, and the rule that a closing window takes no change.

### Wall Profile
- Wall Top and Wall Bottom, `flags.wall-profile.top` and `.bottom`: a `Contribution` in place "heights", which Slow Doors' stands in for.
- Range Top after `elevation` in the light window: place "placement". The Advanced Lighting tick goes: advanced lighting is required.
- `ownsConfigField` and `appliesWallChanges`, asked through `registerProvider`: Wall Profile stops asking, because one session saves every field. Slow Doors and Wall Murals keep answering for one release (see *Writers in a mix of releases*).
- The wall's points saved as the whole `c` array from four fields: a `Store` for `c.0` to `c.3`. The wall adapter registers it through `Session.registerStore`, because the fields are Foundry's and must save whichever modules are present.
- Live Wall Points, which keeps the real wall on the map by returning an undrawn copy from `_createPreview`: the wall adapter's way of keeping the object real. Decided by Mark, 2026-12-25: always on, and the setting goes.
- Token, prototype token, scene and sound windows: outside the live rule, unchanged.

### Penumbra
- 72 named fields across six features: `Schema.name`; rows by light type: `Shown.state` and `Shown.choices` as functions (Tile's choices change with type and projection).
- Soft Shadows' one slider whose field, range and unit depend on the type: two settings, each with `Shown.state` hiding it for the other type.
- Placeholders inherited from world and scene settings: `Shown.default`.
- The live session (`light-sheet/session.js`): `Session`, member for member.
  - snapshot: `opening`; `rebase`: `rebase`; type change and presets: `act`. Penumbra rebases the whole light today, and `act` rebases what the action wrote.
  - `session.local` and the save with `diff: false`: the previewed-field rule.
  - `session.submitted`, set by a click on Update: `closed`, which answers "kept" only after a submit that succeeded.
  - `previewLocally` on input: phase "input". Its five cost paths stay in Penumbra, as subscribers.
  - Preview switch: `hold`.
  - `onLightUpdate`: origin "remote". A write is the session's own by its id in `SESSION_OPTION`, so another GM's write counts as outside, which fixes the two-GM fault.
  - `followRadius`, the boxes following a dragged light: origin "map".
  - The colour picker read a tick late: inside the session's field reading.
- Hidden fields `role`, `targetId`, `epoch`: `Control` "hidden".
- Flags with no field (`macro`, `preset`, `follow`, `spotKept`): written by actions, through `act`.
- Foundry's rows hidden for a light type or for a spotlight's target: `host.field(name).hide(reason)`.
- Brightness, an unnamed row that drives Foundry's hidden Luminosity: a component that calls `Session.set` on `config.luminosity`.
- Gobo and Volumetrics tabs, the type head and the moved core rows: Penumbra's own subclass lays these out. They need no shared contract.
- Field menu (reset to previous, default or preset; apply to selected lights): `opening`, `Stored.default`, `set`, `act`.
- Volumetrics "Use defaults", which locks, refills and later restores fields: `host.field().lock` and `setMany`.

## Cases from the plan
- Two host versions in one page: `HostCandidate` and `HostRegistry`.
- A new module beside an old neighbour: `WindowHost.section`, which finds an old release's section by its markup.
- A second GM: the session's id on each write, and the restore rule in `Session`.
- A window reopened on the same application: a new `Session` per open; `closed` resolves the old one.
- A detached window, and other authors' sections: the adapter's work, with no contract member.
- Remounting: the rule in `Contribution`.

## Answers from Mark, 2026-12-25
- **Live Wall Points:** always on; the setting goes.
- **Preview switch:** the light window's alone, unless Mark asks for it in the wall window.
- **Players:** live editing is for GMs, in the wall window too. `Session.live` is false for anyone else.
- **Destroyed:** today's behaviour stays. It is an action: it acts at once and stands on close. The follow-up review proposed an edit, and Mark's answer stands.
- **Rows that cannot apply:** hidden, and shown when they can (`RowState.hide`).
- **Rows that wait on another row's value:** dimmed and usable (`RowState.dim`).
- **Use Elevation** (Slow Doors): always on; its setting leaves the schema's shown rows.

## Session lifecycle
Each line is a rule of `Session` and the test that proves it. Unit tests run against a fake document. The lines marked *Foundry* also run as a spec on a real wall and a real light.

1. **Preview.** An `input` changes the document's source on this client and reaches subscribers. Test: a slider dragged through five positions sends no write, and each position reaches a subscriber. *Foundry*
2. **Commit.** A `change` saves, batched with the other changes of that moment. A previewed field saves even when the value equals the preview, with `diff` off. Test: the drag above, released, sends one write holding the last value, and the value is there after a reload. *Foundry*
3. **Order.** Writes leave one at a time. Test: two changes made while a write is in flight leave as one later write, after the first resolves.
4. **Own and outside.** A write is the session's own by its id in `SESSION_OPTION`. Test: an update carrying another session's id changes the opening value and the field.
5. **Outside change during a drag.** The dragged field keeps the user's value and takes the outside value as its opening value. Test: another GM saves the field mid-drag; the release saves the user's value; close restores the other GM's.
6. **Action.** `act` rebases the fields that the action's writes changed. Test: mural opacity changed, Loop run, window closed: opacity is restored and Loop's result stands. *Foundry*
7. **Followers.** A field in an edited setting's `follows` is restored with it. Test: "Wall height from image" picked, the top saved by another client, window closed: Fit and the wall's top are both as they were. *Foundry*
8. **Submission.** `submitData` passes the edited fields alone. A hidden input counts as edited when a script changed it after it was drawn, as Tagger does with its tags. Tests: a window opened and submitted untouched writes nothing, and a door without its own `enabled` flag still has none; a hidden input set by a script is saved. *Foundry*
9. **Kept.** `closed` answers "kept" only after a submit that succeeded. Test: an invalid form submitted and then closed restores.
10. **Restore.** Close waits for a write in flight, then restores each edited field that still holds this window's value, in one write. Tests: a save still in flight at close is followed by one restoring write; a field that another GM changed after this window's last write keeps the other GM's value. *Foundry*
11. **Rejected save.** The fields take the document's values again, subscribers hear "rejected", and the user is told once. Test: an update that throws.
12. **Failed restore.** The user is told, and `closed` resolves "restored". Test: a restoring update that throws.
13. **Race at restore.** Foundry has no transaction. A write by another GM that lands while the restore travels wins or loses by arrival order. No test: the rule states a limit.
14. **Not live.** With `live` false the session reports values and `input` changes, sends nothing, restores nothing, and `submitData` returns what it was given. Test: a player's window, and a window kind stood down.

## What Update sends
Read in Foundry 14.371's client code (`client/applications/api/document-sheet.mjs`, `api/application.mjs`, `sheets/placeable-config.mjs`, `sheets/wall-config.mjs`), which ships with the application: `/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app/client/`.

- **The filter sits on `_processSubmitData(event, form, submitData, options)`.** Foundry calls it once, on a real submit, with the expanded and validated update. `_prepareSubmitData` is the wrong place: `PlaceableConfig` also calls it on every `change` and after every redraw, to feed `_previewChanges`.
- **The light window:** Penumbra's subclass overrides `_processSubmitData` and passes `submitData` through `Session.submitData`.
- **The light sheet's link:** Penumbra's subclass may come from an older copy of the kit than the host. `SheetMethods` in `host.d.ts` lists the five methods the subclass hands to the host, and `SHEET_KEY` and `LIVE_SHEET` name the two symbols where they meet. They keep their shape for the life of contract 1.
- **The wall window** has no subclass of ours. The copy of the kit that builds the host wraps `WallConfig.prototype._processSubmitData` once, through libWrapper under its own module's id, and passes `submitData` through the `submitData` of that window's session. All four modules already require libWrapper.
- **"Kept" is set when `_processSubmitData` resolves.** `_onSubmitForm` catches a handler that throws, tells the user and returns without closing; after a handler that succeeds it calls `close({ submitted: true })`. That option reaches `_preClose(options)` and stays out of the `close` hook's arguments, so the wall window cannot read it from a hook. The wrapped method serves both windows.
- **`WallConfig._prepareSubmitData` adds values of its own:** a null `threshold` for each sense that is no proximity type, and a null `animation` for a wall that is no door. They are no form fields, so `Session.submitData` lets them through. An untouched window sends them as the document already holds them, and Foundry's diff drops them.
- **`PlaceableConfig._postRender` previews the whole form onto `_preview` after every redraw,** whatever `options.preview` says, and `_preClose` resets the preview. Where `_preview` is the real document, the adapter must keep both from undoing the session's values. Penumbra's wraps do this for lights today.

## Writers in a mix of releases
"New" is a release on the host. "Old" is Wall Profile 2.0.x, Slow Doors 2.1.x, Wall Murals 0.77.x or Penumbra 2.6.x. Each line names the one writer of the window's fields.

### Wall window
- **Every active module new:** the session.
- **Old Wall Profile beside a new Slow Doors or Wall Murals:** the session. Old Wall Profile saves every eligible field at once unless a provider answers `appliesWallChanges`. New Slow Doors and new Wall Murals each call `registerProvider` with `appliesWallChanges: () => true` and `ownsConfigField: () => true` for one release, so its listener never attaches. Its Wall Top and Wall Bottom fields are plain flags, and the session saves them at their own names.
- **Old Wall Murals beside a new neighbour:** the session. Old Wall Murals has no writer of its own. Its fields are named fields in the form, so they save live and restore on close.
- **Old Slow Doors beside a new Wall Profile or Wall Murals:** old Slow Doors, as today. Its `liveWallConfig` reads its own setting, and no handshake stops it. The new module calls `Hosts.standDown("wall", …)` at `ready`, the session is not live, and nothing restores on close. With `liveWallConfig` on, Slow Doors saves every field at once. With it off, it saves its own fields at once and Foundry's Update saves the rest. New Wall Profile has no `applyImmediately`, so nothing writes twice.
- **Old Slow Doors and old Wall Profile beside a new Wall Murals:** as the line above. Wall Murals' provider answer keeps old Wall Profile's listener off.
- **No new release but Penumbra's, which has no section here:** the old releases, as today. A wall window is live only when a module contributed a section to it.

### Light window
- **New Penumbra, with any Wall Profile:** the session. Wall Profile's fields are named fields in the form.
- **Old Penumbra beside a new Wall Profile:** old Penumbra's own session, as today. Wall Profile calls `Hosts.standDown("light", …)`.
- **No Penumbra, or another module's light sheet registered:** Foundry's own saving. The session is not live, and Wall Profile's Range Top sits in Foundry's window as it does today.

### Tests
Each pairing above, in both load orders: the sections' order, and one write per change. `npm run test:mix` runs them (`test/mix/`). Penumbra's old release stands in every pairing but the three named for a new one.
