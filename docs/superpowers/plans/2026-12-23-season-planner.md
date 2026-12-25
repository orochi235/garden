# Season Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can pick crops, say where they garden, and get dated steps for each crop back to when to order seeds.

**Architecture:** A dependency-free workspace package, `@eric/planner`, holds the engine, the timing rules, the climate lookup, and the crop data. eric keeps plans in their own store, separate from the garden, and renders them on a Plan screen. The existing tray, properties, and plant list schedules then move onto the same rules.

**Tech Stack:** TypeScript 6.0, Vitest 5 projects, React 19, Zustand 5, Vite 8, `@weasel-js/storage` ^2.1.0.

**Spec:** `docs/superpowers/specs/2026-12-23-season-planner-design.md`. Read it with this plan.

## Global Constraints

- `packages/planner` has no runtime dependencies and uses no React, DOM, storage, network, clock, or random ids. Callers pass in `today`, ids, and file text. It never imports from `src/`, and eric imports only `@eric/planner` and `@eric/planner/frost-stations.txt`.
- The app keeps working after every task: each push to `main` deploys.
- Dates are ISO `YYYY-MM-DD` strings; frost dates in a `Climate` are `MM-DD`.
- `orderLeadWeeks` defaults to 3. `hardenOffDays` defaults to 7. Station lookup reaches 50 miles.
- Never store or send coordinates. Keep only the station's name.
- Oxford commas in all copy and comments. New UI labels use sentence case.
- Before each commit follow the `prepare-js-commit` skill, except its branch rule: this repo commits to the checked-out branch. Run the scoped tests, `npm run lint`, and `npm run build`. Full suites go to the fleet: `onto test`, and `onto do --gui` for `npm run test:e2e`.
- Ask Mike before any local command expected to run past 8 seconds that isn't lint, build, or a scoped test. Task 4's data build is one.
- Commit trailers follow the session's attribution reminder.

## Review Focus

1. A saved plan is damaged or from a newer version: the other plans still load, and the damaged record is left in storage, not overwritten. (Task 7)
2. An override on Feb 29 when the plan's year changes to a non-leap year becomes Feb 28. (Task 3)
3. A last frost in December or a first frost in January, as around Los Angeles, lands in the right calendar year. (Task 2)
4. Location permission refused, or a gardener outside the US: the form says so and leaves frost dates typeable, and nothing already entered is lost. (Task 8)
5. A date field cleared or half-typed never becomes an override of `''` or `Invalid Date`; clearing it returns to the ideal date. (Task 9)

## Decisions this plan adds to the spec

- A calendar bar runs from `earliest` to `latest`, except when an override puts `date` outside that window. Then the bar is the single day `date`, so the calendar never omits the chosen day.
- The garden-wide Schedule dialog goes away, since the Schedule button now opens the Plan screen. The plant list still shows every placed plant's schedule.
- A zone gets no estimate if more than 10% of its stations are frost-free or any-month.

## File structure

```
packages/planner/
  package.json, tsconfig.json, tsconfig.test.json, vitest.config.ts
  data/frost-stations.txt        built file, served to the app through Vite's ?url
  scripts/build-frost-stations.mjs
  src/index.ts                   the only code entry point
  src/dates.ts                   addOffset, month-day helpers
  src/engine.ts                  constraints to dated actions
  src/types.ts                   Plan, PlanEntry, Climate, CropTiming, and friends
  src/frostYears.ts              which year a frost date falls in
  src/rules.ts                   CropTiming to ActionDefs, flags, planEntry
  src/plan.ts                    create, copy, change year, serialize, parse
  src/climate.ts                 parse stations, nearest, zone estimate
  src/crops/index.ts             timingFor, CROP_TIMING, TIMING_GAPS
  src/crops/<category>.ts        records, one file per eric category
src/store/planStore.ts           plans, current plan, autosave
src/utils/planFile.ts            .plan download and open
src/hooks/useStationClimate.ts   geolocation to Climate
src/model/placedPlantSchedule.ts placed plants through the current plan's rules
src/components/plan/             PlanScreen, ClimateForm, CropPicker, PlanEntryCard
```

---

### Task 1: The package and its engine

**Files:**
- Create: `packages/planner/{package.json,tsconfig.json,tsconfig.test.json,vitest.config.ts}`, `packages/planner/src/{index,dates,engine}.ts`
- Test: `packages/planner/src/{dates,engine}.test.ts`
- Modify: `package.json`, `tsconfig.json`, `vite.config.ts`

**Interfaces:**
- Produces, all exported from `src/index.ts`:

