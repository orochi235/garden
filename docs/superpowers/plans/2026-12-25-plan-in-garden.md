# Season Plan in the Garden and Tray Views: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A planned crop is something the gardener places in a bed or tray, and every bed, tray, and plant says what is due next.

**Architecture:** Plants carry an optional `planEntryId`, and plantings an optional `plantedOn`. Three pure modules in `src/model` answer every question the screens ask: which entry a plant belongs to, what is due, and what fits in a bed. The store gains batch actions and a single undo history. The palettes, the right-hand panel, one dialog, and the plan's cards read from those.

**Tech Stack:** TypeScript 6.0, React 19, Zustand 5, Vitest 5, Playwright, `@weasel-js/*` ^2.1, `@eric/planner` (workspace).

**Spec:** `docs/superpowers/specs/2026-12-25-plan-in-garden-design.md`. Read it with this plan.

## Global Constraints

- The app works after every task: each push to `main` deploys. Pushing needs Mike's say-so; committing on `main` doesn't.
- `packages/planner` knows nothing of beds, trays, or eric's types, and has no dependencies.
- Files saved before this load unchanged. Their plantings are planned and unlinked. `Garden.version` stays 1.
- Links are never repaired or cleared because a plan changed.
- Nothing asks a question when a plant is dropped.
- Every new control works by keyboard and has an accessible name. New labels use sentence case. Oxford commas in copy, comments, and commit messages.
- Dates are ISO `YYYY-MM-DD`; today is `todayIso()` from `src/components/schedule/calendar/calendarLayout.ts`. Pure functions take `today` as an argument.
- Look up cultivars in screens with `findCultivar(collection, id)`.
- Each task updates `docs/behavior.md` for what it changes, in the same commit.
- Local runs: `npx biome check <named files>` and one test file at a time. Typecheck, build, and wider test runs go to the fleet through `onto do` or `onto test`; browser tests through `onto do --gui`. Before each commit follow the `prepare-js-commit` skill, except its branch rule.
- Commit trailers follow the session's attribution reminder.

## Review Focus

1. The garden changes while the "Place…" dialog is open, as when another tab deletes the bed: nothing moves, and no seedling is lost. (Task 9)
2. The plantings layer is locked: placing, marking, and planting out change nothing, and a seedling stays in its tray. (Tasks 7 and 9)
3. The number field is empty, 0, or more than fits: the button is disabled, or the number is capped at what fits, never NaN plants. (Task 7)
4. An armed plan row's entry is deleted in the Plan screen or another tab: clicks still sow the cultivar, and no error is thrown. (Task 5)
5. A garden file holds a `plantedOn` that isn't a real date, such as `2027-02-30`: the plant loads as planned. (Task 1)

## Decisions this plan adds to the spec

- **An unlinked seedling** belongs to the plan's first entry for its cultivar that is started indoors, or failing that the first entry of any method. The spec says only "first".
- **"Place…" leaves out exclusion zones,** those with `pattern: 'crosshatch'`, and structures that hold no plants.
- **Spacing when filling a bed:** two plants fit when their centers are at least the sum of their `rSpacing` apart, and a plant's footprint circle lies inside the plantable bounds. `single`, `grid`, and `snap-points` layouts offer their free slots instead.
- **The "12 planted" message goes away at the next change to the garden,** or after 10 seconds, so its "Undo" can only undo that move.
- **The plant list** shows "Planned", "Planted", or "Seedling" as a plant's stage, and its next action follows the "Next" list's rules. Today it calls every plant in a bed planted.

## File structure

```
src/model/planLinks.ts               which entry a plant belongs to, and where an entry's plants are
src/model/dueJobs.ts                 what is due, how many, and until when
src/model/bedSpace.ts                free positions in a bed
src/store/planTargets.ts             the link for something being placed, from the current plan
src/store/history.ts                 unchanged; one stack is used in place of two
src/actions/view/showPlants.ts       opens the right view and selects plants
src/components/plan/PlanSection.tsx  the plan at the top of both palettes
src/components/plan/PlaceDialog.tsx  which bed or tray, and how many
src/components/plan/EntryDateFields.tsx  date and method controls, taken out of PlanEntryCard
src/components/sidebar/NextJobs.tsx  the "Next" list
src/components/sidebar/PlantPlan.tsx "Planned as", date, method, and planted
src/components/sidebar/NurseryPanel.tsx  the right-hand panel in the tray view
src/components/ActionNotice.tsx      "12 planted in Raised Bed 2", with Show and Undo
tests/e2e/plan-in-garden.spec.ts
```

