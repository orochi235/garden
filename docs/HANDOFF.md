# Handoff

**Goal**, in Mike's words (2026-12-23): "a flexible system that ANYONE can use to plan", taking zone
and an ideal transplant date with overrides, and working backwards "ideally as far back as when to
order seeds". Fitting crops to space comes later.

- The design is approved: `docs/superpowers/specs/2026-12-23-season-planner-design.md`.
- The build plan is `docs/superpowers/plans/2026-12-23-season-planner.md`, twelve tasks, awaiting
  Mike's review and his choice of how to run it. No code is written yet.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump. Typecheck and unit tests
  passed while drawing beds and wheel zoom were broken.
- The TODO's two optimizer sections describe code deleted in de81d53. Keep or cut is Mike's call.