```ts
type Unit = 'days' | 'weeks' | 'months';
interface Offset { amount: number; unit: Unit }
function addOffset(isoDate: string, offset: Offset): string;

type Anchor =
  | { kind: 'last-frost' } | { kind: 'first-frost' } | { kind: 'today' }
  | { kind: 'absolute'; date: string } | { kind: 'action'; actionId: string };
interface Constraint { kind: 'lower' | 'upper' | 'exact' | 'ideal'; anchor: Anchor; offset?: Offset }
interface ActionDef { id: string; label: string; constraints: Constraint[] }
interface ScheduleInputs {
  plants: { id: string; cultivarId: string; actions: ActionDef[] }[];
  lastFrostDate?: string; firstFrostDate?: string; today: string;
}
interface ResolvedAction {
  plantId: string; cultivarId: string; actionId: string; label: string;
  date: string; earliest: string; latest: string; conflicts: string[];
}
interface Schedule { actions: ResolvedAction[]; warnings: string[] }
function buildSchedule(inputs: ScheduleInputs): Schedule;
```

- [ ] **Step 1: Scaffold the workspace.** Root `package.json` gains `"workspaces": ["packages/*"]` and the dependency `"@eric/planner": "0.0.0"`. The package is `"private": true`, `"type": "module"`, version `0.0.0`, with exports `"."` to `./src/index.ts` and `"./frost-stations.txt"` to `./data/frost-stations.txt`. `tsconfig.json` has the app's strictness flags, `"lib": ["ES2023"]`, `"types": []`, `"rootDir": "."`, includes `src`, and excludes `**/*.test.ts`. `tsconfig.test.json` covers the tests with `"types": ["node"]`. Reference both from the root `tsconfig.json`.
- [ ] **Step 2: Split Vitest into two projects.** Root `vite.config.ts` gets `test.projects`: the current settings as project `app`, limited to `src/**/*.test.{ts,tsx}`, and `packages/planner`, whose own config sets `environment: 'node'`. Run `npx vitest list --filesOnly` before and after; the same app files must be listed.
- [ ] **Step 3: Copy the engine tests.** Copy `src/model/scheduler.test.ts` to `engine.test.ts` and `dates.test.ts` (the `addOffset` cases). Replace each `target-transplant` anchor with `{ kind: 'absolute', date: '2026-05-15' }`, drop `targetTransplantDate`, and pass `today`. Add:

```ts
it('dates an action by its ideal, inside its window', () => {
  const [a] = run([
    { kind: 'lower', anchor: { kind: 'last-frost' }, offset: { amount: 7, unit: 'days' } },
    { kind: 'ideal', anchor: { kind: 'last-frost' }, offset: { amount: 14, unit: 'days' } },
    { kind: 'upper', anchor: { kind: 'last-frost' }, offset: { amount: 28, unit: 'days' } },
  ], { lastFrostDate: '2027-04-20' });
  expect(a).toMatchObject({ date: '2027-05-04', earliest: '2027-04-27', latest: '2027-05-18' });
});
it('dates an action by its earliest day when it has no ideal', ...);   // date === earliest
it('resolves a reference to another action from its date, not its earliest', ...);
it('sorts by date, then plantId', ...);
```

- [ ] **Step 4: Run and see them fail.** `npx vitest run --project planner`. Expected: FAIL, modules not found.
- [ ] **Step 5: Implement** `dates.ts` and `engine.ts` from `src/model/scheduler.ts`. Leave the original in place. `ideal` sets `date` and does not count as a bound.
- [ ] **Step 6: Run again.** Expected: PASS. `npm run build` passes.
- [ ] **Step 7: Prove the boundary.** Temporarily add `import '../../../src/model/species'` and then `document.title` to `engine.ts`; `npx tsc -b` must reject each. Remove both.
- [ ] **Step 8: Commit** `add the planner package with a copy of the schedule engine`.

### Task 2: Timing rules and flags

**Files:**
- Create: `packages/planner/src/{types,frostYears,rules}.ts`
- Test: `packages/planner/src/{frostYears,rules}.test.ts`

**Interfaces:**
- Consumes: Task 1's engine and dates.
- Produces: the spec's `Plan`, `PlanEntry`, `Climate`, `Method`, `CropTiming`, `MethodTiming`, and `Range`, exactly as written there, plus:

```ts
function resolveFrostDates(climate: Climate, year: number): { lastFrost?: string; firstFrost?: string };

type EntryFlag =
  'needs-date' | 'frost-any-month' | 'outside-window' | 'after-window' | 'not-hardy' | 'no-timing';
interface PlannedStep extends ResolvedAction { basis: string; past: boolean }
interface PlannedEntry {
  entry: PlanEntry; method: Method | null; steps: PlannedStep[]; flags: EntryFlag[];
}
type TimingLookup = (cropId: string, cultivarId: string) => CropTiming | undefined;
interface PlanContext {
  climate: Climate; year: number; orderLeadWeeks: number; today: string; timingFor: TimingLookup;
}
function planEntry(entry: PlanEntry, ctx: PlanContext): PlannedEntry;
function toSchedule(planned: PlannedEntry[]): Schedule;   // every step, by date then plantId; no warnings
```