---

### Task 1: The two saved fields

**Files:**
- Modify: `src/model/types.ts`, `src/model/nursery.ts`, `src/scene/gardenScene.ts:74`, `src/scene/gardenConverters.ts:133,242`, `src/utils/file.ts` (`deserializeGarden`), `src/canvas/adapters/insert.ts` (both `createPlanting` calls in `commitPaste`), `packages/planner/src/plan.ts` (`copyPlanToYear`), `packages/planner/src/index.ts`
- Test: `src/scene/gardenConverters.test.ts`, `src/utils/file.test.ts`, `src/canvas/adapters/insert.test.ts`, `packages/planner/src/plan.test.ts:113`

**Interfaces:**
- Produces: `Planting.planEntryId?: string`, `Planting.plantedOn?: string`, `Seedling.planEntryId?: string`. `createPlanting({…, planEntryId?, plantedOn?, label? })` and `createSeedling({…, planEntryId? })`. `@eric/planner` exports `isDate(text: string): boolean`. `copyPlanToYear(plan, year, newId)` calls `newId` once, for the plan.
- An absent field stays absent: no key with the value `undefined` in a saved file or a scene node.

- [ ] **Step 1: Write the failing tests**

```ts
// gardenConverters.test.ts
it("keeps a planting's plan entry and planting date through the scene", () => {
  // a garden with one bed and two plantings: { planEntryId: 'e1', plantedOn: '2027-05-04' }, and neither
  expect(back.plantings[0]).toMatchObject({ planEntryId: 'e1', plantedOn: '2027-05-04' });
  expect(back.plantings[1]).not.toHaveProperty('planEntryId');
  expect(back.plantings[1]).not.toHaveProperty('plantedOn');
});

// file.test.ts
it('saves and loads plan entries and planting dates', () => {
  const back = deserializeGarden(serializeGarden(garden));
  expect(back.plantings[0]).toMatchObject({ planEntryId: 'e1', plantedOn: '2027-05-04' });
  expect(back.nursery.seedlings[0].planEntryId).toBe('e2');
});
it.each([42, '', null, {}])('drops a plan entry of %j', (bad) => { /* planting and seedling: no planEntryId */ });
it.each(['2027-02-30', 'soon', 20270504, ''])('loads a planting date of %j as planned', (bad) => { /* no plantedOn */ });

// insert.test.ts, once with a dropPoint and once without
it('pastes a planted plant as planned, in the same sowing', () => {
  expect(pasted.planEntryId).toBe('e1');
  expect(pasted).not.toHaveProperty('plantedOn');
});

// plan.test.ts: replaces the expectation that a copy's entry ids are new
expect(copy.id).not.toBe(plan.id);
expect(copy.entries.map((e) => e.id)).toEqual(plan.entries.map((e) => e.id));
```

- [ ] **Step 2: Run each file and see the new tests fail.** `npx vitest run <file>`, one file at a time.
- [ ] **Step 3: Implement.** The bad-value tests apply to the scene format and the older array format, so clean the garden once at the end of `deserializeGarden`, on both paths.
- [ ] **Step 4: Run the same files.** Expected: PASS.
- [ ] **Step 5: Commit** `save which plan entry a plant belongs to, and when it was planted`

### Task 2: Matching, and schedules that follow it

**Files:**
- Create: `src/model/planLinks.ts`, `src/model/planLinks.test.ts`
- Modify: `src/model/placedPlantSchedule.ts`, `src/components/schedule/scheduleViewModel.ts` (`groupAlikePlants`), `src/components/schedule/ScheduleView.tsx` (`SchedulePlantInput`), and what feeds it: `PropertiesPanel.tsx`, `TraySwitcher.tsx`, `PlantsListView.tsx`
- Test: `src/model/placedPlantSchedule.test.ts`, `src/components/schedule/scheduleViewModel.test.ts`

**Interfaces:**
- Produces:

```ts
export type Stage = 'planned' | 'planted' | 'seedling';
export interface PlantRef {
  id: string;
  cultivarId: string;
  stage: Stage;
  parentId: string;        // a bed, zone, or tray
  planEntryId?: string;
  label?: string;
}
/** Every planting, and every seedling that is in a tray. */
export function plantRefs(garden: Garden): PlantRef[];
export function entryMethod(entry: PlanEntry): Method | undefined;   // its own, or its crop's default
export function entryFor(plant: Pick<PlantRef, 'cultivarId' | 'stage' | 'planEntryId'>, plan: Plan): PlanEntry | undefined;
/** The entry to link when a cultivar is placed: the only candidate, or none. In a tray, only indoor entries count. */
export function soleEntry(cultivarId: string, inTray: boolean, plan: Plan): PlanEntry | undefined;
export interface Placement { parentId: string; label: string; stage: Stage; plantIds: string[] }
/** In the order the garden holds beds, then zones, then trays. */
export function placementsByEntry(garden: Garden, plan: Plan): Map<string, Placement[]>;
/** Cultivars growing or planned here with no entry, each once. */
export function unplanned(garden: Garden, plan: Plan): { cultivarId: string; cropId: string }[];
```

- `SchedulePlantInput` gains `stage?: Stage` and `planEntryId?: string`; `schedulePlacedPlants` takes the same shape.

- [ ] **Step 1: Write the failing tests**, with a plan holding basil entries `a` (May 11) and `b` (Jun 15):

