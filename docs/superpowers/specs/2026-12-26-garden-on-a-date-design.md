# The garden on a chosen date

**Status:** waiting for Mike's approval. A reviewer read it as its builder, and the seven questions that raised are settled in it.
**Date:** 2026-12-26

## Intent

Step 3 of what Mike agreed to on 2026-12-26: "Show the garden on a chosen date." It is for the same customer as the
season plan: someone who plans a bed to hold peas and then tomatoes, and wants to see what is in the ground on a day.
Today every plant counts as there all year, so tomatoes after peas show as a clash, "Place…" says the bed is full, and
a new year starts with clearing beds.

```
 Garden view, below the canvas
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ [Whole season | On a date]  ‹  [Jul 10]  ›   Jan ─ Mar ─ May ─ ●── Sep ─ Nov  [Today] │
 └──────────────────────────────────────────────────────────────────────────────┘

 A bed selected                             A plan card
 ┌─ Raised Bed 2 ───────────────────────┐   Peas   8 planned in Raised Bed 2
 │ In the same place at once            │   Sow outdoors          Mar 23
 │  Peas and Tomato, May 4 – about Jun 8│   Out of the ground     [about Jun 8]
 └──────────────────────────────────────┘
```

## Goals

- One bed can be planned with crops that follow each other, by dragging, "Place…", and "Plant out…" alike.
- Any day can be picked, and the garden shows only the plants in the ground then.
- Crops that really are in the same place at the same time are still pointed out, with the dates.
- A garden kept for years needs no clearing for crops whose end is known. Last year's plants stay in the file.
- A gardener who never picks a date sees what they see now, except where crops follow each other.

## Non-goals

In the order they would come next:

1. Harvest dates as steps, in the schedules, the calendar, and "Next". The data here covers only crops that come out
   once picked.
2. Trays on a chosen date.
3. Copying last year's beds to the new year, and warnings about growing the same family in one place again.
4. Choosing what should follow a crop, or filling a bed automatically.

## Anti-goals

- A plant that disappears with no way to tell where it went.
- An estimate that reads like a fact.
- `packages/planner` knowing about beds. It works out dates only.

## Approaches

1. **One garden, and each plant has a time in the ground (recommended, and what this describes).** Any day can be
   shown, and a crop that spans two seasons is one plant. It needs to know when crops come out.
2. **A separate layout for each season,** as tabs. No crop data, but a tomato that spans two has to be in both, and
   there is no "Jul 10".
3. **The first, with end dates typed by hand.** Much less research, but nothing ends until it is typed. The hand-set
   date is part of the first anyway, for a gardener who knows better than the estimate.

## Time in the ground

A plant is in the ground from the day it goes in up to, but not including, the day it comes out. So peas that come out
on Jun 8 and tomatoes that go in on Jun 8 don't clash, and Jun 8 shows the tomatoes.

**It goes in** on `plantedOn`, or if it is only planned, on the date of its outdoor step, by the rules that date it
now.

**It comes out** on the first of these that applies:

1. For a planted plant, its own date, `outOn`: the day the gardener marked it finished, or a day set ahead.
2. For a planned one, the date set by hand on its plan entry.
3. An estimate, by the kind of crop:

| Kind | Comes out | Examples |
|---|---|---|
| Picked, then done | its sourced days after it goes in, or at first frost if frost kills it and that is sooner | peas, carrot, garlic, corn |
| Killed by frost | the first first-frost date after it goes in | tomato, basil, zinnia |
| Stays | no estimate: it is there until one of the first two applies | asparagus, mint, kale, parsley |

So a planted plant has two dates of its own, and its plan entry's dates no longer move it, as is already so for the
planting date. When a plant is planted, it takes a copy of its entry's hand-set date. Kale set to come out on Nov 1,
2026 still does once the 2027 plan is current.

A date to come out that isn't after the day the plant went in is ignored on an entry, and the card says so. It isn't
copied when planting either. A plant finished the day it was planted was there for that one day. So every plant is in
the ground on at least one day, and can always be shown.

A perennial that the plan says won't survive the zone's winter counts as killed by frost.

