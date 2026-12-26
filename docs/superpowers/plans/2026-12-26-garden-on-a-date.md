# The Garden on a Chosen Date: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, in the main session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The garden can be shown on any day, with only the plants in the ground then, and crops can follow each other in one place.

**Architecture:** `packages/planner` learns how each crop ends and works out when it comes out. One pure module, `src/model/groundTime.ts`, gives every planting a time in the ground from its own dates, its plan entry, or the estimate. A small store module turns that and the date chosen into the set of plantings shown, which the canvas, the selection, and the panels all read. The bed-space functions take the same times and compare only plants that overlap.

**Tech Stack:** TypeScript 6.0, React 19, Zustand 5, Vitest 5, Playwright, `@weasel-js/*` ^2.1, `@eric/planner` (workspace).

**Spec:** `docs/superpowers/specs/2026-12-26-garden-on-a-date-design.md`. Read it with this plan.

**How it is run:** Mike approved the spec having been told that the build would follow the plan straight away. The main session implements; agents only source crop numbers (Task 2); a fresh reviewer reads the whole at the end.

## Global Constraints

- Commit on `main`, after each task. The app works after every task. Pushing deploys, so ask Mike first.
- `packages/planner` knows nothing of beds, trays, or eric's types, and has no dependencies and no clock.
- Files saved before this load unchanged. `Garden.version` and `Plan.version` stay 1. An absent field stays absent, never a key holding `undefined`.
- With no two plants at different times, every position, count, and mark is what it is today.
- A plant is in the ground from its first day up to, but not including, the day it comes out, and for at least one day.
- Estimates read "about Jun 8". Dates set by hand don't. Dates follow `formatDate`: "Jun 8", with the year where it isn't the plan's.
- Copy says plant, variety, and crop, never cultivar, planting, or seedable. Sentence case. Oxford commas.
- Every control works by keyboard and has an accessible name.
- Each task updates `docs/behavior.md` in the same commit.
- Local runs: Biome on named files, and one test file at a time. Everything else goes to the fleet: `onto do` for types and builds, `onto test --spread 3` for suites, `onto do --gui` for browser tests.

## Review Focus

1. A plant finished on the day it was planted, or an entry whose date to come out is before its planting date: it still shows on one day or more. (Tasks 1 and 3)
2. The plan is deleted, or another chosen, while a date is shown: the garden still draws, and nothing hidden stays selected. (Task 5)
3. A half-typed or emptied date in the bar: nothing jumps to the year 0002 and nothing is lost. (Task 6)
4. A garden of 2,200 plantings: times are worked out once for each kind of plant, not once for each plant. (Task 3)
5. Undo of "Plant out…" while a date hides the plants: they come into sight, and the seedlings are back in their tray. (Task 6)

## Files

```
packages/planner/src/types.ts           Ends, Picking, and PlanEntry.outDate
packages/planner/src/outOfGround.ts     when a crop comes out
packages/planner/src/crops/*.ts         each crop's kind, and days to and of picking
src/model/groundTime.ts                 each planting's time, overlaps, the season, what is shown
src/model/bedClashes.ts                 sowings in one place at once, and whose turn it is
src/store/groundView.ts                 the times and shown plantings for the current garden, plan, and date
src/components/DateBar.tsx              "Whole season", "On a date", the slider, and the steps
src/components/sidebar/BedNotes.tsx     the clash list and "12 plants from other seasons"
tests/e2e/garden-on-a-date.spec.ts
```

---

### Task 1: When a crop comes out

**Files:** Create `packages/planner/src/outOfGround.ts` and its test. Modify `types.ts`, `rules.ts`, `plan.ts`, `index.ts`, `crops/crops.test.ts`, and the records for peas, carrot, garlic, tomato, and asparagus.

**Produces:**

```ts
export type Ends = 'picked' | 'frost' | 'stays';
interface CropTiming { ends?: Ends; frostTender?: true }          // frostTender only with 'picked'
interface MethodTiming { picking?: { first: Range; lasts: Range } } // days: outdoor step to first picking, then how long
interface PlanEntry { outDate?: string }                          // ISO
export interface OutOfGround { date?: string; basis?: string; byHand: boolean; ignored?: true }
interface PlannedEntry { out?: OutOfGround }                      // absent with no outdoor date
export function estimateOut(crop: CropTiming | undefined, method: Method, from: string, climate: Climate): { date: string; basis: string } | undefined;
export const HARVEST_GAPS: Record<string, string>;                // crop id to reason
```