`plantId` on a step is the entry's id. Step ids and labels: `order` ("Order seeds", or "Order " + material), `sow` ("Sow indoors"), `harden-off` ("Harden off"), `transplant` ("Transplant outdoors"), `sow-outdoors` ("Sow outdoors"), `plant-out` ("Plant " + material). Steps come back in date order.

- [ ] **Step 1: Write the frost-year tests.** `resolveFrostDates`:

| Hemisphere | Year | last, first | Expected |
|---|---|---|---|
| north | 2027 | 04-20, 10-14 | 2027-04-20, 2027-10-14 |
| north | 2027 | 12-28, 01-02 | 2026-12-28, 2028-01-02 |
| north | 2027 | 02-29, 11-01 | 2027-02-28, 2027-11-01 |
| south | 2027 | 09-20, 05-10 | 2027-09-20, 2028-05-10 |
| south | 2027 | 01-10, 01-25 | 2028-01-10, 2029-01-25 |

- [ ] **Step 2: Write the rules tests** with these fixture crops, year 2027, last frost 04-20, first frost 10-14, `today` 2027-01-01:

```ts
const tomato = { cropId: 'tomato', defaultMethod: 'indoors', sources: ['x'], methods: { indoors: {
  outdoor: { anchor: 'last-frost', weeks: { min: 1, ideal: 2, max: 4 } },
  weeksIndoors: { min: 6, ideal: 7, max: 8 } } } };
const carrot = { cropId: 'carrot', defaultMethod: 'direct', sources: ['x'], methods: { direct: {
  outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -3, max: 2 } } } } };
const garlic = { cropId: 'garlic', defaultMethod: 'plant', sources: ['x'], minZone: 4, methods: { plant: {
  outdoor: { anchor: 'first-frost', weeks: { min: -2, ideal: 0, max: 4 } }, material: 'cloves' } } };
```

| Case | Expected steps: date (earliest to latest) |
|---|---|
| tomato | order 02-23; sow 03-16 (03-09 to 03-23); harden-off 04-27; transplant 05-04 (04-27 to 05-18) |
| tomato, override 2027-05-18 | order 03-09; sow 03-30 (03-23 to 04-06); harden-off 05-11; transplant 05-18 (04-27 to 05-18); no flags |
| tomato, override 2027-06-01 | transplant keeps its window; flag `after-window` |
| carrot | order 03-09; sow-outdoors 03-30 (03-23 to 05-04) |
| garlic | "Order cloves" 09-23; "Plant cloves" 10-14 (09-30 to 11-11) |

  Flag cases: frost-free climate gives `needs-date` and no steps; the same with an override gives steps, with the transplant's `earliest === latest === date` and no `outside-window`; an any-month climate adds `frost-any-month` with or without an override; garlic in zone `3b` gives `not-hardy`, in `4a` or a null zone it doesn't; no timing record gives `no-timing`, `method: null`, and no steps; `today` 2027-03-20 marks only order and sow `past`; an entry `method` the crop lacks falls back to `defaultMethod`; a 2.5-week ideal rounds to 18 days.

  Basis cases: "3 weeks before sowing", "7 weeks before transplant", "2 weeks after last frost", "3 weeks before last frost", "on first frost", "3 weeks before planting", "18 days before transplant", and "your date" for an overridden outdoor step.
- [ ] **Step 3: Run and see them fail.** `npx vitest run --project planner`. Expected: FAIL.
- [ ] **Step 4: Implement** the two files. Compile weeks to whole days with `Math.round(weeks * 7)`. An override becomes an `ideal` absolute constraint beside the frost bounds, or `exact` when there is no frost date. Set `outside-window` in `rules.ts`, not through engine conflicts.
- [ ] **Step 5: Run again.** Expected: PASS.
- [ ] **Step 6: Commit** `add planting rules that count back from the outdoor date`.

### Task 3: The plan document

**Files:** Create `packages/planner/src/plan.ts`; test `packages/planner/src/plan.test.ts`.

**Interfaces:**
- Produces:

```ts
const EMPTY_CLIMATE: Climate;   // typed, north, seasonal, nulls
function defaultPlanYear(today: string, hemisphere: Climate['hemisphere']): number;
function createPlan(opts: { id: string; name: string; year: number; climate?: Climate }): Plan;
function setPlanYear(plan: Plan, year: number): Plan;
function copyPlanToYear(plan: Plan, year: number, newId: () => string): Plan;
function serializePlan(plan: Plan): string;
function parsePlan(json: string): Plan;       // throws PlanFormatError
function validatePlan(value: unknown): Plan;  // throws PlanFormatError
class PlanFormatError extends Error {}
```

