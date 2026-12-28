# App Behavior

Running list of intended application behaviors.

## Canvas

- When dragging an item from the object palette, once the cursor is over the canvas, display a ghosted full-size version of the object underneath the cursor to help the user place it
- While the pan tool is selected, left-click drag on the canvas should pan it
- Right-click drag always pans regardless of tool
- While the zoom tool is selected, left-click on the canvas zooms in around the click point and shift+left-click zooms out; the cursor shows `zoom-in`/`zoom-out` accordingly. The world point under the cursor stays under the cursor across the zoom. Double-clicking the toolbar zoom button resets to fit-view.
- While selecting, if you hold down alt and drag an object, it should clone it
- Drag operations require a minimum screen-pixel distance (`DRAG_THRESHOLD_PX`, default 4px) before activating; clicks with a slow release do not trigger a drag or push undo state
- If a planting is dragged and then returned within `DRAG_THRESHOLD_PX` of its original arrangement position, the drag is undone entirely — no undo history entry is created
- When dragging a planting near an empty or partially-filled container for 500ms (configurable via `SNAP_DWELL_MS`), show a ghosted preview of the planting at the container's next available arrangement slot; releasing commits the re-parent (or clone if alt is held); moving away cancels
- Container snap proximity is based on the planting's footprint radius × `SNAP_RADIUS_MULTIPLIER`, with a spatial cull buffer of `CULL_BUFFER_FT`; when multiple containers are candidates, the nearest one wins
- When a planting is dragged out of its container without snapping to a new one, it renders as a free agent: detached from the former parent's walls (no clipping) and positioned freely under the cursor
- Releasing a free-agent planting within one grid cell of its original position snaps it back with no undo entry; releasing it over empty space removes it (undoable); releasing it over a different container's snap target re-parents it (undoable)
- Clicking a structure or zone in the palette arms it, in any mode, and outlines it there. The next drag on the canvas draws one at the size of the drag, which is left selected, and the palette item is disarmed. Escape, clicking the item again, or picking any toolbar tool but Draw also disarms it. Nothing is drawn on a locked layer, and the item stays armed
- Holding Alt/Option while dragging a selection clones the selection at the drop point: originals stay in place, copies are inserted as new objects (undoable). A dim ghost of each prospective clone tracks the cursor during the gesture
- Structure and zone moves snap to the garden's grid cell size; holding Alt while moving bypasses the snap. Plantings ignore this snap (their pose comes from the container's layout strategy). A structure with `snapToGrid: false` skips grid-snap entirely and moves freely; zones have no such flag and always default to grid-snap.
- Kit-driven drag-and-drop reparenting of a planting (via `gardenSceneAdapter.setParent`) preserves the visual world position: local coords are recomputed from the current world pose and passed to `updatePlanting` with `skipRearrange: true`, bypassing `rearrangePlantings`. All other callers (palette drop, arrangement edits) continue to invoke `rearrangePlantings` as before.
- Cmd/Ctrl+X cuts the selection: snapshots it onto the clipboard, deletes the originals, and clears the selection (undoable as a single batch)
- Dragging a grouped structure moves all members of its group; a marquee that touches any group member selects all members
- In select-area mode, drag-from-body draws a marquee instead of moving the object.
- In the seed-starting view, dragging from empty tray background draws a marquee that selects every seedling whose cell-center falls inside the rect on release; shift-drag adds to the existing selection. A click-on-empty (no drag) clears selection.

## Cursor

- In select mode, show an arrow cursor while not over a valid target, and a pointer over a valid target
- Clicking an object makes it the current selection; support multiple selections

## Wording and controls

- Labels, titles, and buttons are in sentence case: "Edit collection…". Names are not: "Garden Planner", and the names given to new beds and trays, such as "Raised Bed 2", which saved gardens already hold.
- What grows is a "plant". The kinds of a plant are its "varieties", and those are what the collection holds. The season plan calls what it schedules "crops". The code's own words, cultivar, planting, and seedable, don't appear in the app.
- A date reads "Dec 29", and "Dec 29, 2026" where it isn't in the plan's year.
- A choice between ways to show the same things ("Flat", "By date", "By plant") is one joined control, `Segmented`, with the chosen part filled in. Underlined tabs, `Tabs`, switch between views of a page or panel. Green marks a dialog's main button, and what is armed for placing.

## Tools

- The outline on a palette item says that it is armed: dragging on the canvas draws it, and one drag draws one

## Labels

- Only show object labels while the object is selected
- Labels appear below the object in smaller text
- Label text supports a minimal markdown syntax:
  - `*text*` for italic, `**text**` for bold, `***text***` for bold italic
  - `[text]` increases font size by 2px per nesting level, `(text)` decreases by 2px
  - `\n` or literal newlines for line breaks
  - Backslash-escape special characters: `\*`, `\[`, `\]`, `\(`, `\)`, `\\`
  - Labels accept a max width for word wrapping at space boundaries
- "Labels and icons" in the right-hand panel sets the size of labels and plant icons, and which labels show: all layers, the active layer, or only the selection (the default)

## Scale Indicator

- A floating widget in the bottom-left corner draws a darker square over the closest fully visible grid square to the corner, with a caption showing the current scale
- The scale widget snaps to the grid
- While the canvas is being panned or zoomed, fade the scale widget out; fade it back in 0.5s after movement stops

## Structure Groups

- Structures can share a `groupId` to be rendered as a single compound shape
- Grouped structures are filled as one shape with only the outer boundary stroked — no internal borders at overlapping edges
- Groups are nondestructive: each structure retains its own position, size, and identity
- Currently visual-only — no UI for creating/managing groups yet
- Future (Tier 2): groups should unify selection, movement, and act as a single logical entity

## Collision

- Structures can overlap, however they get there: dropped from the palette, drawn, pasted, duplicated, or moved. One being moved marks those it is over in red.
- Cmd/Ctrl+D puts a copy of a structure or zone down and to the right, and further on if something of its kind is already in just that place. The copy has the original's size, shape, color, and pattern.

## Layer Selector

- Text label moves to follow the active plate; plates stay relatively stationary
- Default theme is "Live" (time-based)
- Active layer outlines only appear while hovering over the layer selector

## Patterns

- Zones and surfaces support pattern overlays (hatch, crosshatch, dots, etc.)
- Pattern is passed as a render-time argument, not bound to any object type
- To add a new pattern: add its key to `PatternId`, its params interface to `PatternParamMap`, its defaults to `DEFAULTS`, and its factory to `patternFactories` in `src/canvas/patterns.ts`
- Params are type-safe per pattern — TypeScript will error if you pass params that don't belong to the specified pattern
- Visual reference: `docs/patterns.html`

## Cultivars

- Plant types are defined as static `Cultivar` entries in `src/model/cultivars.ts`
- Each planting references a cultivar by ID; display data (color, footprint, name) is resolved at render time
- To add a new plant type: add an entry to the `cultivars` array and optionally a custom renderer in `src/canvas/plantRenderers.ts`
- A garden can also hold **custom cultivars**: ones in its collection that eric doesn't ship. They come only from a garden file. `getCultivar` finds the built-in cultivar of an id first, then the open garden's custom one, so a custom cultivar is drawn, laid out, named, and scheduled like any other. Whatever its file left out, or gave as no real size or color, comes from its species
- Opening another garden forgets the last one's custom cultivars. Saving and loading tell the two kinds apart with `getBuiltinCultivar`: a built-in cultivar is saved as its id, and a custom one in full