```ts
it('follows the link over the order of the entries');         // planEntryId 'b' → b
it('ignores a link to another cultivar');                     // a tomato linked to 'b' → tomato's entry
it('falls back to the first entry when the link is unknown'); // 'gone' → a
it('finds no entry for a cultivar not in the plan');          // undefined
it('gives an unlinked seedling the first indoor entry');      // a is direct, b indoors → b; a planting → a
it('gives an unlinked seedling any entry when none is indoors');
it('links only when there is one candidate');                 // soleEntry: 2 → undefined; 1 → it; in a tray, 1 direct → undefined
it('lists where each entry is, by place and stage');          // 12 seedlings in Tray 1, 4 planned in Raised Bed 2
it('lists each unplanned cultivar once');

// placedPlantSchedule.test.ts
it('dates two sowings of one cultivar apart');                // links a and b → 2027-05-11 and 2027-06-15
it('dates a seedling as started indoors, whatever its entry says');  // direct entry with outdoorDate 2027-05-20 → transplant on it, and a harden-off step
it('puts a seedling whose crop has no indoor timing in noTiming');

// scheduleViewModel.test.ts
it('keeps two sowings of one cultivar in separate rows');     // same label, planEntryId a and b → 2 groups
it('keeps seedlings apart from plants in a bed');
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `timingFor` comes from `@eric/planner`. A seedling is dated by calling `planEntry` with `method: 'indoors'`, after checking that `timingFor(...).methods.indoors` exists, since `planEntry` would otherwise fall back to the crop's default.
- [ ] **Step 4: Run the four test files, and `src/components/schedule/ScheduleView.test.tsx`.** Expected: PASS.
- [ ] **Step 5: Commit** `date each plant by its own sowing`

### Task 3: What is due

**Files:**
- Create: `src/model/dueJobs.ts`, `src/model/dueJobs.test.ts`
- Modify: `src/components/plants/plantsViewModel.ts`, `src/components/plants/PlantsListView.tsx`, and their tests

**Interfaces:**
- Consumes: `PlantRef`, `entryFor` (Task 2).
- Produces:

```ts
export interface DueJob {
  key: string;             // unique in a list, stable between renders
  entryId: string | null;  // null for plants in no entry
  cultivarId: string;
  actionId: string;        // 'order' | 'sow' | 'harden-off' | 'transplant' | 'sow-outdoors' | 'plant-out'
  label: string;           // the engine's step label
  date: string;
  count: number;
  when: { kind: 'on'; date: string } | { kind: 'by'; date: string } | { kind: 'before-transplant' } | { kind: 'order-now' };
}
export interface DueResult { jobs: DueJob[]; noIndoorTiming: string[] }  // cultivar ids
/** `scope` is the plants asked about; `all` is every plant, which decides what is already sown. */
export function dueJobs(scope: PlantRef[], all: PlantRef[], plan: Plan, today: string, collection?: Collection): DueResult;
/** The first job for an entry, as if one plant were planned when it has none placed. */
export function nextJob(entry: PlanEntry, all: PlantRef[], plan: Plan, today: string, collection?: Collection): DueJob | undefined;
```

**Counting,** for one entry (or one cultivar with no entry), where `P` and `S` are its planned plants and seedlings in `all`, and `p` and `s` those in `scope`:

| Entry's method | Job | Count |
|---|---|---|
| indoors | order, sow | `min(p, max(0, P − S))` |
| indoors | harden off, transplant | `max(p, s)` |
| direct, plant | every step | `p` |
| direct, plant | harden off and transplant of its seedlings, dated indoors | `s` |

A count of 0 gives no job. Planted plants count nowhere. Jobs sort by `date`, then by step order.

- [ ] **Step 1: Write the failing tests.** Tomato, last frost Apr 20: order Feb 16, sow Mar 9 (window Feb 23 to Apr 6), harden off Apr 27, and transplant May 4 (window Apr 20 to May 8).

```ts
it('lists every step for four planned plants');                       // today Jan 1: 4 jobs, count 4
it('starts a seedling at hardening off');
it('asks only for the seedlings still to sow');                        // P 12, S 8 → sow 4, transplant 12
it('never counts more than a bed holds');                              // bed p 4 of P 12, S 0 → sow 4
it('asks nothing for a planted plant');
it('counts a tray by its seedlings');                                  // scope 12 seedlings, P 4 → transplant 12
it('keeps a job to the end of its window');                            // May 6 → { kind: 'by', date: '2027-05-08' }; May 9 → gone
it('keeps a hand-set date past its window until that date');           // outdoorDate Jun 1, today May 25 → { kind: 'on', date: '2027-06-01' }; Jun 2 → gone
it('keeps hardening off while its transplant is due');                 // May 1 → 'before-transplant'; May 9 → gone
it('says to order now while it can still help');                       // Mar 1 → 'order-now'
it('names a crop with no indoor timing');                              // a direct-only crop's seedling → noIndoorTiming, no jobs
it('gives an unplaced entry its next job');                            // nextJob, today Apr 10 → harden-off
it('dates plants in no entry by the climate');                         // entryId null, transplant 2027-05-04
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Call `planEntry` once for each group, not once for each plant. An order's `when` is `order-now` when the step's `overdue` is true, and the job is gone when the step is past and not overdue.
- [ ] **Step 4: Move the plant list onto it.** `PlantRow.stage` becomes `Stage`, shown as "Planned", "Planted", or "Seedling", with the stage filter offering all three. `nextAction` is the plant's first `DueJob`, so a planted plant has none. Compute jobs once for each group of like plants, not for each row.
- [ ] **Step 5: Run `dueJobs.test.ts` and the plant list's tests.** Expected: PASS.
- [ ] **Step 6: Commit** `work out what is due for a bed, a tray, or a plant`

### Task 4: Placing with a link

**Files:**
- Create: `src/store/planTargets.ts`, `src/store/planTargets.test.ts`
- Modify: `src/store/gardenStore.ts` (`addPlanting`, `sowCell`, `fillTray`, `fillRow`, `fillColumn`), `src/store/uiStore.ts`, `src/components/palette/paletteData.ts`, `src/components/palette/PaletteItem.tsx`, `src/canvas/drag/gardenPaletteDrag.ts`, `src/canvas/drag/seedFillTrayDrag.ts`, `src/canvas/tools/usePaletteDropTool.ts`, `src/canvas/tools/useSowCellTool.ts`, `src/canvas/tools/useFillTrayTool.ts`
- Test: `src/store/gardenStore.test.ts`, `src/canvas/tools/useSowCellTool.test.ts`, `src/canvas/tools/useGardenPaletteDropTool.test.ts`, `src/canvas/drag/seedFillTrayDrag.test.ts`

**Interfaces:**
- Consumes: `soleEntry` (Task 2).
- Produces:

