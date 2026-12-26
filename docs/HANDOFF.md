# Handoff

**Request,** Mike, 2026-12-26: he asked "what should we do next?", was offered the three steps below with the
recommendation to do step 1, then go straight on to step 2, and said "go".

1. Fix the faults a customer would hit in normal use, and alongside them settle the six open UI questions (`docs/TODO.md`,
   "Needs a decision") the way a paying customer would expect, telling him what was chosen.
2. Let gardeners mark seeds ordered and trays hardening off ("Ordering seeds and hardening off can't be ticked off" in
   `docs/TODO.md`).
3. Show the garden on a chosen date. It needs harvest dates. Offered on 2026-12-26 as "Shall I start on step 3 … I'd
   bring you a design to approve before building anything", and he answered "yes to both", the other being the push.

**State:** steps 1 and 2 are done, and pushed on 2026-12-26 at `220ae55` with his yes. That yes was for that push:
ask before the next one, since pushing deploys the site. Step 3 is at the design stage, with nothing built.

**Next:** he was shown the approaches below, with the first recommended, and asked which. Once he picks, write the design
in `docs/superpowers/specs/`, get his approval, then plan and build.

1. **One garden, and each plant has a time in the ground (recommended).** It starts on its planted date, or the date its
   sowing is planned for. It ends when the gardener marks it finished, or by the crop's harvest dates, or at first frost
   for a crop that frost kills. A perennial stays.
2. **A separate layout for each season,** as tabs. No harvest data, but a tomato that spans two has to be in both, and
   there is no "Jul 10".
3. **The first, with end dates typed by hand** and no harvest data. Much less work, but nothing ends until it is typed.

What the first needs, from reading the code:

- **Harvest data** for about 70 crops in `packages/planner/src/crops`: days from the outdoor date to first harvest, and how
  long picking lasts. Nothing in the repo has any. Source it by the 19 rules in the season planner's plan, Task 5. This is
  most of the work.
- **Space by time.** `freePositions` and `planOut` (`src/model/bedSpace.ts`), `computeOccupancy` and `canPlaceFootprint`
  (`src/model/cellOccupancy.ts`), and `addPlanting` all take every plant in a bed as there at once. They must compare only
  plants whose times overlap, or tomatoes after peas show as a clash and "Place…" says the bed is full. "single",
  "grid", and "snap points" layouts give slots by a plant's position in the list, so they need the same.
- **Finished** is a new date on `Planting`, handled wherever `plantedOn` is: `src/scene/gardenConverters.ts`,
  `src/scene/gardenScene.ts`, `src/utils/file.ts`, and copies, which start without it.
- **The view** shows the whole season, as now, until a date is picked. If it opened on today, a garden planned in
  winter would look empty. What a date hides must not be selectable or stay selected.

**Decided on 2026-12-26 for step 2,** ticking off orders and hardening off, and told to him. The rules are in
`docs/behavior.md`, "Season plan":

- An order is ticked for its whole sowing, in "Next" or on the plan's card. It is kept in the plan (`orderedOn`), so Cmd+Z
  doesn't take it back; the message's "Undo" and the card's box do. Plants in no plan entry have no box for it.
- Hardening off is kept on each seedling (`hardeningSince`), and Cmd+Z takes it back. A bed's "Next" lists it with no box,
  because the bed can't say which tray is meant.
- A ticked job leaves the list at once, and a message offers "Undo".
- A plan copied to a new year starts with nothing ordered. A plan moved to another year keeps its orders.
- The calendar and the full schedules still show every step, done or not.

**Decided on 2026-12-26 for the six UI questions.** The rules are in `docs/behavior.md`, "Wording and controls":

- Drawing a bed or zone is one use per click in the palette, and the new one is left selected. The palette item is outlined
  whenever it is armed, which used to show only in Draw mode, and picking another tool puts it away. A locked layer can't
  be drawn on.
- Sentence case for labels. "Raised Bed" and the like keep their capitals, because saved gardens hold them as names.
- "Plant" and "variety" in the app, never cultivar, seedable, or planting. The season plan still says "crop".
- One segmented control for ways to show the same things, and one look for tabs.
- The Debug and Theme sections and the "dev" menu show only in development, or with `?debug=on` in the address. Label size,
  icon size, and which labels show moved to "Labels and icons", which everyone sees. So the live site no longer offers
  "Reset to default garden" or "Reset collection" without `?debug=on`.
- Dates read "Dec 29" everywhere, with the year where it isn't the plan's.

**Decided on 2026-12-26 without asking him,** while fixing the faults:

- A label, size, or position still changes the garden as it is typed, but is one undo step until the field is left or Enter
  is pressed. An empty or too small size changes nothing; before, clearing a width made the bed 0.1 ft wide.
- Pasting something that is no longer in the garden moves it. A cut plant keeps its planted date and label, and a cut bed
  comes back with its plants, name, color, and layout, which it used to lose. A bed that is copied still comes without its
  plants.
- The tray made by the first visit to the tray view stays when older changes are undone.
- Any other change finishes a bed's turn first. Pressing R twice quickly used to leave the bed the wrong size.
- Every dialog takes the focus as it opens and gives it back as it closes.

## The plan-in-garden build before it

**Request,** Mike, 2026-12-25, about linking the season plan to beds and trays: "the point is to take the scheduling
engine we made and actually connect it to the ui". Then: "assume we're building commercial software here when making
design assumptions". It is live: the site was deployed at `4ce5597` on 2026-12-26. What was left out on purpose, and the
small faults the reviews left, are in `docs/TODO.md`.

