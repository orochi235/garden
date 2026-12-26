# Handoff

**Request,** Mike, 2026-12-25, after the season planner went live: "fix the leftovers and anything else that's
been deferred". Taken to mean the season planner's deferred work, not the older sections of `docs/TODO.md`.

Then, the same day: "push and fix whatever is left", meaning what was listed for him as not fixed.

**State:** all of it is live, deployed at `a09c4e6` on 2026-12-25: the season planner, its deferred work, and the
leftovers (tabs that follow each other's garden, a reset that gives way to changes, undo that leaves the collection
alone, one rule for cultivar ids, and calendar windows drawn as one bar a week). The unit, browser, and visual tests,
the build, and lint passed on that commit before the push.

**Next:** build `docs/superpowers/plans/2026-12-25-plan-in-garden.md`, from the design Mike approved on 2026-12-25
(`docs/superpowers/specs/2026-12-25-plan-in-garden-design.md`). Nothing is built yet.

**Waiting on Mike:**

- Reviewing that plan, and choosing how it is built: a fresh agent for each task, or one session. He said to connect the scheduling engine to the UI, and to assume commercial software when
  making design assumptions. The design settles its open points on that basis.

**Decided on 2026-12-25 without asking him,** and told to him:

- Garlic stays a week after first frost. He had no preference when asked. Our sourcing rules would pick 6 weeks before,
  on two weak sources; the table is in the ledger's `deferred-c-report.md`.
- Fennel is sown indoors a week earlier than before.
- A custom cultivar in a loaded file replaces one of the gardener's with the same id. The app names it first.
- Escape on the question about keeping a collection cancels the whole load.
- Sage, thyme, and mint count as warm-season in the Almanac, by their dates.
- A tab that takes in another's garden loses its undo history.
- The calendar draws up to eight bars one above another before it says "+N more".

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
- The garden-wide schedule dialog is gone.
- "My garden is in the US" isn't saved with a plan for a northern garden elsewhere.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site, so ask first.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Run those through
  `onto do`, and full suites through `onto test`.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump: typecheck and unit tests passed
  while drawing beds and wheel zoom were broken.
