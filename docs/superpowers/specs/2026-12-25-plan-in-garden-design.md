# The season plan in the garden and tray views

**Status:** approved 2026-12-25
**Date:** 2026-12-25

## Intent

Mike: "take the scheduling engine we made and actually connect it to the ui", and "assume we're building
commercial software here when making design assumptions".

The engine dates every crop, but its results live in the Plan screen and a few schedule popups. This puts
the plan into the two views where the gardener works, so that a planned crop is something they place, and a
bed or tray says what is due.

```
Left, garden view                    Right, a bed selected
┌─ 2027 plan ──────────── [Open] ─┐  ┌─ Raised Bed 2 ──────────────────┐
│ Tomato, Roma    12 in Tray 1    │  │ Next                            │
│   transplant May 4     [Place…] │  │  Apr 27  harden off Tomato (4)  │
│ Basil           not placed      │  │  May 4   transplant Tomato (4)  │
│   transplant May 11    [Place…] │  │  Jun 15  sow Basil (6)          │
│ Basil           6 planned, Bed 2│  │ [Full schedule]                 │
│   sow Jun 15           [Place…] │  └─────────────────────────────────┘
│ 3 crops here aren't in the plan │
│                      [Add them] │  Right, a plant selected
├─ Structures ────────────────────┤  ┌─ Tomato, Roma ──────────────────┐
│ …                               │  │ Planned as [Transplant May 4 ▾] │
└─────────────────────────────────┘  │ Transplant [2027-05-04]         │
                                     │ Changes the whole sowing        │
Plan screen card                     └─────────────────────────────────┘
  Tomato, Roma   12 in Tray 1 · 4 planned in Raised Bed 2   [Show]
```

## Goals

- Someone who has never opened the Plan screen finds the plan from the garden, and is told what it needs.
- Two sowings of one cultivar keep their own dates, on the canvas and in every schedule.
- "Transplant May 4" can be carried out in the app: seedlings move from a tray into a bed.
- A plan and a garden can each be edited, deleted, or opened from a file without damaging the other.
- Everything works by keyboard as well as by dragging.

## Non-goals

In the order they would come next:

1. Ticking off jobs one by one. Sowing in a tray and planting in a bed are recorded; ordering and hardening
   off aren't.
2. The garden on a chosen date, so one bed can hold peas and then tomatoes. It needs harvest dates, which
   the timing data doesn't have. Links and planting dates are what it would build on. Until then, starting a
   new year means clearing a bed or marking it not planted.
3. How many plants to grow, and choosing beds automatically.
4. Undo for edits to the plan itself. They have none today.

## Anti-goals

- A schedule that needs a garden. The Plan screen keeps working alone, and `packages/planner` still knows
  nothing of beds or trays.
- A dialog on every drop.
- A plant that is in both a tray and a bed, or in neither, after an undo.
- A "Next" list that asks for work already done, or drops work that is still due.

## Approaches

1. **Each plant remembers its plan entry (picked).** Sowings stay distinct, and later features have
   something to hang on. Costs a field in the garden file and rules for when the entry is gone.
2. **Match by cultivar only,** as now. Nothing new is saved, but two sowings of one cultivar can't be told
   apart, which is the fault this is meant to fix.
3. **A garden with dates.** Beds would show what is in the ground on any day. It needs data we don't have,
   and it needs the first approach underneath it anyway.

## The link

`Planting` and `Seedling` gain `planEntryId?: string`. It is saved in the garden file and the browser, and
survives copy, paste, clone, moves, and undo. Files without it load as before, and a value that isn't a
non-empty string is dropped on load. Plantings are converted to and from the scene field by field, so both
directions have to carry it.

One function answers which entry a plant belongs to, and every view uses it:

1. the entry of the current plan with the plant's `planEntryId`, if its cultivar matches;
2. otherwise the plan's first entry for its cultivar, as today;
3. otherwise none: the plant isn't in the plan.

So links are never repaired or cleared. Selecting last year's plan, deleting an entry, or opening a garden
in a browser without its plan falls back to rule 2 or 3, and going back restores the link. A plant in no
entry still gets dates by the plan's climate, as today.

**A copied plan keeps its entry ids.** `copyPlanToYear` gives entries new ones today, which would merge two
sowings of one cultivar every new year. Entry ids need only be unique within a plan.

## Planned and planted

A plant in a bed today can mean "goes here" or "is growing here". `Planting` gains `plantedOn?: string`, an
ISO date, saved like the link. Without it the plant is **planned**, which is what every plant saved before this
becomes: its dates stay as they are now. With it the plant is **planted**, and nothing is due for it.

- Moving a seedling into a bed sets it to today.
- "Mark as planted", on selected plants or a whole bed, sets it for plants sown there or bought. It is editable
  in the plant's panel, and "Mark as not planted" clears it. Each is an undo step.
- Copies, pastes, and clones are planned, whatever they were copied from.
- The canvas draws both alike. The panel, the plan section, and the plan's cards say which is which.

## Placing planned crops

A section named for the current plan sits at the top of both left palettes, above what is there now, and
collapses. Each entry is a row with its name, where it is placed, and its next job. The tray view lists only
entries started indoors.

- **Dragging a row** works like dragging the same cultivar from the palette, modifiers included, and links
  what it places. In the tray view, clicking a row arms it, as clicking a cultivar does.
- **"Place…"** opens a dialog: which bed (or tray), and how many. It says how many fit. It fills free
  positions in reading order at the crop's spacing, as one undo step. This is the keyboard route.
