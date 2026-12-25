# Handoff

**Request,** Mike, 2026-12-25, after the season planner went live: "fix the leftovers and anything else that's
been deferred". Taken to mean the season planner's deferred work, not the older sections of `docs/TODO.md`.

**State:** the planner is live, deployed at `3035952`. The deferred work is on `main` in commits that aren't
pushed (`git log --oneline origin/main..HEAD`). It was done in two batches, each reviewed and fixed. A review
of all the fixes at `d7f33f4` left nothing open and found that data saved by the live version opens intact.

One round is left: the five items in the ledger's `last-fix-brief.md`. An agent (`af048fb955aa29736`) was sent
to do them from `d7f33f4`, and writes `last-fix-report.md` when it finishes.

**Next:**

1. See whether that agent is still running (`ListAgents`), and leave the code alone while it is. If it's
   gone with no report, check `git status` and `git log`, and finish the brief.
2. Have its diff reviewed, with `re-reviewer-contract.md` from the ledger. Look hardest at anything that deletes or
   overwrites saved data.
3. Ask Mike whether to push, which deploys. He approved the last push, not this one. It's worth doing soon:
   the live site goes blank when browser storage is full, saves the default garden over one it can't read, and
   can lose a planted custom cultivar's details on reload.
4. Watch the deploy, then update this file.

The number that moves is items left in `last-fix-brief.md`, out of 5; its report says which are done.

**Waiting on Mike:**

- Whether to push.
- Garlic's default date. It stays a week after first frost unless he says otherwise. Our sourcing rules would pick 6
  weeks before, on two weak sources; the table is in the ledger's `deferred-c-report.md`.
- Linking plan entries to beds and trays: needs a design with him. He was told it comes after this work.
- The calendar is crowded with six crops: he was offered options for how it should look.

**Decided on 2026-12-25 without asking him,** and told to him unless marked:

- Fennel is sown indoors a week earlier than before.
- A custom cultivar in a loaded file replaces one of the gardener's with the same id. The app names it first.
- Escape on the question about keeping a collection will cancel the whole load (not yet told).
- Sage, thyme, and mint count as warm-season in the Almanac, by their dates (not told).
- Undo can still revert collection edits. It's in the TODO.
- Nobody has tried the save messages with a real screen reader.

**Where things are:**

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
- The garden-wide schedule dialog is gone, and the calendar is crowded with six crops.
- "My garden is in the US" isn't saved with a plan for a northern garden elsewhere.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site, so ask first.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Run those through
  `onto do`, and full suites through `onto test`.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump: typecheck and unit tests passed
  while drawing beds and wheel zoom were broken.
