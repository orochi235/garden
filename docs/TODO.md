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

- **Plan entries aren't linked to beds or trays.** The plan can't say where a crop goes, and a placed plant takes its method and date from the plan's first entry for its cultivar, so two sowings of one cultivar can't be told apart.
- **The Almanac's season and zone filters hide nothing.** No built-in species has the `seasons` or `usdaZones` they read, and a species without them passes.
- **Lemongrass gets no dates.** It is the one crop in `TIMING_GAPS`: no source numbers when to set it out.
- **Schedules for placed plants don't show the plan's flags,** such as a late date or a crop that isn't hardy. Only the Plan screen does.
- **A tray of one cultivar repeats every step once per plant** in the schedule lists.
- **Plan and garden saves fail silently.** A full browser store, or a plan record that can't be read, tells the gardener nothing.
- **Changing hemisphere and back can move a year the gardener chose.** From July to November, a northern plan set to this year moves to next year after a switch to southern and back, because this year is the southern default. A southern plan set to next year does the reverse. The fix is to remember whether the year was chosen. It's in `yearForHemisphere`, `packages/planner/src/plan.ts`.
- **The climate form gives the wrong reason for some missing zone estimates.** It says a zone's frost dates "vary too much" even when the zone has too few stations, or too many that are frost-free or can freeze in any month.
- **The schedule calendar is cramped in the properties panel,** and in the tray popover its day details cover much of the month.