- **What the garden view places is planned.** A row whose crop has seedlings also has "Plant out…", which moves
  those instead (see "From tray to bed").
- **Placing from the ordinary palette** links to the plan's entry when there is exactly one for that
  cultivar, and otherwise leaves the plant unlinked. In a tray, only entries started indoors count. It never
  asks.
- **"N crops here aren't in the plan. Add them"** counts cultivars in the garden and trays that have no entry,
  and adds one entry for each.
- An entry whose cultivar this garden doesn't have, a custom one from another file, is listed with the
  reason and can't be placed.

When something is missing, the section says what, with one button:

| State | Text | Button |
|---|---|---|
| No plan | Get sowing and planting dates for your crops. | Plan a season |
| No frost dates | Set your frost dates to see when to plant. | Set frost dates |
| No crops | Your plan has no crops yet. | Add crops |

## What is due

The right-hand panel gains a "Next" list: up to five jobs, soonest first, one line for each entry and job
with a count, and "Full schedule" for the views that exist today.

| Selected | Covers |
|---|---|
| A bed, pot, planter, or zone | the plants in it |
| Nothing, garden view | every plant in the garden and trays |
| Nothing, tray view | the current tray |
| A plant or seedling | that plant |

**What counts as done:**

- Nothing is due for a planted plant.
- A seedling has been ordered and sown, so its list starts at hardening off.
- A seedling and a planned plant of one entry are the same plant at two stages. So an entry's ordering and sowing
  are due only while it has fewer seedlings than planned plants, for the difference, and its hardening off and
  transplanting are counted once, for whichever number is larger. A bed's list never counts more plants than
  it has planned.

**When a job leaves the list:** after its window ends or its own date passes, whichever is later, so a date set
by hand past the window still shows. Hardening off stays as long as its transplant does. Past its own date, a job
gives its deadline: "by May 18", the end of its window, or "before transplanting" for hardening off. Orders keep
the "Order now" rule. The plan section's "next job" follows the same rules,
except that ordering and hardening off give way there once the job after them reaches its own date. The full schedules keep every step.

**A seedling is always dated as started indoors,** whatever its entry's method, using the entry's outdoor date if
one is set. If the crop has no indoor timing, the list says "No indoor timing for this crop" and gives no jobs.

**The right-hand panel opens in the tray view.** Today entering that view closes it. Each view keeps its own width,
and either can still be dragged shut.

## One plant

Selecting a planting, or a seedling, which has no panel today, shows:

- **Planned as:** the entry it belongs to. The menu holds the plan's entries for that cultivar, told apart by
  date, and picking one sets the link. With no entry, "Not in your plan" and an "Add to plan" button.
- **Date and method,** editable with the same controls as the plan's card. They change the entry, and the
  panel says so when other plants belong to it.
- **Planted:** the date for a planted one, or "Mark as planted". Plantings only.

With several plants of one cultivar selected, "Planned as" applies to all of them.

## From tray to bed

"Plant out…" appears on selected seedlings, in the current tray's panel for the whole tray, and in the garden
view's plan section for an entry's seedlings, oldest tray first. It opens the "Place…" dialog with the beds. The
seedlings become planted, with the same cultivar, label, and link, and their cells become empty. In the chosen bed
they first take the places of planned plants of the same entry, and then free positions. If only some fit, the
dialog says how many before anything moves, and the rest stay. Afterward a message says "12 planted in Raised
Bed 2", with "Show" and "Undo".

If the plantings layer is locked, the button is disabled and says so.

**One undo history for both views.** Today the garden and trays each have their own, and a move crosses both. With
two, undoing a move after a later edit in the other view can leave a plant in both places or neither. So they
become one, in the order things were done. Undoing or redoing a change made in the other view switches to that
view, so nothing changes out of sight. The collection stays out of undo, as now. The change is visible: undo in
the garden can now take back tray work, where it used to skip it.

## Plan screen

Each card says where its crop is, and "Show" closes the screen, opens the right view, and selects those
plants. With plants in both, it opens the garden. Removing an entry leaves its plants in place and doesn't
ask; the card has already said where they are.

## Work this touches

- `packages/planner`: a copied plan keeps its entry ids.
- Model and storage: `planEntryId` on both types, `plantedOn` on plantings, the scene converters, loading,
  copy and paste.
- `schedulePlacedPlants` matches through the new function, so the existing schedules follow links too.
- Store: one undo history, placing with a link, placing many, marking as planted, and the move.
- Screens: both palettes, the properties panel, the plan card, and the dialog.

## Order of work

Each step leaves the app deployable.

1. The link, `plantedOn`, the matching function, copied entry ids, and saving. Existing schedules follow links.
2. The palette section, and placing by drag.
3. "Next", the plant panel, "Mark as planted", and the panel in the tray view.
4. The "Place…" dialog.
5. One undo history, then tray to bed.
6. The plan card's placement line.

## Testing

Unit tests cover matching, a save and load of both fields, what "Next" counts and when jobs leave it, copying a plan
with two sowings of one cultivar, and undo and redo of a move from both views, with edits in either after it. Browser
tests cover dragging a planned crop to a bed, sowing one in a tray, planting a tray out and undoing it, and doing
the last by keyboard alone.

## Left to the builder

Component layout, styling to match the current sidebars, how the one undo history stores its steps,
and the exact wording of messages not quoted here.