## Collection

- Each garden has a per-garden **collection** of cultivars; only cultivars in the collection appear in the garden palette and the seed-starting palette
- New gardens start with an empty collection — palettes are empty until the user adds cultivars
- The collection is composed via the modal **Collection Editor**, opened from the menu bar ("Collection…") or the empty-state CTA in any cultivar palette
- The editor's left side is a sortable datagrid of available cultivars (columns: checkbox, swatch, name, variety, species, category, taxonomic) grouped by species — click a column header to sort, click again to toggle direction; species groups stay alphabetized
- The right side is a compact list of cultivars currently in the collection, grouped by species, each with an `×` button to remove
- Cultivars move left → right via checkbox + "Add" button or by dragging a row from the grid onto the right pane; right → left via the per-row `×`. Bulk-remove from the right is not supported
- The grid has a search box (matches cultivar name, species name, taxonomic name) and category chips; species rows are collapsible and have a tri-state checkbox over their visible children
- The grid opens with all species expanded
- Edits in the editor are staged; Save commits, Cancel discards. Cancel + Esc both close (with a "Discard changes?" confirm if dirty); click-outside is disabled
- On Save, if any cultivars being removed are still referenced by plantings or seedlings in the garden, a warning lists them — existing plantings/seedlings remain (the underlying flora database still resolves them) but the cultivar is unavailable for new placements until re-added
- The collection is stored as a self-contained snapshot (`Cultivar[]`) on the garden; loaded saves missing the field default to empty
- Loading a garden, or resetting to the default one, asks whether to keep the current collection when the two hold different cultivars, or different data for a custom one. Starting a new garden asks whenever the collection isn't empty. The choices are to keep yours, use the other one (or start empty), and cancel. Cancel, Escape, and the close button call off the whole load, reset, or new garden, and nothing changes. The dialog opens with the focus on Cancel. If anything changes while the default garden is still loading, the reset is dropped, and a message says so. Kept or not, the custom cultivars that the loaded garden's plants use stay in it, and the answer still holds after a reload. If one of them replaces a different cultivar of yours with the same id, the question says so. "Reset Collection" keeps the custom cultivars that plants use
- When a garden is opened in place of another, its collection is stored only once the garden is. Until then, the last garden and its collection stay stored together, and a message says that neither the new garden nor its collection is saved
- A collection the browser refused to store is tried again when the garden is next saved. If another tab has changed the stored collection since, it is left alone, and unless that keeps yours too, a message says yours isn't saved. Changing your collection again saves it over the other tab's
- On a first visit, the default garden opens when it arrives, unless the gardener has opened or changed anything by then. Until it arrives, the garden shown in its place is saved only once the gardener changes it, so a visit that ends early, or can't fetch the default garden, gets it on the next one
- A garden that can't be loaded, or a default garden that can't be fetched, leaves the open garden, its collection, and what is saved as they were, and a message says so
- A garden set aside because it couldn't be read can be downloaded, or removed after asking, even once it can be read. The notice returns at every visit until it is removed. If a readable garden from another tab has taken the open garden's own place, the notice offers only the download; once there is room, that garden is set aside too, and can be removed

## Drag & Drop