`ends` becomes required in Task 2, when every record has one.

- [ ] **Step 1: Failing tests**, with last frost 04-20 and first frost 10-14 unless said:
  - picked: `from + first.ideal + lasts.ideal` days, basis `'11 weeks after sowing'` (`transplanting` and `planting` for the other methods; days where not whole weeks)
  - a frost-tender picked crop is cut to first frost, basis `'on first frost'`; a hardy one isn't
  - frost: from 2027-05-04 gives 2027-10-14; from 2027-10-20 gives 2028-10-14; from 2027-10-14 gives 2028-10-14
  - southern, first frost 05-10: from 2027-11-01 gives 2028-05-10
  - garlic planted 2027-10-21 comes out in 2028
  - stays: undefined; stays with `minZone` 5 in zone 4b: first frost; no first frost: undefined for a frost crop, and a tender picked crop runs its days
  - `outDate` after the outdoor date wins with `byHand: true`; one on or before it is ignored, with `ignored: true` and the estimate
  - `copyPlanToYear` drops `outDate`; `validatePlan` keeps a real date and refuses `'2027-02-30'`
- [ ] **Step 2: Run, and see them fail.** `npx vitest run --project planner packages/planner/src/outOfGround.test.ts`
- [ ] **Step 3: Implement.** The first frost after a day is the earliest of `resolveFrostDates(climate, y).firstFrost` later than it, for `y` from two years before to one after.
- [ ] **Step 4: Run the planner's tests one file at a time.** PASS.
- [ ] **Step 5: Commit** `work out when a crop comes out of the ground`

### Task 2: How every crop ends

**Files:** `packages/planner/src/crops/*.ts`, `crops/crops.test.ts`, `src/model/cropTimingCoverage.test.ts`. Evidence goes in `.superpowers/sdd/2026-12-26-garden-on-a-date/`.

- [ ] **Step 1: Failing table tests:** every record has `ends`; `picking` is there exactly for the methods of picked crops not in `HARVEST_GAPS`; `min <= ideal <= max`; `frostTender` only on picked crops.
- [ ] **Step 2: Source the numbers**, four agents side by side: greens and herbs; fruits, squash, and legumes; roots; the other vegetables and flowers. Each follows the season planner's Task 5 rules and the spec's "The crop data", opens every page, and returns a table with a quote and URL for each number. They edit nothing.
- [ ] **Step 3: Check** three records from each agent against their pages. If a number is wrong, recheck that agent's whole table. Then enter them, each with its comment and URLs.
- [ ] **Step 4: Run, check a few dates by eye** (peas out in June, sweet corn in August, garlic in July) and **commit** `source when each crop is done`

### Task 3: Every planting's time in the ground

**Files:** Create `src/model/groundTime.ts` and its test. Modify `src/model/types.ts`, `src/scene/gardenScene.ts`, `src/scene/gardenConverters.ts`, `src/utils/file.ts`, `src/canvas/adapters/insert.ts`, `src/store/gardenStore.ts`.

**Produces:**

```ts
interface Planting { outOn?: string }
export interface GroundTime { from: string | null; to: string | null; estimated: boolean } // null: always, and no end
export function groundTimes(garden: Garden, plan: Plan | null, today: string): Map<string, GroundTime>;
export function timeFor(plant: { cultivarId: string; planEntryId?: string; plantedOn?: string; outOn?: string }, plan: Plan | null, today: string, collection?: Collection): GroundTime;
export const overlaps: (a: GroundTime, b: GroundTime) => boolean;
export const isInGround: (time: GroundTime, day: string) => boolean;
export function seasonOf(plan: Plan | null, today: string): { from: string; to: string }; // `to` is the day after the last
export function outDateFor(plant, plan, plantedOn): string | undefined;  // the entry's, where it is later than plantedOn
// gardenStore
markOut(plantingIds: string[], date: string | null): void;   // skips plants not planted, and dates before plantedOn
```