```ts
// planTargets.ts: the given entry, or the current plan's only one for this cultivar
export function linkFor(cultivarId: string, opts: { inTray: boolean; planEntryId?: string }): string | undefined;
// store
addPlanting(opts: { parentId; x; y; cultivarId; planEntryId?: string }): void;
sowCell(trayId, row, col, cultivarId, opts?: { replace?: boolean; planEntryId?: string }): void;
// fillTray, fillRow, and fillColumn take the same opts
// uiStore: `armedPlanEntryId` and `seedDragPlanEntryId`, each string | null, set with
setArmedCultivarId(id: string | null, planEntryId?: string): void;
setSeedDragCultivarId(id: string | null, planEntryId?: string): void;
// PaletteEntry gains `planEntryId?: string`; paletteData exports `plantingEntry(c: Cultivar): PaletteEntry`
```

- The store saves the link it is given and never looks one up. The four commit sites call `linkFor`.
- `armedPlanEntryId` is null whenever `armedCultivarId` is.

- [ ] **Step 1: Write the failing tests**

```ts
it('links an ordinary drop to the only entry for its cultivar');
it('leaves an ordinary drop unlinked when there are two entries, or no plan');
it('keeps the entry a plan row was dragged from');             // two entries, dragged the second
it('links every seedling a row fill sows');
it('sows with the armed entry, and forgets it when disarmed');
it('disarms the row clicked, not another sowing of its cultivar'); // armed = same cultivarId and same planEntryId
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement,** then run the same files and `src/components/palette/PaletteItem.test.tsx`. Expected: PASS.
- [ ] **Step 4: Commit** `link a plant to its plan entry as it is placed`

### Task 5: The plan in the palettes

**Files:**
- Create: `src/components/plan/PlanSection.tsx`, `PlanSection.module.css`, `PlanSection.test.tsx`
- Modify: `src/components/palette/ObjectPalette.tsx`, `src/components/palette/NurseryPalette.tsx`, `src/components/palette/PaletteItem.tsx` (export `SmallPlantIcon`), `src/store/uiStore.ts`, `src/components/plan/PlanScreen.tsx`
- Test: `tests/e2e/plan-in-garden.spec.ts`

**Interfaces:**
- Consumes: `placementsByEntry`, `unplanned`, `entryMethod`, `nextJob`, `plantingEntry`.
- Produces: `<PlanSection view="garden" | "nursery" onDragBegin={…} />`, with an empty actions area at the end of each row that Tasks 7 and 9 fill. `describePlacements(placements: Placement[]): string`, exported for Task 10: "12 in Tray 1 · 4 planned in Raised Bed 2 · 2 planted in Pot", or "not placed". `uiStore.planFocus: 'climate' | 'crops' | null`, read once by `PlanScreen` to open the climate form or the crop search; `openPlan(focus?)` sets it and `planOpen`.

- [ ] **Step 1: Write the failing component tests**

```tsx
it('offers to plan a season when there is no plan');           // button "Plan a season" → planOpen
it('asks for frost dates');                                    // "Set your frost dates to see when to plant." → openPlan('climate')
it('asks for crops');                                          // "Your plan has no crops yet." → openPlan('crops')
it('shows each crop with where it is and its next job');
it('lists only crops started indoors in the tray view');
it('tells two sowings of one cultivar apart by their dates');
it('adds what is growing here but not planned');               // "2 crops here aren't in the plan" → "Add them" → 2 entries, section line gone
it('lists a crop this garden lacks, and says why it cannot be placed'); // "Not in this garden's collection"; dragging does nothing
it('arms a row in the tray view, by click and by Enter');
it('still sows when the armed entry has been deleted');        // Review Focus 4
it('stays collapsed after a reload');                          // localStorage 'garden-planner-plan-section'
```

The needed-frost-dates state applies only as `usePlacedSchedule` has it: a seasonal climate with no last frost. Crops are still listed under it.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The section's heading is the plan's name, a button with `aria-expanded`, beside an "Open" button for the Plan screen. The palettes' search leaves the section alone.
- [ ] **Step 4: Run the component tests.** Expected: PASS.
- [ ] **Step 5: Write the browser tests:** drag the second of two basil rows into a raised bed, and see the new planting's `planEntryId` through `window.__gardenStore`; arm a tomato row in the tray view, click a cell, and see the seedling's.
- [ ] **Step 6: Run them on the fleet** with `onto do --gui --kind test --expect 3m --about "…" -- npx playwright test --config tests/e2e/e2e.config.ts plan-in-garden`. Expected: exit 0.
- [ ] **Step 7: Commit** `put the season plan in both palettes`

### Task 6: What is due, and one plant's plan

**Files:**
- Create: `src/components/sidebar/NextJobs.tsx`, `PlantPlan.tsx`, `NurseryPanel.tsx`, a test file for each, `src/components/plan/EntryDateFields.tsx`
- Modify: `src/components/sidebar/PropertiesPanel.tsx`, `SelectionPanel.tsx`, `Sidebar.tsx`, `src/components/App.tsx:80-91`, `src/components/plan/PlanEntryCard.tsx`, `src/store/gardenStore.ts`

**Interfaces:**
- Consumes: `dueJobs`, `entryFor`, `plantRefs`.
- Produces:

```ts
<NextJobs scope={PlantRef[]} name={string} />          // at most 5 jobs; "Full schedule" opens ScheduleModal
<PlantPlan plants={PlantRef[]} />                      // one or more plants of one cultivar
<EntryDateFields planned={PlannedEntry} onChange={…} /> // the card's method and date controls
// store; each is one undo step, and does nothing when the plantings layer is locked and plantings are involved
linkPlants(ids: string[], planEntryId: string): void;  // plantings and seedlings
markPlanted(plantingIds: string[], date: string | null): void;  // null removes the field
```

- [ ] **Step 1: Write the failing tests**

```tsx
// NextJobs
it('names each job, its crop, count, and date');        // "Transplant outdoors", "Tomato, Roma (4)", "May 4"
it('words a deadline');                                 // "by May 8", "before transplanting", "Order now"
it('shows five jobs and leaves the rest to the full schedule');
it('says when nothing is due');                         // "Nothing due."
it('says a crop has no indoor timing');                 // "No indoor timing for this crop"
it('links to the frost dates when they are missing');
// PlantPlan
it('moves a plant to another sowing of its cultivar');  // menu options told apart by date
it('changes the date for the whole sowing, and says so'); // "Changes the whole sowing", only when the entry has other plants
it('adds an unplanned plant to the plan and links it'); // "Not in your plan" → "Add to plan"
it('marks a plant planted, edits the date, and takes it back');
it('has no planted control for a seedling');
// panels
it('shows the whole garden when nothing is selected');
it("shows a bed's jobs, and marks all its planned plants planted");
it('shows the current tray when nothing is selected in the tray view');
it('applies one sowing to several plants of a cultivar');
// App
it('opens the right-hand panel in the tray view, and keeps a width for each view');
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Move the card's method and date controls into `EntryDateFields` first, with `PlanEntryCard`'s tests passing unchanged. A half-typed date changes nothing, as on the card. The bed's present "Schedule" button and its inline schedule give way to "Next" and "Full schedule".
- [ ] **Step 4: Run each test file.** Expected: PASS.
- [ ] **Step 5: Run `npm run test:visual` on the fleet.** The right-hand panel changes in garden shots. Look at each changed image before updating its baseline, and say in the commit which changed.
- [ ] **Step 6: Commit** `say what is due next for the garden, a bed, a tray, or a plant`

