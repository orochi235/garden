# Handoff

**Request,** Mike, 2026-12-25, about linking the season plan to beds and trays: "the point is to take the scheduling
engine we made and actually connect it to the ui". Then: "assume we're building commercial software here when making
design assumptions". He approved the design ("ok"), then the build plan ("yes, a fresh agent for each task").

**State:** Tasks 1 to 9 of the plan are built, reviewed, and committed on `main`. None of it is pushed;
`git log --oneline @{u}..HEAD` lists it. Left are Task 10, the final review, and its fixes. The live site is still
the season planner as deployed at `a09c4e6`.

**Read first:** the ledger, `.superpowers/sdd/2026-12-25-plan-in-garden/progress.md` (git-ignored, on this machine).
It has every ruling with its reason, each task's commits, the small findings put off to the end, and the list
of fixes already decided. `house-rules.md`, `implementer-contract.md`, and `reviewer-contract.md` beside it go to
every agent.

**Next:**

1. Task 10 of `docs/superpowers/plans/2026-12-25-plan-in-garden.md`: where each crop is, on the Plan screen. Use
   `superpowers:subagent-driven-development`, with a fresh agent and then a fresh reviewer. Its brief is
   `task-10-brief.md` in the ledger's folder. It also files in `docs/TODO.md` the flaky
   `tests/e2e/saving.spec.ts:107` (perhaps a real bug: an early reload on a first visit may save a blank garden) and
   the fields that record an undo step for each keystroke. It rewrites this file.
2. The review of the whole build, `fc85064..HEAD`, by the skill's `references/final-review.md`, on the most capable
   model. Give the reviewer the ledger's put-off findings to sort.
3. One round of fixes: what that review finds, and the ledger's "final fix wave" list.
4. Every test on the fleet, all green in one run. Then ask Mike whether to push.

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

- Cutting and pasting a planted plant makes it planned again, like any paste.
- Where only one next job shows, ordering and hardening off give way once the job after them reaches its date.
- Two sowings of one crop have the same name in the full schedules, told apart by their dates.
- "Place…" plants in straight rows when they hold as many as asked for, and otherwise fills the bed.
- Plants whose footprints only touch no longer count as overlapping.
- Tab moves on from a control reached by keyboard. After a click it cycles through the garden, as before.
- The right-hand panel's widths aren't kept over a reload, as before.
- Select all and paste in the tray view reach the garden out of sight, and redo probably fails on Windows. Both are
  older, and both get fixed at the end.

**Waiting on Mike:** nothing until the build is done, then whether to push.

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
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Run those through
  `onto do`, and full suites through `onto test`.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump: typecheck and unit tests passed
  while drawing beds and wheel zoom were broken.