- [ ] **Step 1: Failing tests:** the three rules in order; a kale planted under 2026 with its own `outOn` keeps it under a 2027 plan; no plan gives planted and finished dates only; `outOn` equal to `plantedOn` gives one day; touching times don't overlap; undated overlaps everything; seasons north, south, and with no plan; 2,200 alike plantings call `planEntry` once (spy on it). Saving and loading `outOn`, and dropping one that isn't a date, is before `plantedOn`, or has no `plantedOn`. Copy, paste, and clone start without it; cut and paste keeps it. `markPlanted` and `plantOut` copy a later entry date, `markPlanted(ids, null)` clears both, moving `plantedOn` past `outOn` clears `outOn`, and `markOut` is one undo step and does nothing while the layer is locked.
- [ ] **Step 2: See them fail. Step 3: Implement. Step 4: Pass.** `gardenStore` reads the current plan through `currentPlan()` in `src/store/planStore.ts`, new, beside `useCurrentPlan`.
- [ ] **Step 5: Commit** `give every plant a time in the ground`

### Task 4: Saying when plants come out

**Files:** `src/components/plan/EntryDateFields.tsx`, `PlanEntryCard.tsx`, `src/components/sidebar/PlantPlan.tsx`, `src/model/planLinks.ts` (`Stage` gains `'finished'`; `plantRefs(garden, today)`), `src/model/dueJobs.ts`, `jobText.ts`, the plant list's view and filters, and their tests.

- [ ] **Step 1: Failing tests:** the card and the panel show "Out of the ground" with "about Jun 8" and its basis, take a date, and offer "Reset to estimate" or "Clear date"; an ignored date says "This is before it goes in, so the estimate is used."; the card says "8 planted ones keep their own dates". A planted plant's panel has its own field, "Mark as finished", then "Mark as not finished"; the notice "8 finished: Peas" undoes it. A finished plant has no jobs, reads "Finished" in the list, and can be filtered.
- [ ] **Step 2–4: Fail, implement, pass.** A crop that stays, with no date, shows "Stays until you say".
- [ ] **Step 5: Commit** `let a gardener say when plants come out of the ground`

### Task 5: Only what is shown can be touched

**Files:** Create `src/store/groundView.ts` and its test. Modify `uiStore.ts`, `GardenCanvas.tsx`, `gardenDrawOne.ts`, `src/canvas/adapters/gardenScene.ts`, `areaSelect.ts`, `cycleSelection.ts`, `selectAll.ts`, and the selection panels.

**Produces:**

```ts
// uiStore
gardenDate: string | null;                 // null: the whole season
keptShown: string[];                       // selected plants whose dates changed, until the selection or the date does
setGardenDate(day: string | null): void;
// groundView.ts
export function groundView(): { times: Map<string, GroundTime>; season: { from: string; to: string }; shown: Planting[]; isShown(id: string): boolean };
export function useGroundView(): ReturnType<typeof groundView>;
export function changeDays(times: Iterable<GroundTime>): string[];   // sorted, each once
```

`groundView` is memoized on garden, plan, date, kept plants, and today.