The design is `docs/superpowers/specs/2026-12-25-plan-in-garden-design.md`. Commit on `main`; don't make a worktree
or a branch.

**How he wants this run:** settle design questions by what a paying customer would expect, make the call, and tell him.
He called it "a stupid question" when asked how he would use the feature himself.

**Told to him, and he raised no objection:**

- The garden and trays get one undo history, so undo in the garden can take back tray work.
- Plants already in saved gardens count as planned, not planted.
- The right sidebar opens in the tray view.
- The garden can't show a bed changing over the season. For a new year, the gardener clears each bed or marks it not
  planted.
- The plant list's "planted" becomes "Planned", "Planted", or "Seedling".

**Settled during the build, and told to him** as it went. He hasn't objected or confirmed:

- Where only one next job shows, ordering and hardening off give way once the job after them reaches its date.
- Two sowings of one crop have the same name in the full schedules, told apart by their dates.
- "Place…" plants in straight rows when they hold as many as asked for, and otherwise fills the bed.
- Plants whose footprints only touch no longer count as overlapping.
- Tab moves on from a control reached by keyboard. After a click it cycles through the garden, as before.
- The right-hand panel's widths aren't kept over a reload, as before.
- Select all and paste in the tray view reached the garden out of sight, and redo probably failed on Windows. Both
  were older, and he was told both would be fixed at the end. They are.

**Told to him on 2026-12-26,** when he was asked about pushing. He hasn't objected or confirmed:

- The flaky saving test pointed to a real bug, older than this build. Someone who left or reloaded on a first visit
  before the default garden arrived never got it. It is fixed: they get it on the next visit.
- On a new page, or after closing a dialog from the keyboard, Tab now moves through the buttons. It used to select
  things in the garden, so nobody could get to the buttons by keyboard alone. After a click it still selects.
- In the tray view, Cmd+A selects the seedlings in the tray you're looking at. Paste does nothing there, and Tab
  moves through the buttons.
- "Add to plan" still works while the plantings layer is locked, since it changes the plan and not the garden.
- "Show" for a crop with seedlings in several trays opens the first and selects only the seedlings in it.
- Beds or trays that share a name are numbered where the plan says where plants are, as in "Small Pot 1" and "Small
  Pot 2", and "Place…" starts on the selected bed.
- An older gap is filed and not fixed: there is no way to select a single seedling by keyboard.
- After the push, a tab that was already open runs the old version until it is reloaded. If it saves the garden, the
  links to the plan and the planted dates are lost.

**Decided on 2026-12-25 without asking him,** and told to him:

- Garlic stays a week after first frost. He had no preference when asked. Our sourcing rules would pick 6 weeks before,
  on two weak sources; the table is in `deferred-c-report.md` in the season planner's ledger.
- Fennel is sown indoors a week earlier than before.
- A custom cultivar in a loaded file replaces one of the gardener's with the same id. The app names it first.
- Escape on the question about keeping a collection cancels the whole load.
- Sage, thyme, and mint count as warm-season in the Almanac, by their dates.
- A tab that takes in another's garden loses its undo history.
- The calendar draws up to eight bars one above another before it says "+N more".

**Where things are,** for the season planner already built:

- What the app does: `docs/behavior.md`. The code: `packages/planner` and `src/components/plan`.
- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`. The 19 rules for choosing a crop's numbers
  are in its Task 5.
- Ledger: `.superpowers/sdd/2026-12-23-season-planner/` (git-ignored, on this machine). `progress.md` has
  every ruling with its reason, and the `task-*-evidence.md` files have the quotes behind each crop number.

**What Mike asked for,** 2026-12-23: "a flexible system that ANYONE can use to plan", working back from
zone and ideal transplant date, with overrides, to when to order seeds. Layout and optimizing for space
wait until later: "for now just a good scheduler is enough". The planner stays "a severable node module".

**Mike decided:**

- Brussels sprouts count back from first frost.
- Dates later than the window get a plain note, except for crops counted from first frost.
- Cards say when a date is only the middle of the sources' range, for outdoor dates and for sowing indoors.

**Mike was told on 2026-12-24** and hasn't objected or confirmed:

- Daikon shares radish's spring window, though most sources sow it for fall: no page gives a home-garden
  date relative to frost.
- Stations that freeze in under half of years, such as San Francisco and Phoenix, count as frost-free,
  so gardeners there set each crop's date themselves.
- Whole-season planting calendars aren't used, so some windows end early.
- Oklahoma State's herb sheet is used from the university's `pods.okstate.edu` address, after another of
  its sites refused an automated request. Chives, cilantro, parsley, basil, and arugula rest partly on it.
- While any dialog is open, garden shortcuts do nothing. So Delete and Cmd+Z no longer act on a plant
  selected from the plant list until the list is closed.
- The garden-wide schedule dialog is gone.
- "My garden is in the US" isn't saved with a plan for a northern garden elsewhere.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site, so ask first.
- `onto do` also needs `--about`. Piped into `tail`, it exits 0 when the job failed, so read what it printed. Don't edit or
  move files until a job has copied the tree.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Run those through
  `onto do` (it needs `--kind`, `--task`, and `--expect`), and full suites through `onto test --spread 3`. Launch them
  side by side.
- A failure of nearly all of `App.test.tsx` at once means its first test timed out on a busy machine. Run it on an idle
  node before looking for a bug.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump: typecheck and unit tests passed
  while drawing beds and wheel zoom were broken.
