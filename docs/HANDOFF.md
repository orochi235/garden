# Handoff

**Goal**, in Mike's words (2026-12-22): "i'm picking this up after a long rest, and hoping to have
it ready to plan next year's planting", then "that's ambitious. start by updating our deps and
making sure everything works and follows current kit conventions".

The dependency and kit pass is done, on `main`. What to build for planning is not decided: ask Mike.

- Schema and architecture page: https://claude.ai/artifact/SBYAgNTFpVr1jWhPuiAXrU. Its section on
  what the schema has no place for (season, frost date, second autosave, saved schedule) is the
  starting point for the planning discussion.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump. Typecheck and unit tests
  passed while drawing beds and wheel zoom were broken.
- The TODO's two optimizer sections describe code deleted in de81d53. Keep or cut is Mike's call.
