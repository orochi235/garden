# Handoff

**Request,** Mike, 2026-12-26: he asked "what should we do next?", was offered the three steps below with the
recommendation to do step 1, then go straight on to step 2, and said "go".

1. Fix the faults a customer would hit in normal use, and alongside them settle the six open UI questions (`docs/TODO.md`,
   "Needs a decision") the way a paying customer would expect, telling him what was chosen.
2. Let gardeners mark seeds ordered and trays hardening off ("Ordering seeds and hardening off can't be ticked off" in
   `docs/TODO.md`).
3. Show the garden on a chosen date. He hasn't said go on this one: it needs harvest dates, and a design he approves.

**State:** step 1 is done, faults and UI questions both, and committed on `main`, not pushed
(`git log --oneline @{u}..HEAD`). Pushing deploys the site, so ask first. The browser tests passed on the UI work, and so
did the unit suite except two plant list tests, since fixed and passing. The visual tests have not been run since the UI
work: run `npm run test:visual` through `onto do --gui` before a push.

**Next:** step 2, not started. The design below was settled by reading the code. Mike hasn't seen it, so tell him.

- **Ordered** goes on the plan entry, as an optional date `orderedOn` in `packages/planner/src/types.ts`. `validateEntry` in
  `plan.ts` keeps only the fields it knows, so add it there. `copyPlanToYear` drops it, as it drops `outdoorDate`.
  `updateEntry` in `src/store/planStore.ts` takes it.
- **Hardening off** goes on each seedling, as an optional date `hardeningSince` in `src/model/nursery.ts`, because one crop
  can be in two trays. That also puts it in undo. It needs a store action like `markPlanted` in `src/store/gardenStore.ts`, a
  check in `dropBadPlanFields` in `src/utils/file.ts`, and a field on `PlantRef` in `src/model/planLinks.ts`.
- **What is due** (`src/model/dueJobs.ts`): an ordered entry has no order job. Hardening off counts the larger of the scope's
  seedlings not yet hardening, and `min(planned, max(0, total.planned - total.hardening))`. `nextActions` in
  `src/components/plants/plantsViewModel.ts` groups plants that are alike by a key, which must include hardening.
- **Where it is ticked:** a checkbox beside the job in "Next" (`src/components/sidebar/NextJobs.tsx`), for the seedlings that
  panel is about. An order for plants in no plan entry has nowhere to be recorded, so it gets no checkbox, and neither does
  hardening off where nothing is sown. The bar in `ActionNotice.tsx` then says what was marked, with "Undo". Its undo is the
  garden's, so an order needs its own.
- **Where it is seen and unticked:** the order step on the plan's card ("Ordered Feb 3"), a "Hardening off since" control
  for seedlings beside `Planted` in `PlantPlan.tsx`, and the plant list's Stage column.
- Then retire the entry in `docs/TODO.md`, describe it in `docs/behavior.md`, and add a browser test.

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