- [ ] **Step 1: Write the tests.**
  - `defaultPlanYear`: north 2027-06-30 is 2027, 2027-07-01 is 2028; south 2027-11-30 is 2027, 2027-12-01 is 2028.
  - `setPlanYear` 2027 to 2028 moves an override 2027-05-18 to 2028-05-18, and one of 2028-01-05 to 2029-01-05. 2028 to 2029 turns 2028-02-29 into 2029-02-28.
  - `copyPlanToYear` gives new plan and entry ids, keeps climate, methods, and lead time, clears every `outdoorDate`, and leaves the original unchanged.
  - A round trip through serialize and parse is deep-equal.
  - `parsePlan` throws `PlanFormatError` for invalid JSON, a missing `entries`, `version: 2`, an `outdoorDate` of `'2027-13-40'`, and a `lastFrost` of `'4/20'`. It ignores unknown extra keys.
- [ ] **Step 2: Run and see them fail**, `npx vitest run --project planner src/plan.test.ts`.
- [ ] **Step 3: Implement.** The plan name stays the caller's; `copyPlanToYear` replaces the old year in the name if present.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `add the plan document, its year changes, and its file format`.

### Task 4: Frost stations and climate lookup

**Files:**
- Create: `packages/planner/scripts/build-frost-stations.mjs`, `packages/planner/data/frost-stations.txt`, `packages/planner/src/climate.ts`
- Test: `packages/planner/src/{climate,frostStations}.test.ts`

`scripts/build-frost-zone-grid.mjs` and its output stay until Task 11.

**Interfaces:**
- Produces:

```ts
interface Station {
  name: string; lat: number; lon: number; zone: string | null;
  frostPattern: Climate['frostPattern']; lastFrost: string | null; firstFrost: string | null;
}
function parseStations(text: string): Station[];      // throws on a bad header
function nearestStation(stations: Station[], lat: number, lon: number, maxMiles?: number):
  { station: Station; miles: number } | null;         // maxMiles defaults to 50
function climateFromStation(station: Station): Climate;   // source 'location', north
interface ZoneEstimate {
  lastFrost: string; firstFrost: string;
  lastRange: [string, string]; firstRange: [string, string];   // 5th to 95th percentile
}
function estimateFromZone(stations: Station[], zone: string): ZoneEstimate | null;
```

- [ ] **Step 1: Write `climate.test.ts`** with a handful of invented stations: the nearest wins; one 51 miles away returns null; a bad header throws; `estimateFromZone('8')` pools `8a` and `8b` while `'8a'` doesn't; it returns null for 29 seasonal stations, for a middle-90% spread over 84 days in either date, and when over 10% aren't seasonal; medians are taken on days counted from Aug 1, so Dec 28 and Jan 4 average to around Jan 1.
- [ ] **Step 2: Write `frostStations.test.ts`** against the built file:

| Point | Expected |
|---|---|
| Los Angeles 34.05, -118.25; Miami 25.80, -80.30; San Juan 18.40, -66.10 | frost-free, both dates null |
| Seattle 47.60, -122.30 | last 03-13, first 11-17 |
| Boston 42.36, -71.06 | last 04-04, first 11-09 |
| Denver 39.74, -104.99 | "DENVER WATER DEPT", last 04-30, first 10-12 |
| station named JACKSON, WY | any-month |
| London 51.5, -0.1 | null |

  Also: 7,305 stations, 267 frost-free, 180 any-month; San Francisco Intl AP and Phoenix Sky Harbor are frost-free, and Jacksonville NAS (frost in 80% of years) is seasonal; no station north of 35° has a zone of 11 or more; Miami's zone is 11 and Minneapolis's is 4 or 5.
- [ ] **Step 3: Run and see both fail.** `npx vitest run --project planner src/climate.test.ts src/frostStations.test.ts`.
- [ ] **Step 4: Implement `climate.ts`.** Distance is haversine in miles.
- [ ] **Step 5: Write the build script** from the old one, keeping its download and raster code. Keep `.cache/` at the repo root so the 54 MB NOAA archive isn't fetched again. Read station files with bounded concurrency (8). Classify a `-9999` station by its measurement flag, `Y` with a 365-day `ANN-TMIN-PRBGSL-T32FP50` as frost-free and `V` as any-month, and fail the build on any other combination. A station that reports dates but has `ANN-TMIN-PRBOCC-LSTH032` under 50 is frost-free, with both dates null. Take the zone from the raster pixel at the station, searching outward up to 3 pixels when it has no data. The old grid read open ocean as 12b, so print the raw value at 30 N, 130 W, find why it passed the no-data check, and exclude it.
- [ ] **Step 6: Ask Mike, then run it.** Reading the stations alone took 25 seconds here on 2026-12-23, and the USDA rasters aren't in the cache, so they download too. The output is text: a `frost-stations 1` header line, then one tab-separated line per station, sorted by id so rebuilds diff cleanly.
- [ ] **Step 7: Run the tests.** Expected: PASS. If a named city fails, report the station found; don't edit the expectation to match.
- [ ] **Step 8: Commit** `look up frost dates from the nearest NOAA station`.

### Task 5: Crop timing table, with five crops