**When a date isn't known,** the plant is taken to be there: with no date to go in, always, and with no date to come
out, from its first day on. Estimates need a plan. A crop that frost kills has none where the climate has no first
frost.

An estimate always says "about": "about Jun 8". A finished date and one set by hand don't.

**The season** is twelve months from Jan 1 of the plan's year, or from Jul 1 in the southern hemisphere, which is how
the planner already lays out its frost dates. With no plan it is this calendar year.

## The crop data

Each crop in `packages/planner/src/crops` gets its kind. "Picked, then done" crops, about 36 of the 70, also get two
ranges for each method they have: days from the outdoor step to first picking, and how long picking lasts. The
estimate adds the two ideals. The others need no numbers, which halves the research that the handoff expected.

- The numbers follow the 19 rules in the season planner's plan, Task 5, where they apply, and these besides. A page's
  days count from what that page counts from: "from transplanting" is only for started plants, and "from seed" only
  for direct sowing. Days from emergence don't count without a number for emergence.
- Extension pages come before seed companies. Where varieties differ, the range covers the ones a home gardener is
  offered. A variety with its own record, as napa cabbage has, gets its own numbers.
- A crop with no usable source is listed with the reason, and stays until the gardener says.
- The kind needs a source too. A hardy crop that is picked for months, such as kale, stays, because no frost date ends
  it.

## Setting when a plant comes out

- **For what is planned,** the plan's card has "Out of the ground", under the outdoor step, with the date and how it
  was counted: "about Jun 8 · 11 weeks after sowing". It is edited like the planting date, and "Reset to estimate"
  undoes that, or "Clear date" where there is no estimate. The right-hand panel shows the same field for a planned
  plant, with its date and method. A plan copied to a new year drops it, like the planting date. Where some of the
  sowing is planted, the card says "8 planted ones keep their own dates".
- **For a planted plant,** the panel has "Out of the ground" with its own date or the estimate, and "Mark as
  finished", which sets today. A later day can be set ahead. "Reset to estimate" clears it, and reads "Mark as not
  finished" once the day has come. "Mark as not planted" clears both dates. Each is one undo step, and applies to all
  the selected plants.
- After "Mark as finished", a message says "8 finished: Peas", with "Undo".
- A plant can't come out before it was planted: the fields don't accept it, and loading a file drops such a date.
- From the day it comes out by its own date, a plant is "Finished" in the panel and the plant list, which can filter
  by it. One past its estimate stays "Planted", since the gardener hasn't said so.
- Copies start without the date, as they do without a planted date. A plant that is cut and pasted keeps it.

## The date control

It is a bar under the canvas in the garden view. It starts at "Whole season" and isn't saved. With no plan it still
works, by planted and finished dates, and says "Plan a season to see when crops come and go."

- **"On a date"** starts at today if that is in the season, and otherwise at the first day something goes in. The date
  can be typed, picked on a slider that covers the season, or set by "Today", which works outside the season too.
- **‹ and ›** go to the previous and next day that something goes in or comes out, so the changes can be stepped
  through by keyboard. The slider also takes the arrow keys, a day at a time.
- **"Whole season"** shows every plant that is in the ground on any day of the season, or today. Counting today keeps
  this year's garden in view when next year's plan is made in autumn. Where one plant takes over another's space, the
  later one is drawn over it, half transparent, and solid while selected. Alt-click already steps through plants that
  lie on each other.
- Changing the date is no undo step, and changes nothing in the garden.

**Plants that aren't shown can't be clicked, selected, or acted on,** and leave the selection when the date hides
them. That includes select all, Tab, the marquee, and "Mark all as planted" on a bed. Moving or deleting a bed still
takes all of its plants, and the bed's "Next" still covers all of them, since a job is due whatever day is shown.

**Nothing changes out of sight:**

- Placing or moving a plant that isn't in the ground on the date shown gives a message: "Basil goes in May 18, so it
  isn't shown on Jul 10", or "came out" with its date, with "Show".
