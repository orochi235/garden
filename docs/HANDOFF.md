# Handoff

**Goal**, in Mike's words:

- 2026-12-23: "this is less about me and more about a flexible system that ANYONE can use to plan. so
  it needs to take zone into account, along with ideal transplant date (and possible overrides), and
  work backwards from there, ideally as far back as when to order seeds. later we might want to have
  it optimize around available space or something, but for now just a good scheduler is enough"
- On layout: "we can mostly defer layout until the engine works and just index things by id instead
  of placement"
- On packaging: "ideally the whole thing will be a severable node module, even if we don't put it in
  a separate repo"
- On the build plan, 2026-12-23: "approved, go with subagent-driven"
- 2026-12-24, asked whether to run Task 4's data build here and to merge `origin/main`: "yes to both"

**State:** Tasks 1 to 5 of 12 are built, reviewed, and committed on `main`: the `@eric/planner` package
with its engine, timing rules, plan document, frost stations, and first five crops. The app itself
hasn't changed yet. `origin/main` is merged in, and nothing has been pushed.

- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`
- Ledger: `.superpowers/sdd/2026-12-23-season-planner/progress.md` (git-ignored, on this machine). It
  holds every ruling with its reason, the deferred minor findings for the final review, and notes to
  carry into Tasks 6, 8, 9, and 11. Read it before dispatching anything.

**Next:** Task 6, timing for the other 65 species, with `superpowers:subagent-driven-development`.
Mike picked that so a second agent checks each task, above all the crop numbers against their sources.

- The number it moves is species covered, out of 70. Task 6's coverage test in
  `src/model/cropTimingCoverage.test.ts`, still to be written, reads it.
- The rules for choosing numbers are in the plan under **Task 5**, Step 2, so a Task 6 agent needs that
  brief too. `task-5-evidence.md`, beside the ledger, is the model for recording quotes.
- 65 crops is too many for one agent. Go category by category, as the plan's commits do, one
  implementer at a time, with a reviewer reopening the cited pages for each.
- First add a test that no species is in two category files: the merged table would silently keep one.

**Decided on 2026-12-24.** Mike was told of both and hasn't objected or confirmed:

- Stations that freeze in under half of years, such as San Francisco and Phoenix, count as frost-free,
  so gardeners there set each crop's date themselves.
- Whole-season planting calendars aren't used, so some windows end early and the "outside the usual
  window" flag is strict, for carrots especially. Look at this again once the Plan screen exists.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site and has not been
  approved.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Agents run those
  through `onto do`, and run one planner test file at a time here.
- Full suites go to the fleet. Run `npm run test:e2e` through `onto do --gui` after any weasel bump:
  typecheck and unit tests passed while drawing beds and wheel zoom were broken.