### Task 7: "Place…"

**Files:**
- Create: `src/model/bedSpace.ts`, `src/model/bedSpace.test.ts`, `src/components/plan/PlaceDialog.tsx`, `PlaceDialog.module.css`, `PlaceDialog.test.tsx`
- Modify: `src/store/gardenStore.ts`, `src/components/plan/PlanSection.tsx`

**Interfaces:**
- Produces:

```ts
export function plantableParents(garden: Garden): (Structure | Zone)[];
/** Up to `limit` free positions, parent-local, left to right and then top to bottom. */
export function freePositions(parent: Structure | Zone, existing: Planting[], cultivarId: string, limit: number): { x: number; y: number }[];
// store; each returns how many it placed, in one undo step
placeMany(parentId: string, cultivarId: string, count: number, planEntryId?: string): number;
sowMany(trayId: string, cultivarId: string, count: number, planEntryId?: string): number;
// The dialog; Task 9 adds the plant-out kind
type PlaceRequest = { kind: 'place' | 'sow'; cultivarId: string; planEntryId?: string };
<PlaceDialog request={PlaceRequest} onClose={() => void} />
```

- [ ] **Step 1: Write the failing tests**

```ts
// bedSpace: a 4 ft × 4 ft raised bed, a cultivar with footprint 1 ft and spacing 2 ft
it('fills in reading order at the crop spacing');         // every pair at least 2 ft apart; each y ≥ the one before
it('keeps clear of what is there by both spacings');
it('keeps the footprint inside the walls, and inside a round pot');
it('offers the one slot of a pot, and none once it is taken');
it('gives nothing for a crop wider than the bed');
it('leaves out paths, fences, and exclusion zones');      // plantableParents
// store
it('places many in one undo step, linked');
it('sows the empty cells in reading order, in one undo step');
it('places what fits and says how many');                 // asked 50 → returns the number that fit
it('places nothing while plantings are locked');          // returns 0. Review Focus 2
```