- Drag ghosts represent the object being dragged, not a generic cursor decoration. They are rendered with the same visual the object will have once dropped (icon, color, footprint), scaled to the size it will appear at on the canvas (i.e., using the canvas's current zoom / pixel-per-inch).
- When a putative placement is visible on the canvas (a preview drawn in-place — e.g., a snapped planting in a parent, a seedling in a target cell, or a row/column/all fill preview on a tray), the cursor-following ghost is hidden. The user sees either the in-canvas putative or the cursor ghost — never both at once.
- This applies wherever a draggable item produces a canvas placement: garden palette (structures, zones, plantings) and seed-starting palette (cultivars onto tray cells, row/column/all affordances).
- Cursor ghosts are created via `createDragGhost(...)` in `src/utils/dragGhost.ts`. New drag flows should use that helper rather than rolling their own DOM ghost element.
- When possible, holding shift during a drag-and-drop operation implies a forced or overriding action — e.g., shift-dropping a cultivar onto an occupied cell or onto a row/column/all target replaces existing seedlings instead of skipping them. New drag flows that have an "override" or "force" variant should bind that variant to shift for consistency.

## Sidebar

- The right-hand panel is open in both views when the app opens. Each view keeps its own width until the page is reloaded, and a panel dragged shut stays shut in that view alone until it is dragged open. Widths aren't saved, so after a reload both are open at the usual width.
- Right-hand panel section titles have less space to the left of the toggle slider and a bit more to the right

## Seed Starting

- The app has two modes — Garden and Seed Starting — switched via tabs in the top bar
- Seed Starting mode displays one tray at a time; the active tray is selected via a switcher in the top bar
- Trays are created from a catalog of presets or via the Custom tray dialog
- Cells are sown by dragging a startable cultivar from the sidebar onto a cell
- Shift-dropping a cultivar on a tray fills all empty cells with that cultivar
- Seed-starting state (trays and seedlings) is saved alongside the garden in the same file under `seedStarting`
- Cultivars are listed in the seed-starting palette only when their resolved `seedStarting.startable` is `true`
- The render-layers panel in seed-starting mode exposes `tray-grid` and `seedling-labels` toggles
- The sidebar's Almanac filters narrow that palette by cell size, season, and USDA zone. Season and zone come from the season plan's timing data. A crop is cool-season when, grown by its default method, it goes outdoors before last frost or by a date counted from first frost, and warm-season otherwise. Parsley, cilantro, bok choy, napa cabbage, celeriac, and fennel bulb are named as cool-season in the code, since they go out at or after last frost all the same. A zone hides the perennials that wouldn't survive its winter, except the ones often grown as annuals (rosemary, artichoke, marjoram, and fennel), which pass any zone, as annuals do. A crop without timing passes both filters
- Seedlings with warnings (e.g., placed in a tray whose cell size doesn't match the cultivar's preferred size) are highlighted with a goldenrod outline ring around the icon
- Existing seedlings can be dragged within the tray: dropping on an empty cell moves the seedling, dropping on an occupied cell swaps the two, and dropping outside the tray removes the seedling
- Clicking a seedling selects it; shift- or cmd-clicking another seedling adds/removes it from the selection (multiselect). Clicking an empty cell or the background clears the selection. Selected seedlings render with a dashed blue ring. Changing the current tray clears the selection, while dragging a selected seedling to another tray keeps it, since that doesn't change the current tray. Undo still selects what was selected when the change was made
- Drag from any empty space (between cells, in gutters, outside the tray) draws a marquee rectangle; release selects every seedling whose cell center falls inside. Shift extends the existing selection instead of replacing it. Mirrors the garden-mode marquee style
- Click-to-sow arming: in seed-starting mode, clicking a planting entry in the palette arms that cultivar (the entry shows a leaf-colored ring). Clicking the same entry again disarms it; clicking a different entry switches the armed cultivar. Arming has no effect outside seed-starting mode
- While a cultivar is armed, the seed-starting canvas shows a crosshair cursor. Left-clicking an empty tray cell sows a seedling of the armed cultivar there; left-clicking an occupied cell is a no-op (does not replace). Sowing does not auto-disarm — repeated clicks keep sowing until the user explicitly disarms
- Pressing Escape or right-clicking anywhere disarms the currently armed cultivar. A modal or popover opened since takes the first Escape. Disarming via right-click also suppresses the context menu (the seed-starting canvas already prevents the default context menu)
- The seed-starting canvas owns its own viewport (zoom + pan) in local React state; outside actors signal "please refit" via the `seedStartingViewResetTick` counter rather than poking view fields. Palette → tray drags are handed off to the canvas through a transient `palettePointerPayload` slot in `useUiStore`; the canvas's `usePaletteDropTool` reads its own view to compute world coords for fill preview and commit, so no part of `App.tsx` reads the seed-starting view
- Garden palette → canvas drag uses the same `palettePointerPayload` handoff slot in `useUiStore`. The garden canvas's `useGardenPaletteDropTool` watches the slot, owns the ghost icon + threshold drag + drag overlay + commit, and computes world coords by reading `useUiStore.zoom`/`panX`/`panY` directly (garden mode keeps the viewport in the ui store as the single source of truth — full canvas-owned view migration is deferred). `App.handlePaletteDragBegin` is a 3-line setter that just writes the payload

## Selection and clipboard (Phase 3 canvas-kit migration, 2026-05-01)

- Area-select (marquee) is transient: completing a marquee selection does NOT
  add a history entry. Undo immediately after marquee select is a no-op (or
  restores whatever the previous garden-mutating action was).
- Paste is a single undo step. Pasting N objects produces one history entry
  containing N inserts plus the selection change.
- Plantings paste. Selecting a planting, copying, and pasting now creates a
  sibling planting under the same parent, at the place for it nearest to one
  grid cell down-right. (Pre-Phase-3, plantings were silently dropped from clipboard
  contents.)
- Repeated pastes cascade by one grid cell down-right per paste.
- A pasted or alt-dragged plant is planned, not planted or finished, whatever it was copied from, and belongs to the same sowing in the season plan.
- Pasting what is no longer in the garden, as after a cut, moves it. A plant keeps its planted date, its day out of the ground, and its label. A bed or zone comes back as it was, with its plants, and with its own name unless something else has taken it. A second paste makes a new one, as does a paste after the cut is undone. A bed that is copied, not cut, is pasted without its plants.

## Selection rides on history (2026-05-01)

- The undo/redo stack captures both garden state and the current selection at
  checkpoint time. Undoing a paste/insert/move/delete restores the selection
  that was active immediately before the change. Marquee select remains
  transient: it does not push history, so undo after a marquee returns to
  whatever selection existed before the marquee started.
- The garden and the trays share one undo history, in the order things were done. Undoing or redoing a change made in the other view switches to that view first, so undo in the garden can take back tray work. "Made in" means the view that was open, wherever in the window the change was made: the canvas, the season plan section and its "Place…", or the right-hand panel.
- In the tray view, undo and redo go to a tray the change was in, and stay on the current one if it is among them. Undoing the addition of a tray goes back to the one that was open before.
- Redo selects what was selected when the change was undone, or if that was in another view or tray, what was selected when the change was made.
- An undo or redo that switches the view ends a drag in progress, which then changes nothing.
- Each of these is one undo step: a delete, a duplicate of several objects, and a seedling dragged to a tray's edge to fill a row, a column, or the tray. Duplicating or turning what can't be leaves no step.
- Typing in a label, position, or size in the right-hand panel changes the garden as it is typed, and is one undo step until the field is left or Enter is pressed. So is picking a color, until the picker closes. A number field that is empty, or holds a size below its smallest, changes nothing, and shows the saved number again once it is left.
- The tray that the first visit to the tray view makes is no undo step, and stays when changes from before that visit are undone.
- Undoing while a bed is still turning puts it back, and any other change finishes the turn first, so a bed is never kept part way.
- Undo and redo leave the collection as it is, except that a custom cultivar removed since comes back with a plant that uses it.
- Cmd/Ctrl+Shift+Z redoes, and so does Ctrl+Y. Cmd+Y is left to the browser. Every shortcut that is a letter works with Caps Lock on.
- In the tray view, keys reach only what is on the screen. Cmd/Ctrl+A selects the current tray's seedlings, Delete removes selected seedlings and nothing in the garden, and Tab does what the browser does with it.
- In the tray view, the right and left arrow keys select the next seedling in the current tray and the one before, a row at a time, and down and up select the nearest in the next row that has any. They go on from the last seedling selected, or start at the first. With Shift they add to the selection. In a tray with no seedlings, up and down change the layer, as in the garden view.
- Seedlings can be copied, cut, and pasted in the tray view, each paste and cut in one undo step. Pasting puts them in the current tray's empty cells, arranged as they were and as near as that fits to where they were, or else in the first cells left, and selects them. If only some fit, a message says so, and the next paste is of the rest. In a full tray it says "Tray 1 is full."
- A pasted seedling is sown anew, in the same sowing, with no label of its own and not hardening off, unless it was cut. Then the first paste moves it, with all of these.
- There is one clipboard. It holds what was copied last, and only the view that came from pastes it: seedlings go into a bed by "Plant out…".
- After undo or redo, any selected ids that no longer exist in the restored garden are scrubbed; selection never references deleted objects.

## Clone (Phase 4 canvas-kit migration, 2026-05-01)

- Alt-click-drag duplicates the clicked object at the drop position.
- Clone is a single undo step: one history entry containing the new object's
  insert plus the selection change (was 2 steps for structures/zones in the
  legacy hook — it eagerly added then moved).
- Plantings: the new planting attaches to whichever bed, pot, planter, or zone
  the cursor is over at drop time, at the place for it nearest to the cursor. If the cursor isn't over any container, the drop is
  silent (no new planting created).
- Snap-dwell (the 500 ms hover-into-container UX from legacy) is not yet
  ported. Container resolution is immediate based on cursor position.

## Alt+drag clone (retired + re-homed 2026-06-20)

- Holding Alt and dragging a selected object duplicates it at the drop position;
  the original stays in place. Committed as a single undo step. A dim ghost of
  each prospective clone tracks the cursor during the drag.
- **Implementation moved seams.** The original lived in `useEricCycleTool`
  (alt+click cycle, then delegate the drag to `useClone(cloneByAltDrag())`).
  When selection migrated into the kit select tool's `pickBest` seam, the kit
  select tool began claiming every pointerdown before any ambient tool could
  run — so the ambient cycle tool's drag channel was never reached and alt-drag
  clone silently broke. The dead cycle tool (and its vendored
  `src/canvas/gestures/` clone surface) were retired, and clone was re-homed
  onto the kit's own `clone` action.
- Now implemented as `createGardenCloneAction` (`src/canvas/tools/gardenCloneAction.ts`),
  registered via `<SceneCanvas actions={{ clone }}>`. The kit select tool
  already carries the alt-body-drag→`clone` binding, so the dispatcher routes
  the gesture here. The commit goes through eric's domain path (NOT the kit
  `cloneAction`'s verbatim scene-node copy): group-expand the selection →
  `insertAdapter.commitPaste` at the drag offset / drop point → apply insert +
  set-selection ops as one undo step via `insertAdapter.applyOps`. The ghost
  rides the shared `usePreviewGhostLayer` (`previewIds`/`previewPose`).
- Structures and zones clone with an offset equal to the drag delta. Plantings
  resolve their new parent from whichever container the cursor is over at drop;
  if no container, the drop is silent (no new planting created).
- Alt-dragging one member of a structure group clones the whole group
  (group-expansion, matching the move action's `expandIds`).
- Alt+click cycling is independent — it lives in `selectTool.pickBest` (e2e
  test 3). Live coverage for clone: e2e test 7; unit: `gardenCloneAction.test.ts`.

## Insert-tool routing and clipboard wiring (Phase 4, 2026-05-05)

- Insert tool (`useInsertTool` + `createInsertAdapter`) is wired into `CanvasNewPrototype` and activates when a structure or zone is armed in the object palette, in any mode; dragging on the canvas materializes the object via `insertAdapter.applyBatch`, creating a single undoable history entry.
- Clipboard (Cmd/Ctrl+C copy, Cmd/Ctrl+X cut, Cmd/Ctrl+V paste) is wired in `App.tsx` via `useClipboardOps(insertAdapter, ...)` and dispatched through `useKeyboardActionDispatch`; each paste or cut creates exactly one undoable batch entry; cut takes every sibling of a grouped structure, as delete does; paste selects the new objects and successive pastes cascade by one grid cell.

## Canvas redesign default + debug overlays (Phase 5, 2026-05-03)

- The canvas pipeline rewritten on the weasel `<Canvas>` + Tool primitive is
  now the default and only pipeline; the legacy `?canvas=new` opt-in flag is
  gone, and the legacy `CanvasStack` + `*LayerRenderer` files have been
  deleted. Behavior at the canvas level is intended to be unchanged.
- Click on empty space inside the seed-starting tray view (no seedling under
  the cursor) clears the current selection. Shift-click on empty space leaves
  the current selection alone (legacy parity).
- The Debug and Theme sections of the right-hand panel and the menu bar's
  "dev" menu show only in development, or with anything in `?debug=`, as in
  `?debug=on`.
- The URL accepts a `?debug=` query param whose value is a comma-separated
  set of overlay tokens. Tokens supported today: `hitboxes` (red 0.3-alpha
  bbox wireframes around each scene node), `bounds` (cyan dashed rectangle
  around the overall scene), `axes` (red +x / green +y axis lines from the
  origin with `(0,0)` label), `grid` (yellow grid at the model's grid step),
  `handles` (muted, half-opacity grey 5px squares marking the drag/resize
  handles for every selectable entity in the scene — 8 per structure/zone
  bbox, a single dot per planting at its world pose, and a single dot per
  seedling at its tray-cell centre; visually distinct from real selection
  handles, which remain blue/white 8px squares drawn only on the current
  selection). Tokens are parsed once at page load; reload to change them.
  Multiple tokens combine, e.g. `?debug=hitboxes,axes`.

## Per-id selection-flash opacity (2026-05-04; rAF tick wired 2026-05-04)

- Selection-flash highlights pulse per-id rather than as a single
  aggregated `max()` opacity across the whole selection. Two simultaneously
  flashing entities ramp independently — one can finish fading while
  another is still at full intensity — instead of being yoked to whichever
  started most recently. Garden mode wires this through
  `EricSceneUi.getOpacity(id)`; seed-starting wires it through a per-id
  `getHighlight(id)` callback that `createSeedlingLayers` reads directly
  from `useHighlightStore.computeOpacity`.
- A single shared rAF tick (`startTickIfNeeded` in `highlightStore.ts`)
  drives the animation loop: it bumps a Zustand `pulse` counter once per
  frame while any flash or hover is active, causing subscribed canvas
  components to re-render and re-sample each entity's opacity. The loop
  self-terminates when both the flash map and the hover set are empty
  (no busy-idle overhead). `useHighlightTick()` is the React hook that
  mounts/unmounts consumer participation.
- `getMaxOpacity()` on `useHighlightStore` computes `max(computeOpacity(id))`
  across all active ids. A store subscriber keeps `uiStore.highlightOpacity`
  in sync so single-channel consumers that don't iterate per-id stay
  accurate without polling.

## Structure & zone drag bounds (2026-05-04)

- Dragging a structure or zone hard-clamps the dragged set's union AABB to
  the garden bounds `[0, widthFt] × [0, heightFt]`. Pushing past an edge
  pins the AABB at that edge — there is no warning, just a stop. Plantings
  are exempt (their pose is decided by container layout strategies, not
  free-space drag).
- While a structure is being dragged, any non-dragging structure whose AABB
  intersects the dragging set is highlighted with a translucent red overlay.
  The clash is non-blocking: releasing still commits the move. The
  highlight clears on drop or cancel.
- Zones do not participate in clash highlighting in either direction —
  zones may freely overlap structures and other zones.

## Multi-tray auto-flow seed-starting layout (v1, 2026-05-04)

- The seed-starting canvas now lays out every tray in `seedStarting.trays` at
  once, left-to-right in insertion order, separated by a fixed
  `TRAY_GUTTER_IN = 6` inches gutter. There is no per-tray `(x, y)` field on
  the data model: a tray's world origin is computed from the running sum of
  prior trays' widths plus `gutter * priorIndex`.
- Default fit-view (Cmd+0 / "Reset view" in seed-starting mode) now fits the
  union AABB of all trays (`seedStartingWorldBounds`), not just the
  `currentTrayId` tray. Single-tray gardens are unaffected — the union
  reduces to the single tray's dimensions.
- Garden file format is unchanged. The first tray contributes zero gutter,
  so existing single-tray gardens render identically.
- Clicking a tray in the TraySwitcher menu now
  both selects it as `currentTrayId` AND zooms+pans the canvas to fit that
  tray (`zoomToTray`). The pan offset is computed against the centered union
  bounds so the tray ends up centered in the viewport.
- Palette drags hit-test against all trays at the cursor position (not just
  the current tray). When the cursor is off every tray, the drop falls back
  to `currentTrayId` so off-tray drops still route somewhere predictable.
- Drag-to-reorder trays is not implemented in v1 (deferred — see
  `docs/TODO.md`).
- Cultivars expose optional `heightFt` and `climber` fields. When unspecified, `heightFt` is undefined and `climber` defaults to false.
- Raised beds expose `trellisEdge: 'N'|'E'|'S'|'W'|null`, default null.
- `cultivarSpacing` derives default pitch and square-foot bucket counts from cultivar metadata; falls back to category defaults when footprint is missing.

- Arrangement supports five new strategies: `square-foot`, `hex`, `trellised-back`, `banded-rows`, `multi`. `computeSlots` accepts an optional `cultivars` arg used by hex (auto-pitch) and trellised-back (front-band routing). The `multi` strategy tags each slot with its source `regionId` so drops route to the correct sub-region.
- The bed-layout optimizer is invoked explicitly from `OptimizePanel` (sidebar) or `OptimizerWizard` (modal). It runs in a Web Worker, returns up to 3 ranked candidates, and applies the user's choice as a single undoable batch. The optimizer module under `src/optimizer/` does not depend on any project types and is designed for later extraction.

## Season plan (2026-12-24)

- The 📅 button, or "Plan a season" in the welcome dialog, opens the Plan screen. With no plans, one is created, so deleting the last plan leaves a fresh one.
- Plans are saved in the browser, apart from the garden file. "Download" saves the current one as a `.plan` file, and "Open" adds a plan from a file and selects it.
- A plan file, or a stored plan, with repeated entry ids gets new ids for the repeats, and one that gives frost dates to a frost-free or any-month climate is read as seasonal.
- The toolbar also picks among plans, renames or deletes one (deleting asks first), starts a new one, and copies one to the next year: same climate, crops, and methods, without the dates set by hand, for planting or for coming out of the ground, and with nothing ordered. Two sowings of one crop stay two in the copy, and a plant that belongs to one of them still does.
- A new plan is for the coming spring: this year through June, and next year from July. In the south it is this year through November, and next year in December.
- A new plan starts out northern. Changing its hemisphere moves it to that hemisphere's default year, and changing it back moves it back, unless the gardener chose the year or a crop has a date set by hand. A year counts as chosen once it is typed, once the plan is a copy to a new year, or when a hemisphere change finds it isn't the old hemisphere's default.
- A plan still named "<year> plan" is renamed when its year changes. A name typed by hand stays.
- Above the tabs are the year, how many weeks ahead to order seeds (3 unless changed, 0 to 26), and a summary of the climate that opens its form. The summary says "estimated from zone" when the frost dates are a zone estimate.
- The climate comes from any of three places. "Use my location" takes the nearest NOAA weather station within 50 miles; the coordinates are used for that search and then dropped. Picking a USDA zone, with "My garden is in the US" ticked, estimates frost dates only if none are entered, and shows the usual range of each. A zone gets no estimate if its dates vary too much, too few of its stations have frost dates, or too many are frost-free or can freeze in any month, and the form says which. Or type the dates. Unticking "US" offers the hemisphere. A failed lookup's message goes away at the next edit. A location is looked up for a minute at most, then the button works again, and a late answer is ignored. What it finds replaces a zone picked while it ran, and any half-typed date, but is dropped if a frost date was typed, or the hemisphere or "US" was changed, meanwhile. A station south of the equator (Pago Pago) sets the southern hemisphere.
- Where it rarely freezes, or can freeze in any month, a station gives no frost dates, so each crop's date is set by hand.
- "Crops" holds one card per crop. "+ Add crops" searches the built-in cultivars and the garden's collection, stays open, and can add the same one twice. Every view, this search included, finds a cultivar the same way: built-in first, then the collection.
- A card shows each step (order, sow, harden off, and transplant or plant) with its date, how it was counted, and its window (order and harden-off steps are single days, with no window). A past order step reads "Order now" while the sowing or planting it is for can still be done, on or before that step's date or the end of its window; after that it shows its date, dimmed like other past steps. The order has a box to tick once it is placed. It then says when, "Ordered Feb 3", and unticking takes that back. The method can be changed where there is more than one. The planting date can be set by hand, which moves the other steps with it, and "Reset to ideal date" undoes that. Where there is no ideal date, as in a frost-free climate, the button reads "Clear date".
- After its steps, a card says when the crop comes out of the ground, once there is a date for it to go in. An estimate reads "Out of the ground about", with how it was counted, such as "11 weeks after sowing" or first frost. It moves with the day the crop goes in. A date set by hand reads "Out of the ground", and "Reset to estimate" takes it back, or "Clear date" for a crop with no estimate. A crop that stays has no date and says "Stays until you say". A date no later than the day the crop goes in isn't used, and the card says so.
- That date is for the plants not yet planted. The card says how many planted ones keep their own dates.
- A card says where its crop is, in the words of the palette's plan section: "12 in Tray 1 · 4 planned in Raised Bed 2", or "Not placed". "Show" closes the screen, opens the view those plants are in, and selects them. With plants in both views it opens the garden and selects the ones there. With seedlings in several trays it opens the first of them, and selects only the seedlings in it. The focus goes to the right-hand panel, which has the controls for those plants. A crop placed nowhere has no "Show".
- "Remove" on a card doesn't ask, and leaves the crop's plants where they are.
- Where no source names an ideal and the date is the middle of the range they give, a note under that step says so: under the transplant, sowing, or planting date until it is set by hand, and under "Sow indoors" when the weeks indoors are such a middle, whatever date is set.
- A card with no date to count from says "Set a planting date to see this crop's schedule".
- A card warns when a date is outside its window, the crop won't survive the zone's winter, the garden can freeze in any month, or there is no timing data. A date later than the window for a crop counted from last frost gets a plainer note.
- "By date" and "Calendar" show every crop's steps together.
- A step's date in another year than the plan's says which, as in "Apr 26, 2028": on cards, in the lists, and in the calendar's details.
- A year or order lead that couldn't be saved (not a whole number, or out of range) changes nothing; leaving the field shows the saved value again.
- A planting date that is half typed changes nothing. Clearing it returns to the ideal date, where there is one.
- A date outside its usual window draws on the calendar as that one day, not the window.
- In the garden view, Tab cycles the selection after a click, on the canvas, on a button, or on what takes no focus, however often it is pressed. It moves on to the next control while the keyboard has the focus on one, the canvas included, or on the button that a dialog closed from the keyboard gave it back to, and when nothing has the focus and no click left it so, as on a new page. In a text field or a menu it always moves on.
- While any modal is open, no garden shortcut acts, so Tab, arrows, Delete, and Cmd+Z do what the browser does with them.
- Every dialog takes the focus as it opens, on the control it starts with if it has one, so Tab goes on inside it. As it closes, the focus goes back to where it was, unless closing it leads somewhere else.
- Escape closes only the topmost layer: a rename, the crop search, a calendar day, or a confirmation, before the screen.
- The tray schedule, the right-hand panel, and the plant list date placed plants and seedlings by the current plan's climate, year, and order lead. A plant takes the method and date of the plan entry it is linked to. With no link, or a link to an entry that isn't in this plan or is for another cultivar, it takes the plan's first entry for its cultivar, and a seedling the first that is started indoors, if there is one. Only the right-hand panel has a date field, which changes the entry.
- A plant placed by hand is linked to the current plan's entry for its cultivar when there is exactly one, and otherwise has no link. That covers dragging into a bed or zone, sowing a cell by click or drag, and filling a row, column, or tray, which links every seedling it sows. In a tray, only entries started indoors count.
- A garden file whose plant has a planted, hardening off, or out of the ground date that isn't a date, or a link that isn't an entry's id, still opens. That plant is planned, not hardening off, still in the ground, or linked to no entry, and the rest of it is kept. A day out of the ground before the planting, or for a plant not planted, is dropped too.
- A seedling dragged onto a row, column, or tray target fills it with seedlings of its own plan entry, or of none if it has none.
- A plan whose name is blank, as one from a file can be, is called "Your plan" wherever it is named.
- The current plan is at the top of both left palettes, under its name ("Your plan" while there is none), with a row for each crop: where it is ("12 in Tray 1 · 4 planned in Raised Bed 2", or "Not placed") and its next job. The tray view lists only crops started indoors. "Open" beside the name opens the Plan screen, and clicking the name collapses the section, which stays collapsed after a reload. The palette's search leaves it alone.
- Beds and zones that share a name are numbered, in the garden's order, wherever the app says where plants are: "Small Pot 1" and "Small Pot 2" in the section, the plan's cards, the dialogs and message below, and the plant list. Two called "Bed 2" are "Bed 2 (1)" and "Bed 2 (2)". Trays are numbered too. The labels themselves don't change.
- The section says what is missing, with a button for it: "Plan a season" with no plan, "Set frost dates" for a seasonal climate with no last frost, or else "Add crops" for a plan with none. The last two open the Plan screen at the climate form and the crop search. A plan with no frost dates still lists its crops.
- Dragging a row works like dragging its cultivar from the palette, and links what it places to that row's entry. In the tray view a row is also a button: a click, Enter, or Space arms it. A row armed when its entry is deleted still sows its cultivar until disarmed.
- "Place…" on a row opens a dialog that asks which bed and how many, or in the tray view which tray, and places them in one undo step, linked to the row's entry. What it places in a bed is planned. It lists beds, pots, planters, and zones, but not exclusion zones, each with how many of the crop fit, and those with no room can't be chosen. It starts on the selected bed, or the current tray, if that has room, and otherwise on the first that has. With no bed it says "Add a bed to your garden first.", and with no tray, "Add a tray first."
- The number starts at what the sowing lacks: in a bed, its seedlings that have no planned plant yet, and in a tray, its planned plants that have no seedling yet. Where it lacks none, it starts at 4. It is never more than fits. A larger number typed is cut to what fits, which the dialog and its button say, and anything but a whole number from 1 can't be placed.
- In a bed with cells, or with no layout, two plants fit when they are at least half of one's spacing plus half of the other's apart, counting a footprint wider than its crop's spacing as the spacing, and when the footprint is inside the walls. They go in straight rows, and in the gaps that other plants leave, if that holds the number asked for. If not, they are staggered where that holds more. The number said to fit is the most the bed holds either way. A plant whose cultivar the garden lacks takes half a foot. A "single", "grid", or "snap points" layout has one place for each slot that is left, whatever the crop's size, and placing there moves the plants already in the bed to its first slots, as dragging one in does.
- The dialog follows the garden while it is open. If the chosen bed goes, it asks for another, and places nothing until there is one. Closing it returns the focus to the row's button.
- In a bed with cells, two plants overlap when their centers are closer than half of one's footprint plus half of the other's, and the cells both reach into are marked red. Where one's spacing reaches the other's footprint but the footprints are clear of each other, the cells they share are marked yellow. Two plants that are never in the ground together get no marks, and neither do hidden ones. Plants that are clear of each other can reach into the same cell, which is not marked, so a bed that "Place…" fills has no marks.
- A plant added by hand, by dragging it from the palette, pasting it, or Alt-dragging a copy, goes to the nearest place inside the walls where its footprint is clear of the other plants'. It may be closer to them than their spacing, which is then marked yellow. While it is dragged from the palette it is shown where it will land. With no clear place left, it goes over what is there, and is marked red. In a "single", "grid", or "snap points" layout it takes the first slot that is left. No plant can be dropped on an exclusion zone, whether it is new or moved there. Moving a plant within a bed puts it in the cell under the pointer, clear or not.
- "Plant out…" moves seedlings from their trays into a bed. It is in the tray view's right-hand panel, for the selected seedlings, in whichever trays they are, or for the whole current tray when none is selected, and on a row of the plan in the garden view whose crop has seedlings. It isn't there when there is nothing to move. While the plants layer is locked it is disabled, and the panel says why.
- It opens the same dialog, which starts with every seedling that fits: "8 of 12 fit. The other 4 stay in the tray." A smaller number can be typed, and a larger one is cut as in "Place…". Those that go are the first by tray, in the garden's order, and then by cell. The bed it starts on is the selected one if that has room, or else the one with the most places planned for them, or else the first with room.
- Seedlings first take the places of the bed's planned plants of the same sowing, which count as room, and then free ones, one crop at a time. A plant of the same cultivar is of the same sowing when both belong to the same plan entry, or neither to any. Each is planted today, with the seedling's cultivar, label, and link. A seedling with no link gives the plant one to the entry it belonged to, so planting it out never moves it to another sowing. A planned plant whose place is taken becomes that plant, and keeps its own link if the seedling has none and is in no entry. It stays where it is, but in a bed with a "grid", "single", or "snap points" layout it may shift when other plants are added with it, as every plant there does. Another sowing's planned plants are left alone.
- The move is one undo step for the bed and the trays, and leaves the tray's cells empty. The dialog closes, and nothing moves, if the chosen bed or all the seedlings go while it is open.
- After it, the view stays as it was, and a message says "12 planted in Raised Bed 2". "Show" opens the garden, fits it to the window, and selects the plants, and "Undo" takes back the move. The message goes after 10 seconds, or at the next change to the garden or trays, so its "Undo" is only ever for that move: if a click on it saves a date being typed, the message goes and nothing is undone. The 10 seconds wait while the pointer is over it or the focus is in it, and start again at each press of Tab. It doesn't take the focus. It is in the status bar, along the bottom of the window, where it covers no plants.
- For someone using the keyboard, the first Tab after a message comes goes to its first button, wherever the focus was. Tab past its last button goes on from there, and Shift+Tab from its first goes back there. After a click, Tab leaves it alone.
- The focus goes back to the button that opened the dialog, or if that has gone, to the row's "Place…" or the right-hand panel. It goes to the right-hand panel when the message goes while the focus is in it.
- While the plants layer is locked, "Place…" and "Plant out…" are disabled in the garden view, and the section says "The plants layer is locked."
- A row's job follows the plant list's next action, worded "Transplant outdoors May 4", "Transplant outdoors by May 8", "Harden off before transplanting", or "Order now". Where a cultivar has several entries, a row whose job has no date, or reads the same as another's, adds the entry's outdoor date where that tells it apart ("Order now · outdoors Jun 15"), and otherwise a number ("sowing 1 of 2"). A row with nothing due says only which sowing it is, by the same rule: "Jun 15 sowing".
- A crop whose cultivar this garden lacks is listed as "Not in this garden's collection", under its species' name, and can't be dragged or armed.
- "2 crops here aren't in the plan" counts the cultivars in the garden and trays that have no entry, in both views, and "Add them" adds one entry for each. A plant whose cultivar the garden lacks isn't counted.
- A long plan scrolls inside the section, which takes at most 40% of the palette's height and gives way first in a short window. In a very short one, the whole palette scrolls.
- A seedling is always dated as started indoors, whatever its entry's method, on the entry's date if one is set. If its crop has no indoor timing, it has no dates.
- With no plan, or a seasonal climate with no last frost, those three show "Set your frost dates in the season plan", which opens the Plan screen over them at the climate form. The tray schedule closes as it opens.
- Plants those views can't date (no timing data, or no frost date to count from and no date in the plan) are named once each in a "No dates for: …" line.
- The tray schedule, the full schedule, and the plant list also show the plan's warnings, in a card's words, one line each with the plants it covers: "Won't survive a zone 4b winter outdoors: Lavender; Pie patch". Where the plan has several sowings of a crop, the line says which: "Basil (Transplant outdoors Mar 1)".
- In the tray schedule and the full schedule, plants with the same cultivar, label, and plan entry are one row, and one calendar bar, with a count: "Basil (12)". A plant with its own label keeps its own, two sowings of one cultivar each have theirs, and seedlings are never counted with plants in a bed.
- "Larger" in the tray schedule opens the same schedule in a dialog, on the same tab, and closes the tray schedule.
- A day's details never cover the calendar. They open beside its month where the calendar is at least 860px wide, as in the Plan screen and a schedule's dialog on a wide window, and below it otherwise.
- On the calendar, a window is one bar across each week it is in, with its text once a week. A week grows to fit its bars, up to eight one above another. A day with more than that says how many: "+2 more".
- A calendar bar too narrow for words, as a single day is in a narrow window, shows only its color. Its tooltip still has the full text, and a screen reader hears everything on a day from the day itself.
- "Full season" shows every month with a step in it. Up to six empty months between two of them are shown, and a longer run is left out, so a step in a far-off year adds one month.
- The right-hand panel lists what is due next: up to five jobs, soonest first, each with its crop, how many plants it is for when that is more than one, and its date or deadline ("May 4", "by May 8", "before transplanting", or "Order now"). It covers the plants in a selected bed, pot, planter, or zone, or the selected plants themselves. With nothing selected it covers every plant in the garden and trays, or in the tray view, the current tray. With several beds or plants selected, it covers them all, each plant once.
- In "Next", an order and hardening off have a box, which marks the job done today and takes it off the list. Sowing, transplanting, and planting have none, since sowing a tray, planting out, and "Mark as planted" record those. An order is ticked off for its whole sowing, whichever of its plants are selected. For plants in no plan entry it has no box, as there is nowhere to keep it. Hardening off is ticked off for the seedlings the panel covers, so a bed's panel has no box for it. After a tick, a message says "Ordered: Basil" or "4 hardening off: Basil", with "Undo", and for seedlings "Show", which behaves as after "Plant out…". The focus goes to the list.
- Hardening off is part of the garden, so undo takes it back like any change there. An order is part of the plan, so only the message's "Undo" or the box on the plan's card does.
- "Next" follows the plant list's rules below for what is still to do and when a job leaves, but keeps a late order and hardening off beside the job they lead to. Two sowings of one cultivar are told apart as in the plan's rows.
- When "Next" is empty it says "Nothing due.", unless there is a reason to give: missing frost dates, "No indoor timing for this crop" for seedlings of a crop that has none (named where there are several crops), or "No dates for: …" for a crop with no timing or no date to count from. Planted plants never need a reason.
- "Full schedule" opens every step for the same plants in a dialog, planted ones included.
- Selecting a plant or a seedling shows which of the plan's sowings it is. Where its cultivar has several, "Planned as" picks one, and each is called by its outdoor step: "Transplant outdoors May 4". Those that share a date are numbered: "Sowing 1 of 2 · Transplant outdoors May 4". Below are the same method and date controls as on the plan's card, with the card's warnings. They change the entry, and the panel says "Changes the whole sowing" when other plants belong to it. A new method, here or on the card, never moves a seedling to another sowing: one with no link is linked to the sowing it was in, which is one undo step. A half-typed date changes nothing.
- A plant in no entry says "Not in your plan", and "Add to plan" adds an entry for its cultivar and links the plant to it. Undo takes back the link and leaves the entry.
- With several plants of one cultivar selected, "Planned as" applies to all of them, and reads "Several sowings" while they differ. With different cultivars selected there is no "Planned as".
- "Mark as planted" sets a planting's date to today. The date can then be changed, and "Mark as not planted" takes it back. When only some of the selected plantings are planted, both are there, each for its own. "Mark 8 as planted" in a bed's panel marks the planned plants whose turn it is, and isn't there when there are none. Of crops that follow each other in one place, that is the one whose time it is, or else the next to go in, and none where another planted crop still stands. Each is one undo step. A date being typed is saved when the field is left, by a click on the canvas or a selection of another plant too, or on Enter, Escape, or a shortcut such as undo, so it is one step however many dates it passes through. A date picked from the calendar is saved at once, however the calendar was opened. Emptying the field, or leaving part of a date in it, changes nothing. Seedlings have none of these.
- Selecting planned plants or seedlings shows their entry's day out of the ground beside its other dates, to change for the whole sowing.
- Selecting planted plants shows the day those plants come out, theirs alone, whatever the plan says later. Until one is set it is the plan's date or the estimate. "Mark as finished" sets it to today, and a message says "8 finished: Peas", or "8 finished" for several crops, with "Undo". "Mark as not finished" takes it back. When only some of the selected plants are finished, both are there, each for its own. A day still ahead can be set too, and "Reset to estimate" or "Clear date" takes it back. A day before the planting changes nothing, and "Mark as finished" waits for a planting date that is still ahead. Each is one undo step, and none works while the plants layer is locked.
- A finished plant has nothing due. It stays in the garden until it is deleted.
- The garden view shows only plants in the ground for the season being planned, or in the ground today. A plan for 2027 opened in August 2026 still shows this year's tomatoes. A plant with no dates always shows, and so does one that is only planned, though its days may fall just outside the season, as garlic's do where the first frost is in January.
- A hidden plant isn't drawn, and can't be reached by a click, Alt-click, the marquee, select all, or Tab. "Mark 8 as planted" on a bed leaves it out. It still moves with its bed, and is deleted with it.
- A bar under the canvas in the garden view chooses "Whole season", which it starts at, or "On a date", which shows only the plants in the ground that day. "On a date" starts at today if that is in the season, and otherwise at the first day something goes in. The choice isn't saved, and is no undo step. The tray view has no bar.
- The date can be typed, picked on a slider that covers the season, or set to "Today", in the season or not. ‹ and › go to the previous and next day that something goes in or comes out. A typed date takes effect on Enter or as the field is left, and an emptied or half-typed one changes nothing. With no plan, the bar goes by planted and finished dates, and says "Plan a season to see when crops come and go."
- Placing or pasting plants that the date hides gives a message, "1 placed: Basil. It goes in May 18, so it isn't shown on Jul 10.", with "Show" and "Undo". After "Plant out…", the message adds "They aren't shown on Jul 10."
- "Show", a click in the plant list, and undo or redo of a change to a hidden plant go to "Whole season", or if that shows none of the plants, to the first day of the first of them. Only those then in sight are selected. Undoing a change to a bed leaves the date alone, whatever hidden plants came with it.
- A bed's panel says "12 plants from other seasons" for those that "Whole season" leaves out, with "Show".
- Under "In the same place at once", a bed's panel lists each two sowings whose plants would overlap while both are in the ground, with the days they share: "Peas and Tomato, May 4 – about Jun 8". The soonest is first, and past ones are left out. It goes by the size of the plants, as the red marks do, and not by spacing. Two sowings of one crop read "Two sowings of Peas". A click on a line selects those plants, and brings them into sight if the date hides them. Where the first of the two is planted and the day of the other has come, "Mark as finished: Peas" marks those in the way as out of the ground today, with a message that has "Undo".
- Marking a bed's plants as planted starts their days on that date, so the day shown can hide them. A message then says "8 planted. They aren't shown on Jun 1.", with "Show" and "Undo".
- A planted plant that came out before the plan's season began doesn't count for the plan: its card and row don't say where last year's plants are, and "2 crops here aren't in the plan" leaves them out. The plant list still has them.
- A plant fills a pot laid out for one when no other plant shown there is in the ground at the same time.
- Plants compete for space only while both are in the ground, so one bed can hold peas and then tomatoes. One can go in the day the other comes out. This goes for what "Place…" and "Plant out…" say fits, for where a plant that is dropped or added lands, and for the marks on plants that are too close. In a "single", "grid", or "snap points" layout, each plant in turn takes the first slot that no plant in the ground with it has.
- "Place…" says when the crop is in the ground, "In the ground May 18 – about Oct 14", or "In the ground from Apr 1" where nothing says when it comes out. Its numbers are for that time. With no plan it says nothing.
- "Plant out…" counts from today. Where another crop is still in the ground in a planned plant's place, or is planned to be and wasn't when the plant was to go in, the seedling takes a free place instead. Plants of one sowing never keep each other from their planned places, however close. The planned plant moves there with it. With no free place, the seedling doesn't fit.
- In "Whole season", a plant that takes another's place later on is drawn over it, half transparent, and solid while selected. A click picks the one on top, and Alt-click the ones under it.
- While a plant is dragged, from the palette or in the garden, the marks follow it. Hidden plants that it would be too close to are drawn faintly under the marks. Plants that move with their bed have none of this. A copy dragged with Alt has no marks until it is dropped.
- Changing plans or the date drops the plants it hides from the selection. Selected plants whose own dates change stay in sight and selected until something else is selected.
- Seedlings have the same controls for hardening off: "Mark as hardening off", "Hardening off since" with its date, and "Mark as not hardening off". They work while the plants layer is locked. A seedling that is moved keeps its date, and planting it out ends it.
- While the plants layer is locked, "Planned as" and the planted controls are disabled for plantings, and the panel says "The plants layer is locked." The entry's method and date can still be changed.
- A click on a row of the plant list selects that plant in the view it is in, and switches to that view if need be.
- A seedling in no tray, which an old file can hold, is "Not in a tray" in the plant list. A line above the list says that such seedlings have no dates, names them, and says how to remove one.
- The plant list calls each plant "Planned", "Planted", "Finished", or "Seedling", and filters by the same four. A plant is finished from the day it comes out. A seedling that has begun hardening off is "Seedling, hardening off".
- Its next action is the first thing still to do for that plant. A planted or finished plant has none, and a seedling starts at hardening off. A seedling and a planned plant of one plan entry are the same plant at two stages, so once an entry has as many seedlings as planned plants, those planned plants no longer need ordering or sowing. Plants of one cultivar in no entry are matched up the same way. Once an order is placed, no plant of that sowing needs ordering. A seedling that has begun hardening off goes on to transplanting, and so do as many planned plants of its entry.
- A next action stays until its window ends or its own date passes, whichever is later, and past its own date gives its deadline: "Transplant outdoors (by May 8)". A past order reads "Order seeds (now)" until the day it is time to sow or plant, and then gives way to that. Past its own date, hardening off reads "Harden off (before transplanting)", and gives way on the transplant date. The "All actions" column keeps every step.
- In the Flat and By plant lists and the calendar's details, a step's date is shown with its window, without repeating an end of it: "Mar 19 (to Apr 2)", "Apr 2 (from Mar 19)", or "Mar 26 (Mar 19 – Apr 2)". The By date list puts the date in the heading, and adds only "(window ends Oct 28)" when the window runs past it.

### Saving in the browser

- The garden, the collection, and plans are saved in the browser as they change. If the browser refuses one, because its storage is full or turned off, a message over everything names what isn't saved, each plan by name, and which button downloads it to a file. The app keeps running. If the fault is eric's own and not the storage's, the message says that instead.
- The message goes once saving works again. Dismissed, it stays away until a save has worked and another fails, or until something else fails to save. An unsaved plan is tried again on its own, the garden at its next change, and the collection whenever the garden is saved.
- The collection is saved apart from the garden, and in it. If there is no room for the separate copy but the garden was saved, the older separate copy is deleted, so that a reload takes the garden's.
- Tabs of the same browser keep to one garden: a change saved in one opens in the others at once, and undo there starts afresh. Opening a tab saves nothing by itself. If a tab's garden couldn't be saved, it stays open, and the other tab's is set aside before this one is saved over it. If only its collection couldn't, its last garden, which holds that collection, is set aside, and the other tab's opens. An open collection editor takes in the other tab's changes, and keeps what was added and removed in it.
- If the saved garden can't be read, can't be drawn, or was saved by a newer version, the default garden opens. The unreadable text is kept in the browser's storage under `garden-planner-autosave-damaged` (then `-damaged-2`, and so on). Until it has been kept, nothing is saved over it.
- If a saved plan can't be read, or was saved by a newer version, it isn't shown, and its record is never written over. The same happens when another tab saves such a plan while this one has it open.
- Each kept garden and unreadable plan has a message every time the app opens. "Download it" gives its text as a file. "Remove it" asks first, then deletes that one record, unless it has changed or can be read by then. A kept garden that can be read, as after an update or from another tab, can be downloaded and then opened with "Load".
- "Load" refuses a garden file that is damaged or from a newer version, says which, and leaves the open garden as it was.
- While a dialog is open, the messages are inside it, where a screen reader can reach them.

### `packages/planner`

- The dating rules, crop timing, plan file format, and frost station lookup live in `packages/planner` (`@eric/planner`). It has no dependencies, and no DOM, storage, network, or clock: the app passes in today's date, the station file's text, and new ids.
- Each crop's timing, with the pages it came from, is in `packages/planner/src/crops/`. A crop without timing is listed in `TIMING_GAPS` with the reason.
- `packages/planner/data/frost-stations.txt` holds each NOAA station's position, hardiness zone, and median frost dates (1991–2020 normals, and the 2023 USDA zone map). Rebuild it with `node packages/planner/scripts/build-frost-stations.mjs`, which downloads its sources into `.cache/`.
