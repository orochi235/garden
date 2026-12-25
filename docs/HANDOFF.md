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
- 2026-12-24, on Brussels sprouts, late dates, and the second merge: "the answer to your prior 3 questions
  is yes"

**State:** Tasks 1 to 9 of 12 are built, reviewed, and committed on `main`, along with `origin/main`'s cut
fix. The Plan screen is in the app: the 📅 button, or "Plan a season" in the welcome dialog. Task 10,
which moved placed plants onto the plan's rules and deleted the old engine, is committed at `088e924` but
not reviewed. Nothing has been pushed. No agents are running.

- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`
- Ledger: `.superpowers/sdd/2026-12-23-season-planner/progress.md` (git-ignored, on this machine). It
  holds every ruling with its reason, the deferred minor findings for the final review, and notes to
  carry into later tasks (search it for "Carry"). Read it before dispatching anything.

**Next:** with `superpowers:subagent-driven-development` (Mike picked it so a second agent checks each
task), finish Task 10: look at its `task-10-*.png` screenshots, rule on the concerns at the end of the
ledger, and dispatch its review, whose diff file is already written. Then Tasks 11 and 12, and the final review of the whole
branch, which works through every "minor (deferred)" line in the ledger. Agents have all run on Sonnet;
they read `implementer-contract.md`, `reviewer-contract.md`, and `re-reviewer-contract.md` in the ledger
directory.

- The number that moves is plan tasks complete, out of 12:
  `grep -oE '^Task [0-9]+: complete' .superpowers/sdd/2026-12-23-season-planner/progress.md | sort -u | wc -l`
- Changing a crop number later: the 19 rules are in the plan's Task 5, and the quotes behind each number
  are in the ledger directory's `task-*-evidence.md` files.

**Waiting on Mike:** nothing blocks the build. He hasn't approved pushing.

**Mike decided on 2026-12-24:** Brussels sprouts count back from first frost; dates later than the window
get a plain note, except for crops counted from first frost; and `origin/main` was merged.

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
- The ideal dates that are only midpoints between sources, listed by `grep -rn "idealIsMidpoint: true"
  packages/planner/src/crops`.

**Working here:**

- Finished work is committed on `main` without asking. Pushing deploys the site and has not been
  approved.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Agents run those
  through `onto do`, and run one planner test file at a time here.
- Full suites go to the fleet. Run `npm run test:e2e` through `onto do --gui` after any weasel bump:
  typecheck and unit tests passed while drawing beds and wheel zoom were broken.
