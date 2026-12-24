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

**State:** Tasks 1 to 5 of 12 are built, reviewed, and committed on `main`. Task 6, sourced timing for
every species, is under way: fruits, squash, greens, vegetables, root vegetables, and legumes are done and
reviewed. Herbs (15) and flowers (4) are left. The app itself hasn't changed yet, and nothing has been
pushed. No agents are running.

- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`
- Ledger: `.superpowers/sdd/2026-12-23-season-planner/progress.md` (git-ignored, on this machine). It
  holds every ruling with its reason, the deferred minor findings for the final review, and notes to
  carry into later tasks. Read it before dispatching anything.

**Next:** batch 6f, herbs, with `superpowers:subagent-driven-development`. Mike picked that so a second
agent checks each task, above all the crop numbers against their sources.

- The number it moves is species covered, out of 70. Read what's missing with
  `npx vitest run --project app src/model/cropTimingCoverage.test.ts`. That file is deliberately
  uncommitted until the last batch, because it fails until then. Don't delete or commit it early.
- Batches left, in order: 6f herbs, 6g flowers, and 6h, a sweep of multi-crop tables found late (Penn
  State York, Maine, and WSU Clark County) over every earlier crop. WSU moves radish's `min` to -8. Then
  Steps 3 to 5 of Task 6: a sample check, the report to Mike of gaps and midpoint ideals, and the commit
  of the coverage test.
- Each batch goes: one implementer, the controller's rulings on its concerns, a reviewer who reopens
  every cited page, a fix round, and a scoped re-review. All of them have run on Sonnet.
- Beside the ledger, `task-6-context.md` is the shared brief for implementers and reviewers, and
  `task-5-brief.md` Step 2 holds the rules for choosing numbers. The plan's Task 5 has the same rules:
  change both together. `task-6e-*.md` is the latest model for evidence and reports.
- For herbs: perennials need `minZone` and may use `plant`, but one that gardeners in cold zones grow as
  an annual gets no `minZone`. The herb `fennel` is separate from `fennel-bulb`, already done.

**Waiting on Mike:**

- Brussels sprouts: keep the spring dates, or count back from first frost for a fall harvest? Asked on
  2026-12-24, with fall recommended: USU, Minnesota, Cornell, and Illinois all advise it, and Illinois
  says to transplant at least 90 to 100 days before first frost. Spring stands until he answers.
- Daikon has the same problem, but no page gives a home-garden date relative to frost, so it shares
  radish's spring window.

**Decided on 2026-12-24.** Mike was told of both and hasn't objected or confirmed:

- Stations that freeze in under half of years, such as San Francisco and Phoenix, count as frost-free,
  so gardeners there set each crop's date themselves.
- Whole-season planting calendars aren't used, so some windows end early and the "outside the usual
  window" flag is strict, for carrots especially. Look at this again once the Plan screen exists.
- Rules added while filling in crops, such as for tender transplants, bolting, seed companies, and
  protected planting, are in the plan with the others. The reasons are in the ledger, R14 onward.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site and has not been
  approved.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Agents run those
  through `onto do`, and run one planner test file at a time here.
- Full suites go to the fleet. Run `npm run test:e2e` through `onto do --gui` after any weasel bump:
  typecheck and unit tests passed while drawing beds and wheel zoom were broken.
