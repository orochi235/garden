# Project TODO

Backlog of work that's been considered but not scheduled. Add new items at the bottom of the relevant section.

## canvas-kit / weasel

The canvas kit is now weasel (`@weasel-js/*`, its own repo). File kit work in weasel's `docs/TODO.md`; this list holds only what eric itself must do, including adopting a weasel feature once it ships.

- **Let the kit apply the view transform to our world-space layers.** The layers in `src/canvas/layers/` and `dragPreviewLayer.ts` say `space: 'screen'` only to opt out of the kit's wrap, then wrap themselves with the local `viewToMat3` in `src/canvas/util/weaselLocal.ts`, which matches the kit's export. Mark them `space: 'world'`, return world coordinates, and delete the local copy. `selection-handles`, `debug-all-handles`, and `system-origin` really are screen space. (from the 2026-06-14 weasel audit)
- **Cut does nothing in the nursery.** `snapshotSelection` in `src/canvas/adapters/insert.ts` copies only garden objects, so `cutSelection` has no seedling to put on the clipboard and leaves them where they are. Needs a copy and a paste for seedlings first. (from the 2026-06-14 weasel audit)

## Held dependency versions

- **TypeScript stays on 6.0** until `typescript-eslint` supports 7 (8.77.0 needs `<6.1.0`). ESLint itself is only the Vite template's config; `npm run lint` is Biome, so dropping ESLint would also lift this.
- **`clipper2-ts` stays on 2.x.** 3.0 removed triangulation, which `triangulate` in `src/geometry/ops.ts` uses.

## Text rendering (MSDF unification)

- **Deferred (weasel-side workstream):** unify on a single MSDF text renderer and retire
  the 2-D `renderLabel`/`createMarkdownRenderer` path. eric's stake is the cultivar packet
  tiles (`src/components/collection/CultivarIconView.tsx` → `PacketCanvas`), which render
  to a DOM 2-D `<canvas>` using outline/shadow/letter-spacing/markdown effects MSDF
  doesn't have yet.
  When MSDF gains outline/shadow/letter-spacing + offscreen raster, migrate the tiles.

## Canvas redesign deferrals (Phase 2)

