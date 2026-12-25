# Handoff

**State, 2026-12-25:** the season planner is finished. All 12 tasks, the final review, and the fixes from
it are on `main`, and Mike approved the push that deploys them. No agents are running, and nothing is
waiting to be built.

At `eaecc6d` the build, lint, 1,475 unit tests, 16 browser tests, and 5 visual tests passed on the fleet.
Only docs have changed since.

**Next:** nothing is scheduled. What's left is under "Season planner" in `docs/TODO.md`.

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