**Files:**
- Create: `packages/planner/src/crops/index.ts`, `packages/planner/src/crops/{vegetables,greens,fruits,squash,root-vegetables,legumes,herbs,flowers}.ts`
- Test: `packages/planner/src/crops/crops.test.ts`, `src/model/cropTimingCoverage.test.ts`

**Interfaces:**
- Produces: `CROP_TIMING: Record<string, CropTiming>`, keyed by species id or by cultivar id for an override; `TIMING_GAPS: Record<string, string>`, crop id to the reason; and `timingFor: TimingLookup`, which tries the cultivar id first.

- [ ] **Step 1: Write the table tests.** Every record: its key equals `cropId` or is a cultivar override; `defaultMethod` is in `methods`; each range has `min <= ideal <= max`; `idealIsMidpoint` only when `ideal` is exactly halfway; `indoors` has `weeksIndoors`; `plant` has `material`; at least one `https://` source; no id is in both tables.
- [ ] **Step 2: Research tomato, carrot, garlic, potato, and asparagus**, and add their records. Procedure, for these and Task 6:
  1. Look for US land-grant extension pages first, then seed-company growing guides. Open each page; never take a number from a search snippet or memory.
  2. Record outdoor timing relative to frost, weeks indoors, and, for perennials, the coldest zone.
  3. Across sources, `min` and `max` cover them all. `ideal` is a value a source recommends. Where they
     recommend different values, use the number named by the most sources, counting the ends of their
     ranges, and the one nearest the midpoint on a tie. Where sources give only ranges, use the midpoint
     and set `idealIsMidpoint: true`, unless it falls outside the ranges of two or more sources: then no
     one recommends it, so choose by the most-named rule and don't mark it.
  4. If a source gives calendar dates for one state, convert them only if the same page gives that place's frost date.
     Convert exact dates for the main spring or fall planting, not spans that cover a whole season, such
     as UMD's "through May" or a state's table of cities: how late a crop can still go in depends on
     that place's season, so it doesn't carry over to other climates.
  5. "After danger of frost" with no number supports only a `min` of 0. It never sets `ideal` or `max`,
     because half of years still freeze after the median date. Open-ended wording, such as "2+
     weeks after" or "as early as 0-2 weeks before", endorses the numbers it names but sets no limit
     beyond them: look for a source that does, and otherwise stop at the last number named. A method
     with no numbered outdoor timing is left out, and a crop left with no method is a gap.
  6. `minZone` is the zone a source gives for the crop in general, not for its hardiest cultivars.
     A perennial that gardeners in colder zones grow as an annual, such as artichoke, gets none: the
     flag would be wrong for them.
  7. Check every page that covers many crops, such as a state planting-date table, for each crop, not
     only the crop it was opened for.
  8. List every URL used, with a short comment on each number saying which source it came from.
  9. No usable source: add the crop to `TIMING_GAPS` with what was searched.
  10. Leave out dates that depend on protection, such as plastic mulch, row covers, or hot caps, and
     commercial plasticulture schedules: the plan can't assume a gardener has any of them.
  11. On a tie that the midpoint doesn't break, take the later date, which is safer from frost, or the
     fewer weeks indoors.
  12. Where no US extension page gives a number, a university extension service elsewhere counts if its
     date is relative to frost.
  13. A table that says when to "plant" a crop counts for every method, unless it lists the crop as
     transplants or says it is usually transplanted. Such a table never adds a method by itself: some
     source has to describe growing the crop that way. An entry marked as seed counts for direct sowing
     only, except that its latest date also counts toward the transplants' `max`: where there's still
     time to sow, there's time to set out plants. For a frost-tender crop, a date before last frost
     never counts for transplants unless the source says it means transplants.
  14. For a frost-hardy crop, "after last frost" names 0 as a recommendation, because the worry is cold
     making it bolt, not a freeze killing it. If the crop's own page gives that warning, its `ideal` is
     0, whatever the count, unless that page itself recommends an earlier date: then that date is. Rule 5 still holds for tender crops.
  15. Seed companies count for a number only where no extension page gives one. A table row for a
     different crop doesn't count, even if it mentions this one, and neither does a table entry that
     contradicts the same table.
  16. A number a source limits to certain cultivars, such as early ones, can set `min` or `max` but not
     `ideal`.
  17. Where one page counts both the indoor sowing and the set-out from last frost, the difference is its
     number for weeks indoors. A page that dates only the sowing gives none.
  18. For a frost-tender crop, a lone source that dates direct sowing before last frost doesn't set that
     method's window when other extension pages say to sow at or after frost. If it's the only number,
     leave the method out. A source that says "just before" without a number doesn't make a second. The
     same goes for a lone set-out date before last frost.
  19. Count votes by institution, not by page: one university's pages count once for each number.