- `vite.config.ts` keeps `resolve.dedupe: ['react', 'react-dom']`. It was load-bearing while weasel was consumed as a `file:../weasel` link (the linked package's own `node_modules` produced duplicate-React errors). As of 2026-07-31 eric depends on published `@weasel-js/core@^0.7.0`, where React is a peer dep and hoists normally — the dedupe is retained as cheap insurance, not because it is required. Safe to drop if it ever gets in the way.

## Phase 5 audit punch list — remaining

Surfaced during the post-migration audit (commits `0ec1cdc`…`02140b0` closed the rest). Roughly ordered by user-visible impact.

- **Freehand/polygon draw tool for `viewMode === 'draw'` without a plotting tool selected.** Currently aliases to select. Design a draw tool that emits a free-form zone or annotation.

## Canvas bugs

- **The `garden-mixed` fixture stores plantings in world coordinates** (`tests/visual/fixtures/garden-mixed.garden`), but plantings are parent-relative, so zone-2's and struct-1's plants land outside their parents, off the garden. Found 2026-10-31 driving it headless. Fixing the coordinates changes the visual baselines, so regenerate them in the same change; check `tests/e2e/interactions.spec.ts` for anything aimed at those plants.
- **A planting's dashed spacing border ignores its parent's clip.** The plant icon is clipped away when it sits outside its bed, but its spacing border still draws (seen with the fixture above: a lone dashed square below the garden).

## Hardiness zones

- **PHZM disclaimer for any rendered map.** Per the OSU/USDA terms-of-use bundled with the PHZM 2023 raster, derived maps must either keep both USDA-ARS and OSU logos or carry a "not the official USDA Plant Hardiness Zone Map" disclaimer with logos removed. Today we only consume the data as point lookups (no map rendering), so no disclaimer surface exists. If we ever render a heatmap, choropleth, or zone-by-region overlay derived from the station zones (`packages/planner/data/frost-stations.txt`), add the disclaimer/logo surface at that point.

## Seed-starting multi-tray auto-flow deferrals (v1, 2026-05-04)

- **Bench / shelf parents.** _Priority: medium-low — not needed yet._ Trays should be groupable into a "bench" or "shelf" parent that owns its own world pose, with trays auto-flowing within the parent. Touches the seed-starting model schema, `seedStartingScene` adapter, and persistence. Design questions to settle before starting: (1) is a bench a logical grouping or a visible container with its own footprint? (2) can a tray be parentless or must every tray belong to a bench? (3) how does the user create one (toolbar / palette / automatic)? (4) does FloatingTraySwitcher group entries by bench or stay flat?

## UI consistency & usability review (2026-10-29)

Found by driving the dev server headless plus a source audit; the clear-cut fixes landed 2026-10-30. What's left needs a design call or is a larger piece of work.

### Needs a decision

- [ ] **Should a plotting tool stay armed after drawing one bed or zone?** Today it stays armed until Escape or another tool is picked. The old one-shot disarm was dead code, so this has never been decided.
- [ ] **Capitalization style.** Labels mix Title Case ("Render Layers", "In Collection", "Select Area", "Your Trays", "Edit Collection…") and sentence case ("Fit view", "Plant list", "New from preset", "Tray schedule"). Pick one.
- [ ] **What to call the plants.** The UI says seedables, cultivars, plants, plantings, and varieties in different places ("Search seedables…" in the nursery, "Cultivar ID" in the plant list).
- [ ] **One segmented-control style.** The collection view toggle (green), Schedule's Flat / By date / By plant (light gray), and its List / Calendar tabs (underlined) each look different. A shared component needs a chosen look.
- [ ] **Debug controls in the user sidebar.** The Debug section and the menu's "dev" dropdown show in every build. Both resets now ask first (2026-10-30); whether to hide them outside `import.meta.env.DEV` is open.
- [ ] **Dates are formatted two ways:** `2026-12-29` in the plant list, "Dec 29" in the Schedule.

### Larger work

- [ ] **Adding to the collection takes three steps:** select a packet, click "Add (1) ›", then Save. Packets now say "double-click to add" and are keyboard-reachable (2026-10-30), but the flow itself is unchanged.
- [ ] **No spacing, font-size, or shadow tokens.** Colors and radii now go through `global.css`; sizes are still literals.

## Season planner

- **Lemongrass gets no dates.** It is the one crop in `TIMING_GAPS`: no source numbers when to set it out.
- **Garlic's ideal date may be too late.** It is a week after first frost, though five institutions say about 6 weeks before and three say a week or more after. The sourcing rules as written would pick 6 weeks before. Kept on 2026-12-25, when Mike had no preference: change it only for a better source.
- **Ordering seeds and hardening off can't be ticked off.** Sowing in a tray and planting in a bed are recorded, but nothing says an order was placed or a tray is hardening off, so "Next" and the plan's rows drop those jobs only by date, or once the crop is sown or planted (`src/model/dueJobs.ts`). First of the plan-in-garden design's non-goals. Closes when a gardener can mark either job done, and it leaves both places.
- **The garden can't be seen on a chosen date.** A bed can't hold peas and then tomatoes, and starting a new year means clearing each bed or marking it not planted. It needs harvest dates, which the crop timing in `packages/planner` doesn't have; plan links and planting dates are what it would build on. Second of the design's non-goals. Closes when the garden can be shown on a date, with only the plants in the ground then.
- **Cutting a planted plant and pasting it loses its planted date.** It comes back as planned, like any paste (`src/canvas/adapters/insert.ts`), since the clipboard doesn't know a cut from a copy. Moving a plant by cut and paste shouldn't forget when it was planted. Closes when a paste after a cut keeps the date, and a paste after a copy still doesn't.
- **A sowing isn't always told apart or kept.** A warning, "Won't survive a zone 4b winter outdoors: Basil", doesn't say which of two sowings it is for (`ScheduleNotes.tsx`). And changing the method of a seedling with no link, from the right-hand panel, can move the panel to another sowing, because the seedling then belongs to a different entry (`entryFor` in `src/model/planLinks.ts`). Closes when a warning names the sowing where there are several, and editing a sowing from a plant links the plant to it.
- **The rule for an entry's method is written twice,** in `entryMethod` (`src/model/planLinks.ts`) and `planEntry` (`packages/planner/src/rules.ts`). A change to one would let a row and its dates disagree. Closes when the planner exports the rule and eric uses it.
- **A seedling in no tray is in the plant list with no dates and no reason.** Old files can have them, from when transplanting left the seedling behind. `plantRefs` skips them, so nothing dates or counts them. Closes when loading a file settles what they are, or the list says.
- **Delete and Cmd+A treat a seedling in no tray wrongly.** Selected from the plant list in the garden view, it isn't deleted: the selection clears, an empty undo step is recorded, and redo is lost (the garden branch of `src/actions/editing/delete.ts`, which could use `withoutSeedlings`). In a tray view with no trays, Cmd+A selects such seedlings out of sight (`src/actions/editing/selectAll.ts`), and Delete then removes them. Closes when Delete removes one selected from the list, and Cmd+A never selects one.
- **A date picked from a calendar opened with F4 or Enter is saved on leaving the field, not at once.** `FinishedDateField.tsx` can't tell it from typing: only a click or Space is known to open the calendar. Closes when a picked date is saved at once however the calendar was opened.
- **The plant list takes about half a second to open on a large garden** (2,200 plantings, measured once on a busy machine). In `src/components/plants/plantsViewModel.ts`, `actionsForPlant` scans every action for every row, and `nextActions` regroups the garden once for each kind of plant. Closes when both are done in one pass and the list opens without a wait on a garden that size.

## Undo

- **Typing in a label, size, position, or garden name field records an undo step for each keystroke.** The fields in `PropertiesPanel.tsx` and `LayerPropertiesPanel.tsx` (`src/components/sidebar/`) save on every `onChange`. The garden and trays share one history of 100 steps, so one long name can use up most of it. `FinishedDateField.tsx` beside them shows the approach: hold the value until the field is finished. Closes when an edit to one of these fields is one undo step however it is typed.
- **Undo does the wrong thing in three small cases.** Undoing a garden change made before the first visit to the tray view takes away the empty tray that visit made, since that tray records no step (`src/utils/enterNursery.ts`). Undoing within 150 ms of turning a bed leaves it turned, as the animation writes last (`src/actions/objects/animateRotation.ts`). And a new action that forgets `transient: true` records an empty step, because no action uses the checkpoint that `useKeyboardActionDispatch.ts` takes for the rest. Closes when each is fixed, the last by removing that checkpoint and the flag.

## Placing plants

- **Placing one plant and placing several follow different rules.** `addPlanting` refuses a cell that another plant reaches into, while `placeMany` goes by distance, so a plant dropped into a bed that "Place…" filled can land a little away from the pointer. And `src/actions/objects/duplicate.ts` repeats the store's rules for adding a bed or zone, because the store has no way to add several in one step. Closes when each kind of object has one rule for where it can go, used by every way of adding it.
- **Filling a tray is written twice, and its link to the plan is tested once.** `end()` in `src/canvas/tools/useFillTrayTool.ts` repeats `commit` in `src/canvas/drag/seedFillTrayDrag.ts`, and `useFillTrayTool.test.ts` never shows that a shift-drag fill links its seedlings. Closes when both use one function, and a test holds the link for each.

## Keyboard and focus

- **Dialogs neither take the focus nor give it back.** One opened by keyboard leaves the focus on the button behind it unless a field asks for it, and closing one can leave it nowhere, so Tab starts again from the top of the page (`src/components/modal/Modal.tsx`). "Place…" and "Show" see to it themselves. Closes when every dialog takes the focus as it opens and returns it as it closes.
- **One seedling can't be selected by keyboard.** Cmd+A selects the whole tray, and Tab doesn't cycle in the tray view. Closes when a seedling can be reached and selected without a mouse.
- **Tab stops cycling the selection when it removes the button that was clicked.** Select a bed, click "Full schedule", and press Tab until a path is selected: the button goes, and the next Tab moves on through the page, though `docs/behavior.md` says it cycles however often it is pressed. The key press had already cleared what `src/actions/focusOrigin.ts` remembers of the click. Closes when Tab goes on cycling there.
- **The message after "Plant out…" is hard to reach by keyboard, and covers the top of a bed.** It can be dozens of Tab presses from where the focus lands. Cmd+Z does the same as its "Undo", but its "Show" has no near route (`src/components/ActionNotice.tsx`). Closes when it can be reached in a few keys and hides no plants.

## Saving and loading

- **The save messages haven't been tried with a real screen reader.**
