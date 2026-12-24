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

**State:** Tasks 1 to 6 of 12 are built, reviewed, and committed on `main`. Every built-in species now has
sourced timing except lemongrass, a stated gap because no source numbers when to set it out. The app itself
hasn't changed yet, and nothing has been pushed. No agents are running.

- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`
- Ledger: `.superpowers/sdd/2026-12-23-season-planner/progress.md` (git-ignored, on this machine). It
  holds every ruling with its reason, the deferred minor findings for the final review, and notes to
  carry into later tasks (search it for "Carry"). Read it before dispatching anything.

**Next:** Task 7, saving plans, with `superpowers:subagent-driven-development`. Mike picked that so a second
agent checks each task. Then Tasks 8 to 12 in order: the climate form, the Plan screen, placed plants,
removing the old code, and docs. Implementers and reviewers have all run on Sonnet.

- The number that moves is plan tasks complete, out of 12:
  `grep -oE '^Task [0-9]+: complete' .superpowers/sdd/2026-12-23-season-planner/progress.md | sort -u | wc -l`
- Changing a crop number later: the 19 rules are in the plan's Task 5, and the quotes behind each number
  are in the ledger directory's `task-*-evidence.md` files.

**Waiting on Mike:**

- Brussels sprouts: keep the spring dates, or count back from first frost for a fall harvest? Asked on
  2026-12-24, with fall recommended: USU, Minnesota, Cornell, and Illinois all advise it, and Illinois
  says to transplant at least 90 to 100 days before first frost. Spring stands until he answers.
- Dates a gardener sets later than the window: the sources say when to start but rarely when it's too
  late, so the "outside the usual window" flag would call normal plantings wrong, such as potted thyme a
  week after last frost, or tomatoes three weeks after. Recommended: keep the warning for dates that are
  too early, and show a plain note for later ones ("Later than the dates our sources give"). Garlic
  and rutabaga count from first frost, where late does matter, so they keep the warning both ways. Asked
  on 2026-12-24. It changes `rules.ts` and Task 9's copy, so settle it before Task 9.
- Whether to merge `origin/main`, which has a commit this branch lacks (`git log --oneline
  main..origin/main`). He approved an earlier merge, not this one.

**Mike was told on 2026-12-24** and hasn't objected or confirmed:

- Daikon shares radish's spring window, though most sources sow it for fall: no page gives a home-garden
  date relative to frost.
- Stations that freeze in under half of years, such as San Francisco and Phoenix, count as frost-free,
  so gardeners there set each crop's date themselves.
- Whole-season planting calendars aren't used, so some windows end early.
- Oklahoma State's herb sheet is used from the university's `pods.okstate.edu` address, after another of
  its sites refused an automated request. Chives, cilantro, parsley, basil, and arugula rest partly on it.
- The ideal dates that are only midpoints between sources, listed by `grep -rn "idealIsMidpoint: true"
  packages/planner/src/crops`.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site and has not been
  approved.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Agents run those
  through `onto do`, and run one planner test file at a time here.
- Full suites go to the fleet. Run `npm run test:e2e` through `onto do --gui` after any weasel bump:
  typecheck and unit tests passed while drawing beds and wheel zoom were broken.