- [ ] **Step 3: Work out dates by hand** for those five, with last frost 2027-04-20 and first frost 2027-10-14, before running any code. Add them as a test through `planEntry`, one row per step.
- [ ] **Step 4: Run.** `npx vitest run --project planner src/crops`. Expected: PASS. A mismatch means the arithmetic or the rules are wrong; find out which.
- [ ] **Step 5: Commit** `add sourced timing for five crops`.

### Task 6: Timing for the other 65 species

**Files:** Modify the category files and tests from Task 5.

**Interfaces:** Consumes Task 5's tables and procedure.

- [ ] **Step 1: Write the coverage test** in `src/model/cropTimingCoverage.test.ts`: every id from `getAllSpecies()` is in `CROP_TIMING` or `TIMING_GAPS`, and no key in either is unknown to eric. Run it and see 65 ids listed as missing.
- [ ] **Step 2: Fill in the records by category**, following Task 5's procedure, committing after each: fruits and squash; greens; vegetables; root vegetables and legumes; herbs; flowers. The table tests pass at each commit; the coverage test, uncommitted until then, passes at the last.
- [ ] **Step 3: Check a sample.** Reopen the sources for 10 records spread over the categories and compare every number. If any is wrong, recheck that whole category.
- [ ] **Step 4: Report** the gap list and every midpoint `ideal` to Mike.
- [ ] **Step 5: Commit** `cover every built-in species with sourced timing`.

### Task 7: Plan store and files

**Files:**
- Create: `src/store/planStore.ts`, `src/utils/planFile.ts`
- Test: `src/store/planStore.test.ts`, `src/utils/planFile.test.ts`
- Modify: `package.json` (add `@weasel-js/storage` ^2.1.0)

**Interfaces:**
- Consumes: Tasks 2 and 3.
- Produces:

```ts
interface PlanStore {
  plans: Plan[]; currentPlanId: string | null;
  createPlan(): Plan;                        // named "<year> plan", becomes current
  selectPlan(id: string): void;
  addPlan(plan: Plan): void;                 // an opened file; a clashing id gets a new one
  copyToYear(id: string, year: number): Plan;
  deletePlan(id: string): void;
  updatePlan(id: string, patch: Partial<Pick<Plan, 'name' | 'climate' | 'orderLeadWeeks'>>): void;
  setYear(id: string, year: number): void;
  addEntries(id: string, cultivars: { cultivarId: string; cropId: string }[]): void;
  updateEntry(id: string, entryId: string, patch: Partial<Pick<PlanEntry, 'method' | 'outdoorDate'>>): void;
  removeEntry(id: string, entryId: string): void;
}
const usePlanStore: UseBoundStore<StoreApi<PlanStore>>;
function useCurrentPlan(): Plan | null;
function flushPlans(): Promise<boolean>;
function downloadPlan(plan: Plan): void;             // "<name>.plan"
function openPlanFile(): Promise<Plan | null>;       // null when canceled
```

- [ ] **Step 1: Write the tests.** Plans survive a flush and a fresh import of the module (`vi.resetModules()`). Two plans both load. With one good record and one `{ version: 2 }` record in storage, the good plan loads and the other record is still in storage, unchanged, after an edit and a flush. Patching `outdoorDate: undefined` or `method: undefined` removes the key. Deleting the current plan selects another, or null. Adding the same cultivar twice gives two entries. A file that fails to parse rejects with `PlanFormatError`.
- [ ] **Step 2: Run and see them fail.** `npx vitest run --project app src/store/planStore.test.ts src/utils/planFile.test.ts`.
- [ ] **Step 3: Implement.** Use `openRecordsSync` over `localStorageAdapter`, one record per plan under the prefix `garden-planner-plans/`, and the current id through `writeLocal('garden-planner-current-plan', id)`. Apply the cache's `remote` changes to the store so two tabs agree. Ids come from `generateId`. Files use `downloadBlob` and `pickFile('.plan,.json')`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `keep season plans in the browser, apart from the garden`.

### Task 8: Climate form

**Files:**
- Create: `src/hooks/useStationClimate.ts`, `src/components/plan/ClimateForm.tsx`, `src/components/plan/ClimateForm.module.css`
- Test: `src/components/plan/ClimateForm.test.tsx`

**Interfaces:**
- Consumes: Task 4's lookup functions.
- Produces: `loadStations(): Promise<Station[]>` (fetches `@eric/planner/frost-stations.txt?url` once and retries after a failure); `useStationClimate(): { status: 'idle' | 'loading' | 'ready' | 'error'; message: string | null; place: { name: string; miles: number } | null; run(): Promise<Climate | null> }`; `<ClimateForm climate={Climate} onChange={(c: Climate) => void} />`.

