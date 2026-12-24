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

**State:** the design and the build plan are both approved. No code is written.

- Design: `docs/superpowers/specs/2026-12-23-season-planner-design.md`
- Plan: `docs/superpowers/plans/2026-12-23-season-planner.md`

**Next:** run the plan with `superpowers:subagent-driven-development`, from Task 1. Mike picked it so
a second agent checks each task, above all the crop timing numbers against their sources.

- Work is on `main`; finished work is committed there without asking. Pushing deploys the site and
  has not been approved.
- Task 4's data build runs past 8 seconds here and downloads the USDA rasters. Mike has been told it
  is coming but has not approved it: ask when you reach it.
- Full suites go to the fleet. Run `npm run test:e2e` through `onto do --gui` after any weasel bump:
  typecheck and unit tests passed while drawing beds and wheel zoom were broken.
- The TODO's two optimizer sections describe code deleted in de81d53. Keep or cut is Mike's call.