```tsx
// PlaceDialog
it('lists each bed with how many fit');                   // "Raised Bed 2 (4 fit)"; full ones disabled
it('places the number asked for in the chosen bed');
it.each(['', '0', '-1', '1.5'])('cannot place %j');       // Review Focus 3
it('caps the number at what fits');                       // Review Focus 3
it('says so when there is no bed, or no tray');           // "Add a bed to your garden first." / "Add a tray first."
it('works by keyboard alone, and returns the focus to the row');
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Cell positions come from `validCellsForContainer(getPlantableBounds(parent), cellSizeFt)`; a parent with no layout uses 1/6 ft cells. `placeMany` ends with `rearrangePlantings`, as `addPlanting` does.
- [ ] **Step 4: Add "Place…" to each row** of the plan section: beds in the garden view, trays in the tray view.
- [ ] **Step 5: Run the test files.** Expected: PASS.
- [ ] **Step 6: Commit** `place several of a planned crop at once`

### Task 8: One undo history

**Files:**
- Modify: `src/store/gardenStore.ts:309-318,430-450,519-529,1107-1160`, `src/store/uiStore.ts` only if needed
- Test: `src/store/gardenStore.test.ts`, `src/store/gardenStore.undo-inplace.test.ts`

**Interfaces:**
- Produces: one `HistoryStack<UndoStep>`, where `UndoStep = { scene: GardenSerializedScene; base: GardenBase; nursery: NurseryState; view: AppMode }` and `view` is where the change was made. `checkpoint()`, `undo()`, `redo()`, `canUndo()`, and `canRedo()` keep their signatures. `commitBoth(updates: Partial<Garden>)`, internal, for a change to both.

- [ ] **Step 1: Write the failing tests**

```ts
it('undoes changes in the order they were made, across views');
it('switches to the view a change was made in, on undo and on redo');
it('restores the selection that went with the step');          // after the switch, which clears it
it('undoes tray work from the garden view');
it('leaves the collection alone');                             // existing tests still pass
it('keeps the scene instances');                               // garden and nursery, undo and redo
it('starts afresh when a garden is loaded');
```

  Three existing tests assert the old behavior and are deleted: `gardenStore.test.ts:762` and `:783`, and the "NOT live nursery edits" half of `gardenStore.undo-inplace.test.ts:29`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** A redo step carries the view of the change it repeats, not the view it was undone from. Change the view before the selection: `setAppMode` clears the selection. Correct the comments that describe two stacks.
- [ ] **Step 4: Run both files, then the whole suite with `onto test`,** since drags, deletes, and shortcuts all checkpoint. Expected: PASS.
- [ ] **Step 5: Commit** `undo garden and tray changes in one history`

### Task 9: From tray to bed

**Files:**
- Create: `src/actions/view/showPlants.ts`, `src/components/ActionNotice.tsx`, `ActionNotice.module.css`, a test file for each
- Modify: `src/store/gardenStore.ts`, `src/store/uiStore.ts`, `src/components/plan/PlaceDialog.tsx`, `PlanSection.tsx`, `src/components/sidebar/NurseryPanel.tsx`, `src/components/App.tsx`
- Test: `src/store/gardenStore.plant-out.test.ts`, `tests/e2e/plan-in-garden.spec.ts`

**Interfaces:**
- Consumes: `freePositions`, `entryFor`, `commitBoth`.
- Produces:

```ts
/** How many of these seedlings fit, and which planned plants they replace. */
export function planOut(garden: Garden, seedlingIds: string[], parentId: string, plan: Plan | null):
  { seedlingId: string; replaces?: string; at?: { x: number; y: number } }[];            // src/model/bedSpace.ts