- [ ] **Step 1: Write the tests**, stubbing `navigator.geolocation` and `loadStations`:
  - "Use my location" near a station calls `onChange` with that station's climate and shows "Boston Logan Intl AP, 2 miles away" (the station's own name, title-cased, without its state and country).
  - Permission refused shows "Couldn't get your location. Type your frost dates instead.", and `onChange` isn't called.
  - No station within 50 miles shows "No US weather station near you. Type your frost dates instead."
  - Typing a frost date over a looked-up one sets `source: 'typed'` and clears `placeLabel`.
  - With "My garden is in the US" on and only a zone chosen, it fills the estimate, sets `source: 'zone'`, and shows "Estimate for zone 7: last frost is usually between … and …". With it off, a zone never fills dates, and a hemisphere choice appears.
  - A zone with no estimate shows "Frost dates vary too much in zone 9 to estimate. Type yours."
  - Frost-free shows "It rarely freezes here, so set each crop's date yourself." Any-month shows "It can freeze in any month here, so set each crop's date yourself." Typing frost dates switches either back to `seasonal`.
- [ ] **Step 2: Run and see them fail.** `npx vitest run --project app src/components/plan/ClimateForm.test.tsx`.
- [ ] **Step 3: Implement.** Frost dates are a month select and a day input, since they have no year. The US checkbox is form state, initially on unless the hemisphere is south.
- [ ] **Step 4: Run again.** Expected: PASS. `npm run build` emits the station file as an asset.
- [ ] **Step 5: Commit** `add the climate form: location, zone, or typed frost dates`.

### Task 9: Plan screen

**Files:**
- Create: `src/components/plan/{PlanScreen,CropPicker,PlanEntryCard}.tsx`, `src/components/plan/PlanScreen.module.css`
- Test: `src/components/plan/PlanScreen.test.tsx`, `tests/e2e/plan.spec.ts`
- Modify: `src/store/uiStore.ts` (`scheduleOpen` and `setScheduleOpen` become `planOpen` and `setPlanOpen`), `src/components/{App,MenuBar,WelcomeModal}.tsx`, and the views under `src/components/schedule/` with their tests
- Delete: `src/components/schedule/ScheduleModal.tsx`, `src/components/schedule/ScheduleModal.module.css`

**Interfaces:**
- Consumes: `planEntry`, `toSchedule`, `timingFor`, `usePlanStore`, `ClimateForm`.
- Produces: `<PlanScreen />`; `barSpan(action: ResolvedAction): { from: string; to: string }` in `calendarLayout.ts`.

- [ ] **Step 1: Point the shared views at the package's types.** `ListView`, everything in `calendar/`, `scheduleViewModel.ts`, and `plantsViewModel.ts` take `ResolvedAction` and `Schedule` from `@eric/planner`. `groupByDate` groups by `date`, and list rows and `nextAction` lead with `date`. `ScheduleView` and `PlantsListView` still call the old engine until Task 10, adding `date: a.earliest`. Add `order`, `sow-outdoors`, and `plant-out` to `ACTION_COLORS`. Test `barSpan`: a date inside its window gives the window; outside, only that date. Use it for day cells, month ranges, day selection, and urgency colors. Replace the 12-month cap in `monthsCoveringActions` with 24, since a plan runs from ordering in one winter to garlic the next fall.
- [ ] **Step 2: Write the screen tests**, `today` stubbed to 2027-01-01:
  - Opening it with no plans creates one for the default year and shows the climate form.
  - With last frost 04-20, adding Roma tomato shows its steps in date order with each `basis`, and a window where `earliest !== latest`.
  - Changing the outdoor date moves every step before it and shows "Reset to ideal date"; resetting restores them. Clearing the date field also resets. An incomplete date changes nothing.
  - The method select appears only for crops with more than one method.
  - Each flag's copy: `needs-date` "Set a planting date to see this crop's schedule."; `outside-window` "Outside the usual window for your frost dates."; `after-window` "Later than the dates our sources give.", styled as a plain note and not a warning; `not-hardy` "Won't survive a zone N winter outdoors."; `frost-any-month` "It can freeze in any month here. Be ready to cover this."; `no-timing` "No timing data for this crop."
  - A past order step reads "Order now"; other past steps are dimmed with their dates kept.
  - The By date and Calendar tabs show every entry's steps.
  - "Copy to a new year" creates and selects the next year's plan with no overrides.
  - Deleting a plan asks first. Escape closes the screen.
- [ ] **Step 3: Run and see them fail.** `npx vitest run --project app src/components/plan src/components/schedule`.
- [ ] **Step 4: Implement.** Build on `Modal`, sized to `calc(100vw - 48px)` by `calc(100vh - 48px)`, body scrolling. The header holds the plan picker (select, rename, new, copy to a new year, open, download, delete), the year, "Order seeds N weeks ahead" (a whole number, 0 to 26), and a climate summary that expands to `ClimateForm`. Below it are tabs Crops, By date, and Calendar. Use `ListView` in its by-date mode and `CalendarView`. `CropPicker` searches `getAllCultivars()` and the garden's collection by name, without duplicates, and adds on click or Enter while staying open. Each entry is a card laid out like the spec's sketch.
- [ ] **Step 5: Wire it up.** The 📅 button opens it, labeled "Season plan". `WelcomeModal` gains a "Plan a season" button that closes it and opens the screen.
- [ ] **Step 6: Run again.** Expected: PASS.
- [ ] **Step 7: Write and run `tests/e2e/plan.spec.ts`** through `onto do --gui`: open the screen, type frost dates, add a tomato, change its date, reload, reopen, and see the same dates. Also run the existing e2e suite.
- [ ] **Step 8: Look at it.** Screenshot the screen at 1280 × 800 with six crops, light and dark, on each tab. Fix anything clipped or overlapping.
- [ ] **Step 9: Commit** `add the season plan screen`.

