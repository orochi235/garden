# Season planner design

**Status:** approved 2026-12-23
**Date:** 2026-12-23

## Intent

Mike: "a flexible system that ANYONE can use to plan. so it needs to take zone into account, along
with ideal transplant date (and possible overrides), and work backwards from there, ideally as far
back as when to order seeds. later we might want to have it optimize around available space or
something, but for now just a good scheduler is enough."

A person picks crops, says where they garden, and gets dated steps for each crop, from ordering
seeds to planting outdoors. They need no garden layout.

```
2027 plan · Last frost Apr 20 · First frost Oct 14 · Zone 6b     [change]

Tomato, Roma                              [+ add crops]
  order seeds by   Feb 23     3 weeks before sowing
  sow indoors      Mar 16     7 weeks before transplant   (Mar 9 to Mar 23)
  harden off       Apr 27     1 week before transplant
  transplant       May 4      2 weeks after last frost    (Apr 27 to May 18)   [change]
```

## Goals

- Dates for the 70 built-in species, each traceable to a published source. A species nobody
  publishes timing for is listed as a gap, not guessed.
- One changed outdoor date moves every step before it.
- Works anywhere: by location in the US, by typed frost dates everywhere else, in both hemispheres.
- The scheduler is a node module that could leave this repository without edits.

## Non-goals

Fitting crops to space, harvest dates, repeat sowings, fall vegetable crops as a separate season,
recording what was done, weather, calendar export, and linking plans to beds and trays. Someone
who wants a fall crop or a second sowing can add another entry and set its date.
The exception is a crop whose sources recommend only a fall harvest, such as Brussels sprouts: it is
counted from first frost.

## Anti-goals

- A date that looks exact but rests on a guess. An estimate says so; a missing answer asks.
- A schedule that needs a garden, or an engine that knows about beds, trays, or the canvas.

## Approaches

1. **Plan as its own document (picked).** Works without a garden, one plan per year side by side,
   and testable without the canvas. Costs a second thing to save and a link to build later.
2. **A crop list inside the garden file.** Saving and undo come nearly free, but everyone needs a
   garden, each garden gets one season, and the list goes through the canvas sync.
3. **A separate package in its own repository.** Reusable, but adds releases before the interface
   is known. Mike's ruling: make it "a severable node module, even if we don't put it in a
   separate repo".

## The module

`packages/planner`, an npm workspace named `@eric/planner`, private, ESM, consumed from source.

- No runtime dependencies, and no React, DOM, storage, or network. Its tsconfig has no DOM library
  and cannot reach `src/`. Its tests run in a node environment. That is the severability check.
- eric imports only its public entry points: the engine, the crop timing data, and climate lookup.
- The station file loads from bytes the caller passes in; the app does the fetching.
- It knows crops by id. eric's `speciesId` values are those ids. Names, colors, and icons stay in
  eric.

The engine in `src/model/scheduler.ts` is copied into it with its tests. `defaultActions.ts` is
rewritten there as the rules below, since it depends on eric's `Cultivar`. The originals keep
serving the existing schedules until step 5, then are deleted, along with the scheduler types
`cultivars.ts` re-exports. The deployed app therefore works after every step.

## Data

```ts
interface Plan {
  id: string;
  version: 1;
  name: string;
  year: number;              // the year of the spring being planned
  climate: Climate;
  orderLeadWeeks: number;    // default 3: seeds in hand this long before they are needed
  entries: PlanEntry[];
}

interface PlanEntry {
  id: string;                // what a bed or tray will point at later
  cultivarId: string;
  cropId: string;            // eric's speciesId
  method?: Method;           // only when it differs from the crop's default
  outdoorDate?: string;      // ISO override
}

interface Climate {
  source: 'location' | 'zone' | 'typed';
  hemisphere: 'north' | 'south';
  zone: string | null;       // '6b'
  lastFrost: string | null;  // 'MM-DD'
  firstFrost: string | null; // 'MM-DD'
  frostPattern: 'seasonal' | 'frost-free' | 'any-month';  // the last two have no frost dates
  placeLabel?: string;       // station name; never coordinates
}

type Method = 'indoors' | 'direct' | 'plant';

interface CropTiming {
  cropId: string;
  defaultMethod: Method;
  methods: Partial<Record<Method, MethodTiming>>;
  minZone?: number;          // perennials: coldest zone it survives winter in
  sources: string[];         // URLs
}

interface MethodTiming {
  outdoor: { anchor: 'last-frost' | 'first-frost'; weeks: Range };  // negative = before
  weeksIndoors?: Range;      // 'indoors' only: sowing to transplant, hardening included
  hardenOffDays?: number;    // 'indoors' only, default 7
  material?: string;         // 'plant' only: 'crowns', 'cloves', 'seed potatoes', 'slips'
}

interface Range {
  min: number;
  ideal: number;
  max: number;
  idealIsMidpoint?: true;    // no source names an ideal, so it is halfway between min and max
}
```