plantOut(seedlingIds: string[], parentId: string, plan: Plan | null, today: string): string[]; // store: the planting ids
showPlants(ids: string[]): void;   // the garden view if any is a planting; selects those; for seedlings, their first tray
uiStore.notice: { text: string; plantIds: string[] } | null
// PlaceRequest gains { kind: 'plant-out'; seedlingIds: string[] }
```

- [ ] **Step 1: Write the failing store tests**

```ts
it('moves seedlings into a bed, planted today, with their cultivar, label, and link');
it('empties their cells');                                     // slot { state: 'empty', seedlingId: null }, seedling gone
it('takes the places of planned plants of the same sowing first'); // same planting id and position, now plantedOn
it("leaves another sowing's planned plants alone");
it('moves only what fits, and leaves the rest in the tray');
it('undoes and redoes the whole move from either view');       // no plant in both places, or neither, at any step
it('undoes later edits in either view before the move');       // move, delete a planting, undo twice
it.each(['a bed that is gone', 'seedlings that are gone', 'a locked layer'])('changes nothing for %s'); // Review Focus 1 and 2
```

- [ ] **Step 2: Write the failing component tests**

```tsx
it('offers "Plant out…" for selected seedlings, and for the whole tray when none is selected');
it("offers it on a garden row whose crop has seedlings, oldest tray first");
it('says how many fit before anything moves');                 // "8 of 12 fit. The other 4 stay in the tray."
it('is disabled while plantings are locked, and says why');
it('says what was planted, with Show and Undo');               // "12 planted in Raised Bed 2", role="status"
it('goes away at the next change, and after 10 seconds');
it('closes the dialog when its bed or its seedlings are gone'); // Review Focus 1
```

- [ ] **Step 3: Run both.** Expected: FAIL.
- [ ] **Step 4: Implement.** `plantOut` calls `planOut` again as it commits, so a dialog that is out of date can't lose a plant. A seedling's label is its `labelOverride`, or its cultivar's name. The bed picker counts planned places of the same sowing as room.
- [ ] **Step 5: Run both.** Expected: PASS.
- [ ] **Step 6: Add the browser tests:** sow 4 tomatoes, plant them out into a bed, see 4 planted plantings and empty cells, and undo with Cmd+Z; then the same by keyboard alone, from the plan section's row to the message's "Undo". Run them as in Task 5.
- [ ] **Step 7: Commit** `move seedlings from a tray into a bed`

### Task 10: Where each crop is, on the Plan screen

**Files:**
- Modify: `src/components/plan/PlanEntryCard.tsx`, `PlanScreen.tsx`, `docs/behavior.md`, `docs/TODO.md`, `docs/HANDOFF.md`
- Test: `src/components/plan/PlanScreen.test.tsx`

**Interfaces:**
- Consumes: `placementsByEntry`, `describePlacements`, `showPlants`.

- [ ] **Step 1: Write the failing tests**

```tsx
it('says where a crop is, and "not placed" when it is nowhere');
it('shows those plants');                    // closes the screen, opens the garden, and selects them; seedlings only → the tray view
it('removes a crop without asking, and leaves its plants');
```

- [ ] **Step 2: Run them, implement, and run them again.** Expected: FAIL, then PASS.
- [ ] **Step 3: Bring the documents up to date.** Delete the "Plan entries aren't linked" item from `docs/TODO.md`, and file there the spec's non-goals 1 and 2. Read `docs/behavior.md` for lines this work made false: two undo histories, plants taking the first entry's dates, and the plant list's next action.
- [ ] **Step 4: Run everything on the fleet:** `onto test --cost`, then `onto test`; `onto do --gui` for `npm run test:e2e` and `npm run test:visual`; `onto do` for `npm run build && npm run lint`. Read each exit code.
- [ ] **Step 5: Commit** `say where each planned crop is, and hand off`, then ask Mike whether to push.