- [ ] **Step 1: Failing tests:** the whole season is the season's plants and today's (a plan for 2027 in August 2026 still shows this year's tomatoes); a date shows only that day's. For each of click, alt-click, marquee, select all, and Tab, a hidden plant isn't reached. Changing the date or the plan drops hidden plants from the selection. Marking the selected plants finished keeps them shown until something else is selected. Moving and deleting a bed take its hidden plants. A plant alone in its pot on its day fills it.
- [ ] **Step 2–4: Fail, implement, pass.** Draw nothing for a hidden node in `gardenDrawOne`; pass `shown` to the layers and hit tests.
- [ ] **Step 5: Commit** `show, and let be selected, only the plants in the ground`

### Task 6: The date bar, and nothing out of sight

**Files:** Create `DateBar.tsx`, its CSS and test, and `BedNotes.tsx`. Modify `App.tsx`, `showPlants.ts`, `gardenStore.ts` (`travel`), `gardenPaletteDrag.ts`, the move commit, `planLinks.ts` (`placementsByEntry` and `unplanned` leave out plants gone before the season), and the plan section and cards.

- [ ] **Step 1: Failing tests:** the bar starts at "Whole season"; "On a date" starts at today in season, or else the first day something goes in; ‹ and › step through `changeDays`; the slider takes arrow keys; "Today" works outside the season; an emptied or half-typed date changes nothing; no plan shows the hint. Placing or moving a hidden plant gives "Basil goes in May 18, so it isn't shown on Jul 10" with "Show". `showPlants`, a list row, undo, and redo bring hidden plants into sight. A bed says "12 plants from other seasons". Last year's tomatoes don't count on the new plan's card.
- [ ] **Step 2–4: Fail, implement, pass.** The bar is in the canvas's column, in the garden view only, and wraps in a narrow window.
- [ ] **Step 5: Look at it** in a real browser, wide and narrow, then **commit** `show the garden on a chosen date`

### Task 7: Space by time

**Files:** `src/model/bedSpace.ts`, `src/model/cellOccupancy.ts`, `src/utils/planting.ts`, `src/canvas/adapters/plantingLayout.ts`, `src/canvas/layers/plantingLayersWorld.ts`, `gardenStore.ts`, `PlaceDialog.tsx`, and their tests.

**Produces:**

```ts
export function freePositions(parent, existing, cultivarId, limit, time?: { of: Map<string, GroundTime>; own: GroundTime }): Point[];
export function assignSlots(plantings: Planting[], slots: Point[], times: Map<string, GroundTime>): Planting[];
export function planOut(garden, seedlingIds, parentId, plan, today): { seedlingId: string; replaces?: string; at?: Point }[]; // both: a planned plant used up, and moved
interface OccupancyInputs { plantings: (PlantFootprint & { time?: GroundTime })[] }
```

- [ ] **Step 1: Failing tests:** peas filling a bed leave all of it free for tomatoes after them, and none for tomatoes during them; slots shared by crops that follow each other, in a pot and a grid; every existing bed-space and slot test passes untouched. Dropping a tomato on finished peas stays put. Marks appear only between plants both shown, and between a dragged plant and hidden ones, which are drawn faintly. The dialog says "In the ground May 18 – about Oct 14". Planting out where peas still stand takes a free place, uses up the planned plant, and counts so in "8 of 12 fit".
- [ ] **Step 2–4: Fail, implement, pass.**
- [ ] **Step 5: In the whole season, draw a plant that takes over another's space half transparent and on top**, solid while selected. Look at real renders. **Commit** `let crops follow each other in one place`

### Task 8: Clashes, and whose turn it is

**Files:** Create `src/model/bedClashes.ts` and its test. Modify `BedNotes.tsx`, `PropertiesPanel.tsx`.

**Produces:**

```ts
export interface Clash { names: [string, string]; plantIds: string[]; from: string | null; to: string | null; estimated: boolean; finish?: { name: string; plantIds: string[] } }
export function clashesIn(parentId: string, garden: Garden, times: Map<string, GroundTime>, plan: Plan | null, today: string): Clash[];
export function readyToPlant(parentId: string, garden: Garden, times: Map<string, GroundTime>, today: string): string[];
```

- [ ] **Step 1: Failing tests:** peas and tomatoes that overlap are one line with the days they share, soonest first, by footprint, in any layout; past overlaps and touching days aren't listed; the line selects the plants; "Mark peas as finished" is there only when the peas are planted and the tomatoes' day has come. `readyToPlant` on Mar 1 is the peas, on Jun 10 (peas planned to Jun 8) the tomatoes, and nothing where planted peas still stand. The button reads "Mark 8 as planted".
- [ ] **Step 2–4: Fail, implement, pass. Step 5: Commit** `point out crops that are in one place at once`

### Task 9: The whole of it

- [ ] **Step 1: Browser tests** in `tests/e2e/garden-on-a-date.spec.ts`: plan peas then tomatoes in one bed and step through the dates; the same by keyboard alone; plant out, undo, and find the seedlings back; mark finished and undo.
- [ ] **Step 2: Fleet:** types, lint, build, every suite, and every browser test.
- [ ] **Step 3: A fresh reviewer** reads the whole diff against the spec. Fix what holds.
- [ ] **Step 4: Update** `docs/TODO.md` (close "The garden can't be seen on a chosen date", file the gaps), `docs/HANDOFF.md`, and `~/src/PROJECTS.md` if its line is now wrong. **Commit**, and ask Mike about pushing.