Cultivars take their species' timing. A cultivar may override it in the same table.

## Rules

The outdoor date is the anchor step: the entry's override, or the frost date plus `outdoor.weeks.ideal`.

| Method | Steps, counted back from the outdoor date |
|---|---|
| `indoors` | transplant; harden off (`hardenOffDays` before); sow indoors (`weeksIndoors` before); order seeds (`orderLeadWeeks` before sowing) |
| `direct` | sow outdoors; order seeds (`orderLeadWeeks` before) |
| `plant` | plant out; order the material (`orderLeadWeeks` before) |

Each step has a `date`, `earliest`, and `latest`:

- The outdoor step's window comes from the frost date and `outdoor.weeks`. An override moves the
  date and not the window, so the person can see how far from the usual time they are. With no
  frost date there is no window.
- Sowing indoors has the window `weeksIndoors` gives, counted from the outdoor date in use.
- Hardening off and ordering are single days.

Lists sort and group by `date`; calendar bars run from `earliest` to `latest`. These rules
compile to the existing engine's `ActionDef` constraints. The engine gains an `ideal` constraint,
and a reference to another action resolves to that action's `date`. The `target-transplant` anchor
is removed: it gave every crop one shared date.

**Which year a frost date falls in.** For plan year Y:

| Hemisphere | Last frost falls in | First frost falls in |
|---|---|---|
| North | Aug 1 of Y−1 to Jul 31 of Y | Aug 1 of Y to Jul 31 of Y+1 |
| South | Feb 1 of Y to Jan 31 of Y+1 | Feb 1 of Y+1 to Jan 31 of Y+2 |

**Flags**, as data on the entry or step, never thrown errors:

- `needs-date`: the crop's anchor frost date is missing, as it is in a frost-free or any-month
  climate, and there is no override. No steps are produced until the person sets a date.
- `frost-any-month`: the climate can freeze in any month, so no outdoor date is safe unprotected.
- `outside-window`: the override is earlier than `outdoor.weeks` allows, or later for a crop counted
  from first frost, where late planting costs the harvest.
- `after-window`: the override is later than `outdoor.weeks` for a crop counted from last frost. A
  note, not a warning: sources say when to start but rarely when it's too late. (Added 2026-12-24.)
- `not-hardy`: the plan's zone is colder than the crop's `minZone`.
- `past`: the step's date is before today. The engine takes `today` as an input.
- `no-timing`: the crop has no timing record: a custom cultivar, or a listed gap.

## Climate

Zone measures winter cold and does not give a frost date. In eric's own grid, the middle 90% of
zone 8 cells have last frosts from Mar 8 to May 7. So, in order of preference:

1. **Location (US).** The nearest NOAA station within 50 miles. Shows the station's name and
   distance. All values stay editable.
2. **Typed frost dates.** Works anywhere. Editing a looked-up date makes the source `typed`.
3. **Zone alone, US gardens only.** The form asks whether the garden is in the US; elsewhere the
   same zone has different frosts, so it asks for frost dates and uses zone only for `not-hardy`.
   The median date for that zone, shown as an estimate with its range. No estimate
   where the middle 90% of stations span more than 12 weeks or there are fewer than 30 stations;
   the person is asked for a frost date instead.

**The bundled grid is replaced.** Checked 2026-12-23, `public/data/frost-zone-grid.bin`:

- labels 10,094 cells with no frost data as zone 12b, mostly open ocean;
- gives Los Angeles a last frost of May 24, because each 0.5° cell averages its stations, mountains
  included. The nearest station, USC downtown, has no median frost date at all;
- has no first-frost date.

Its replacement is a station file: position, name, zone, median last frost, and median first frost
(`ANN-TMIN-PRBLST-T32FP50` and `ANN-TMIN-PRBFST-T32FP50`) for the 7,305 stations that report those
columns. 356 of them hold `-9999` for both, and none for lack of data (all 356 checked 2026-12-23):

- 176 have flag `Y` and a 365-day median growing season: `frost-free`.
- 180 have flag `V` and a season under 150 days: `any-month`. Examples are Jackson, WY and
  Stanley, ID. They are kept, so a gardener there doesn't get a warmer town's dates.

Another 91 report dates but have frost in fewer than half of years (`ANN-TMIN-PRBOCC-LSTH032` under
50), so their median year has none: San Francisco's airport freezes in 12% of years and Phoenix's in
18%, yet both report a last frost around New Year. They are `frost-free` too, 267 in all. (Added
2026-12-24, after the station review.)

Zone comes from the
USDA raster pixel at the station, with ocean pixels excluded. The zone medians are computed from
the same file. `scripts/build-frost-zone-grid.mjs` moves into the module and changes to write it.

Checks: Los Angeles, Miami, and San Juan are frost-free; Seattle Mar 13 and Nov 17; Boston Apr 4 and
Nov 9; Denver Water Dept station Apr 30 and Oct 12; Jackson, WY any-month.

## Timing data

All 70 species, from US land-grant extension publications first, then seed-company growing guides
where extension has nothing. Every record lists its sources, and every number must appear in one.
Where sources disagree, take the range that covers them. `ideal` is a value a source recommends;
where sources give only a range it is the midpoint, marked as such, and the one number allowed not
to appear in a source.
A species with no usable source goes on a gap list in the module and is reported to Mike.

Tests check every built-in species has a record or is on the gap list, ranges are ordered, and each has a source. A
handful of crops across the methods (tomato, carrot, garlic, potato, asparagus) are checked against
dates worked out by hand.

## In eric

- **Plan screen.** The Schedule button opens it, filling the window. Header: plan picker, year,
  climate, order lead time. Body: the crop list above, plus the existing list and calendar views,
  fed from the plan. Adding crops searches the built-in cultivars and the garden's collection.
  Per entry: change or reset the date, change the method where the crop has more than one, remove.
- **No garden needed.** The welcome dialog gains "Plan a season", which opens the Plan screen.
- **Saving.** Plans autosave in the browser through `@weasel-js/storage`, many at once, and can be
  downloaded and opened as `.plan` JSON. "Copy to a new year" copies climate, crops, and methods,
  and clears date overrides. Changing a plan's year in place keeps overrides, on the same month and
  day, shifted by the same number of years.
- **Default year:** in the north, this year before Jul 1, otherwise next year. In the south, this
  year before Dec 1, otherwise next year.
- **Existing schedules.** The tray popup, the properties panel, and the plant list keep showing
  placed plants, now through the same rules with the current plan's climate. If the plan has an
  entry for that cultivar, its overrides apply (the first entry, if several). Their shared "Target
  transplant" field goes away. With no climate set they link to the Plan screen.
- **Almanac.** "Use my location" and "Last frost" move to the Plan screen. The last-frost filter is
  dropped: it never filtered anything, since no species has the data it reads. Cell size, season,
  and zone filters stay, though season and zone also lack data and filter no built-in crop today;
  that goes in the TODO.
- **Old fields.** `weeksBeforeLastFrost`, `weeksToTransplant`, and `daysToGerminate` leave
  `SeedStartingFields`. They are empty for every built-in species, and saved gardens that carry
  them still open.

## Order of work

1. The module: engine, rules, flags, and years, tested with a few hand-written crops.
2. The station file and climate lookup.
3. Timing data for all 70 species.
4. The Plan screen and saving.
5. Existing schedules and the Almanac moved over, old code and the grid removed.

## Left to the builder

File layout inside the module, the station file's format, the screen's exact styling (match the
collection editor and existing modals), and how sources are gathered.