### Task 10: Placed plants use the same rules

**Files:**
- Create: `src/model/placedPlantSchedule.ts`; test `src/model/placedPlantSchedule.test.ts`
- Modify: `src/components/schedule/{ScheduleView.tsx,ScheduleView.test.tsx,scheduleViewModel.ts}`, `src/components/plants/PlantsListView.tsx`, `src/model/cultivars.ts`
- Delete: `src/model/{scheduler,scheduler.test,defaultActions,defaultActions.test}.ts`

**Interfaces:**
- Consumes: `planEntry`, `toSchedule`, `timingFor`, `useCurrentPlan`.
- Produces: `schedulePlacedPlants(plants: { id: string; cultivarId: string }[], plan: Plan, today: string): { schedule: Schedule; needsDate: string[]; noTiming: string[] }`, the last two listing plant ids.

- [ ] **Step 1: Write the tests.** A placed tomato gets the plan's dates under the plant's own id. A plan entry for the same cultivar passes on its override and method; with two entries, the first wins. A plant with no timing goes in `noTiming`. `ScheduleView` with no plan, or one with a seasonal climate and no last frost, shows "Set your frost dates in the season plan" as a button that opens the Plan screen. There is no "Target transplant" field.
- [ ] **Step 2: Run and see them fail.** `npx vitest run --project app src/model/placedPlantSchedule.test.ts src/components/schedule src/components/plants`.
- [ ] **Step 3: Implement**, then delete the old engine, `defaultTargetDate`, the date props of `ScheduleView`, and the scheduler re-exports in `cultivars.ts`. The views name skipped plants in one line, as "No dates for: …".
- [ ] **Step 4: Run again.** Expected: PASS. `grep -rn "model/scheduler\|defaultActions\|defaultTargetDate" src` finds nothing.
- [ ] **Step 5: Commit** `schedule placed plants from the season plan`.

### Task 11: Almanac, old fields, and the old grid

**Files:**
- Modify: `src/components/sidebar/AlmanacPanel.tsx`, `src/store/uiStore.ts`, `src/model/{almanacFilter,floraSeedStarting}.ts` and their tests, `src/store/uiStore.test.ts`, `src/utils/file.test.ts`
- Delete: `src/utils/frostZone.ts`, `src/utils/frostZone.test.ts`, `src/hooks/useFrostZoneByLocation.ts`, `scripts/build-frost-zone-grid.mjs`, `public/data/frost-zone-grid.bin`

- [ ] **Step 1: Change the tests first.** Almanac filters are `{ cellSizes, seasons, usdaZone }`. The panel has no "Last frost" or "Use my location". `SeedStartingFields` has no `daysToGerminate`, `weeksToTransplant`, or `weeksBeforeLastFrost`. Keep those three in the custom cultivar in `file.test.ts` and assert the garden still opens.
- [ ] **Step 2: Run and see them fail.** `npx vitest run --project app src/model src/store src/utils src/components/sidebar`.
- [ ] **Step 3: Remove the code and files.** Leave the cell size, season, and zone filters as they are.
- [ ] **Step 4: Run again.** Expected: PASS. `grep -rniE "frostZone|frost-zone|weeksBeforeLastFrost|lastFrostDate" src scripts` finds nothing.
- [ ] **Step 5: Commit** `drop the old frost grid and the almanac's frost controls`.

### Task 12: Docs and the full check

**Files:** Modify `docs/TODO.md`, `docs/HANDOFF.md`, `docs/behavior.md`, `README.md`; `~/src/PROJECTS.md` through its chezmoi source.

- [ ] **Step 1: Update the TODO.** Remove the "default target date is two months out" item. Add: linking plan entries to beds and trays; no built-in species has the `seasons` or `usdaZones` the Almanac filters read; any crops in `TIMING_GAPS`. Leave the optimizer sections, which are Mike's call.
- [ ] **Step 2: Describe the Plan screen and `packages/planner`** in the README and `docs/behavior.md`, with the station rebuild command. Update eric's line in `PROJECTS.md`, then replace the handoff.
- [ ] **Step 3: Run everything on the fleet.** `onto test --cost`, then `onto test`, then `npm run test:e2e` and `npm run test:visual` through `onto do --gui`. Read each exit code.
- [ ] **Step 4: Commit** `document the season planner`.