- "Show", wherever it is, and a click in the plant list go to "Whole season" if the plants are hidden. For plants that
  aren't in the season either, they go to the first day of the first of them.
- Undo or redo of a change to plants that aren't shown does the same.
- A selected plant whose own dates change stays shown and selected until something else is selected or the date shown
  is changed, so marking it finished, or typing a date, never takes the panel away.
- When a bed has plants that "Whole season" leaves out, its panel says "12 plants from other seasons" with "Show".

**In the plan's views,** a plant that comes out before the plan's season starts no longer counts for the plan's entry.
So a new year's card doesn't say that last year's tomatoes are "planted in Raised Bed 2", and "N crops here aren't in
the plan" leaves them out. The plant list still lists them.

## Space by time

Two plants compete for space only if their times overlap. That one rule replaces "in the same bed" everywhere:

- the free positions and counts in "Place…" and "Plant out…"
- dropping a plant in a bed with cells, which moves it to the nearest free place
- the red and yellow marks, which show only where both plants are shown, so there is always something in them. While a
  plant is dragged, hidden plants it would clash with are marked too, and drawn faintly.
- "single", "grid", and "snap points" layouts: going through the bed's plants in order, each takes the first slot that
  no plant with an overlapping time has. With no two at different times, that gives today's positions.
- a plant alone in its pot for its time fills it, as one alone in a pot does now.

"Place…" says when the crop is in the ground: "May 18 – about Oct 14". Its number to fit is for that time.

"Plant out…" counts from today, since that is when those plants go in. A seedling takes the place of a planned plant
of its sowing only if that place is clear from today. If peas are still there, it takes a free place instead, and the
planned plant is still the one used up, so it isn't left behind. With no free place it doesn't fit, and "8 of 12 fit"
says so.

**When dates change,** plants don't move, so two that shared a place at different times can come to clash. The bed's
panel then lists each pair of sowings that does, in any layout: "Peas and Tomato, May 4 – about Jun 8", soonest first,
leaving out what is already past. Clicking a line selects those plants. Where the first of the two is planted and the
other's planting date has come, the line also has "Mark peas as finished". It counts footprints, as the red marks do,
and not spacing.

**"Mark all as planted"** on a bed takes one crop for each place. Of planned plants that follow each other there, it
marks the one whose time includes today, or if none does, the next to go in. It leaves out any whose place a planted
crop still holds. Otherwise it would mark the tomatoes when the peas go in. The button says how many: "Mark 8 as
planted".

## Saving

`Planting` gains `outOn?: string`, saved wherever `plantedOn` is: the scene converters both ways,
`src/scene/gardenScene.ts`, and loading, which drops one that isn't a date or is before the planted date. `PlanEntry`
gains `outDate?: string`, validated as `outdoorDate` is. Older files load as before. A tab still running the old
version drops both fields when it saves, as with the planted date.

The old-format loader moves plants that overlap to free cells. It has no plan, and files that old have no dates, so it
stays as it is. The current format doesn't move plants on loading, and must not start to.

## Order of work

Each step leaves the app deployable.

1. The crop kinds and numbers, and the planner's function for when a crop comes out.
2. "Out of the ground" on the plan's card and in the panel, "Mark as finished", and saving both dates.
3. The date control, and everything it hides.
4. Space by time, the clash list, and "Mark all as planted".

Step 4 comes last because crops can only be put in one place once there is a way to look at them apart.

## Testing

Worked out by hand first, as for planting dates: when a sample of each kind comes out, in both hemispheres, across a
new year (garlic), and in climates with no frost. Unit tests cover the order of the three rules, a plant that keeps
its date under a new plan, a plan made in autumn for next year, plants that touch on one day, slots shared by crops
that follow each other, positions unchanged when all times overlap, and a save and load of both fields. A test for
each way of selecting shows that it leaves out hidden plants. Browser tests cover planning peas and then tomatoes in
one bed, stepping through the dates, and doing it by keyboard alone.

## Left to the builder

How plants are hidden in the scene, how the store learns each plant's time, the bar's layout in a narrow window, the
faint and half-transparent looks (checked on real renders), and messages not quoted here.
