# The season plan in the garden and tray views

**Status:** draft, waiting on Mike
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
│ Basil           6 in Bed 2      │  │ [Full schedule]                 │
│   sow Jun 15           [Place…] │  └─────────────────────────────────┘
│ 3 crops here aren't in the plan │
│                      [Add them] │  Right, a plant selected
├─ Structures ────────────────────┤  ┌─ Tomato, Roma ──────────────────┐
│ …                               │  │ Planned as [Transplant May 4 ▾] │
└─────────────────────────────────┘  │ Transplant [2027-05-04]         │
                                     │ Changes all 16 planned with it  │
Plan screen card                     └─────────────────────────────────┘
  Tomato, Roma   12 in Tray 1 · 4 in Raised Bed 2   [Show]
```

## Goals

- Someone who has never opened the Plan screen finds the plan from the garden, and is told what it needs.
- Two sowings of one cultivar keep their own dates, on the canvas and in every schedule.
- "Transplant May 4" can be carried out in the app: seedlings move from a tray into a bed.
- A plan and a garden can each be edited, deleted, or opened from a file without damaging the other.
- Everything works by keyboard as well as by dragging.

## Non-goals

In the order they would come next:

1. Ticking off jobs as done.
2. The garden on a chosen date, so one bed can hold peas and then tomatoes. It needs harvest dates, which
   the timing data doesn't have. Links to plan entries are what it would build on.
3. How many plants to grow, and choosing beds automatically.
4. Undo for edits to the plan itself. They have none today.

## Anti-goals

- A schedule that needs a garden. The Plan screen keeps working alone, and `packages/planner` still knows
  nothing of beds or trays.
- A dialog on every drop.
- A plant that is in both a tray and a bed, or in neither, after an undo.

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

## Placing planned crops

A section named for the current plan sits at the top of both left palettes, above what is there now, and
collapses. Each entry is a row with its name, where it is placed, and its next job. The tray view lists only
entries started indoors.

- **Dragging a row** works like dragging the same cultivar from the palette, modifiers included, and links
  what it places. In the tray view, clicking a row arms it, as clicking a cultivar does.
- **"Place…"** opens a dialog: which bed (or tray), and how many. It says how many fit. It fills free
  positions in reading order at the crop's spacing, as one undo step. This is the keyboard route.
- **Placing from the ordinary palette** links to the plan's entry when there is exactly one for that
  cultivar, and otherwise leaves the plant unlinked. It never asks.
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

A job is listed until its window ends. Past its date but inside its window it reads "by May 18". Orders keep
the "Order now" rule. A seedling in a tray has been sown, so its list starts at hardening off; the full
schedules keep every step.

## One plant

Selecting a planting, or a seedling, which has no panel today, shows:

- **Planned as:** the entry it belongs to. The menu holds the plan's entries for that cultivar, told apart by
  date, and picking one sets the link. With no entry, "Not in your plan" and an "Add to plan" button.
- **Date and method,** editable with the same controls as the plan's card. They change the entry, and the
  panel says how many plants that covers when it is more than one.

With several plants of one cultivar selected, "Planned as" applies to all of them.

## From tray to bed

"Plant out…" appears on selected seedlings and, for a whole tray, in its panel. It opens the "Place…"
dialog with the beds. Seedlings that fit become plantings with the same cultivar, label, and link, and their
cells become empty. If only some fit, the dialog says how many before anything moves, and the rest stay.
Afterward a message says "12 planted in Raised Bed 2", with "Show" and "Undo".

If the plantings layer is locked, the button is disabled and says so.

The garden and tray views have separate undo histories. A move is one step in each. Undoing it from either
view undoes the whole move, and leaves later edits in the other view alone. If a cell has been resown
since, its seedling goes to the nearest free cell of that tray; if there is none, or the tray is gone, undo
changes nothing and says why. Redo follows the same rules.

## Plan screen

Each card says where its crop is, and "Show" closes the screen, opens the right view, and selects those
plants. With plants in both, it opens the garden. Removing an entry leaves its plants in place and doesn't
ask; the card has already said where they are.

## Work this touches

- `packages/planner`: nothing, unless a step needs to say when its window ends in a new way.
- Model and storage: `planEntryId` on both types, the scene converters, loading, copy and paste.
- `schedulePlacedPlants` matches through the new function, so the existing schedules follow links too.
- Store: placing with a link, placing many, and the move with its undo.
- Screens: both palettes, the properties panel, the plan card, and the dialog.

## Order of work

Each step leaves the app deployable.

1. The link, the matching function, and saving. Existing schedules follow links.
2. The palette section, and placing by drag.
3. "Next" and the plant panel.
4. The "Place…" dialog.
5. Tray to bed, with undo.
6. The plan card's placement line.

## Testing

Unit tests cover matching, a save and load of the link, and undo of a move from both views, with later edits
in the other. Browser tests cover dragging a planned crop to a bed, sowing one in a tray, planting a tray
out and undoing it, and doing the last by keyboard alone.

## Left to the builder

Component layout, styling to match the current sidebars, how the two undo histories are joined for a move,
and the exact wording of messages not quoted here.
