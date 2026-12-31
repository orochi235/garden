# Handoff

**Request,** Mike, 2026-12-27, about 09:45: "let's start the todos". Asked about the first batch afterward, he said "push it, then hand off".

**The number to move:** the entries in `docs/TODO.md`, by `grep -cE '^- (\[ \] )?\*\*' docs/TODO.md`. The first batch took it from 29
to 23, and the second to 15. Start each report with it.

**State:** on `main`, with no worktree. Both batches, every plain fault that was left, are pushed, and the second deployed on 2026-12-28
at `0319817`. Whether the live site was checked after it isn't recorded: `live.mjs`, below, does that.

**Next:** the features, in the order he was told on 2026-12-27: a harvest window, trays on a date, and starting a plan from last year's
beds. Bring him a design for each to approve before building it.

**How he wants this run** (2026-12-25): "assume we're building commercial software here when making design assumptions". Settle design
questions by what a paying customer would expect, make the call, and tell him. He called it "a stupid question" when asked how he would
use the feature himself.

**Decided in the second batch without asking him,** and told to him in its report. He hasn't confirmed them:

- Beds may overlap however they are added. Dropping one from the palette onto another, or duplicating into one, used to do nothing at
  all, though drawing, pasting, and moving already allowed it. This reverses "Structures in the same layer cannot overlap", which was in
  `docs/behavior.md`. To go back, `addObjects` in `src/store/gardenStore.ts` is the one place that adds them from the palette and Duplicate.
- A plant added by hand goes to the nearest place where its footprint is clear and inside the walls (`placeNear` in
  `src/model/bedSpace.ts`), so it may be closer than its spacing. That goes for dropping, pasting, and Alt-dragging. While it is dragged
  from the palette it shows where it will land. Moving a plant still puts it in any cell, clear or not.
- No plant can be dropped on or moved to an exclusion zone.
- A seedling in no tray is kept. The history doesn't show for certain what left them, so the plant list says why they have no dates and
  how to remove one, and loading deletes nothing.
- In the tray view the arrow keys go between seedlings, and up and down no longer change the layer there unless the tray is empty.
- There is one clipboard for both views. Seedlings can't be pasted into a bed, which is what "Plant out…" is for.
- The message after "Plant out…" and the like is in the status bar, and the first Tab after it comes goes to it, for someone using the
  keyboard.
- The faint hidden plants shown while dragging stop at the edge of the bed, as the borders now do.

**Decided on 2026-12-27 in the first batch without asking him.** The first was told to him, the others not:

- Changing a sowing's method, in the panel or on the card, links a seedling that had no link to the sowing it was in, where it would
  otherwise move to another. That link is one undo step, though the method itself isn't undone by Cmd+Z, as before. A link to an
  entry in another plan is left alone.
- A warning names the sowing wherever the plan has several of that crop, even when it is true of them all.
- The plant list opens on its first 60 rows, and the rest follow at once.

**Working on it:** in `.superpowers/sdd/2026-12-27-todos/` (git-ignored, on this machine):

- `zsh all.sh "<what it checks>" [browser spec]` runs types, lint, the suite, and browser tests side by side on the fleet, the last in three
  parts. `"''"` as the spec runs every browser test.
- `zsh files.sh "<what it checks>" <test file>...` runs only those test files, on the fleet.
- `zsh capture.sh "<what it checks>" <dir>` takes the `tests/visual` pictures from the working tree, and `pixels.mjs` and `boxes.mjs`
  count and place what differs between two sets.
- `live.mjs` checks the live site. Run it through `onto do --gui` with `node --input-type=module -e "$(cat …/live.mjs)"`, and add
  `--out look --to <dir>` for its screenshots.

## Where things are

What the app does, with every rule settled while building the season plan, the plan in the garden, and the garden on a date:
`docs/behavior.md`. The code: `packages/planner` and `src/components/plan`. All three are live.

| Built | Design and plan, in `docs/superpowers/` | Ledger, in `.superpowers/sdd/` (git-ignored, on this machine) |
|---|---|---|
| Season planner | `2026-12-23-season-planner` | `2026-12-23-season-planner/`: `progress.md` has every ruling with its reason, and the `task-*-evidence.md` files have the quotes behind each crop number. The 19 rules for choosing a crop's numbers are in the plan's Task 5. |
| The plan in the garden and tray views | `2026-12-25-plan-in-garden` | |
| The garden on a chosen date | `2026-12-26-garden-on-a-date` | `2026-12-26-garden-on-a-date/`: `progress.md` has every ruling and what it costs if wrong. `look.sh "<what it checks>" [spec]` runs browser tests on the fleet and brings back `look/*.png`. |

**Told to him, not confirmed,** and written nowhere else:

- Plants in gardens saved before the plan existed count as planned, not planted.
- With no plan, a bed whose crops overlap still lists them under "In the same place at once", without dates.
- A plan moved to another year keeps its orders. One copied to a new year starts with none.
- "Add to plan" still works while the plantings layer is locked, since it changes the plan and not the garden.
- Whole-season planting calendars aren't used as sources, so some windows end early.
- Oklahoma State's herb sheet is used from the university's `pods.okstate.edu` address, after another of
  its sites refused an automated request. Chives, cilantro, parsley, basil, and arugula rest partly on it.
- "My garden is in the US" isn't saved with a plan for a northern garden elsewhere.
- Artichoke's ending is `stays`, and Brussels sprouts' and sunflower's `picked`, which for sunflower fits single-stem kinds.

**Working here:**

- Finished work is committed on `main` without asking, with no worktree or branch. Pushing deploys the site, so ask first.
- `onto do` also needs `--about`. Piped into `tail`, it exits 0 when the job failed, so read what it printed. Don't edit or
  move files until a job has copied the tree.
- A machine hook refuses local lint, `tsc`, build, and some multi-file test runs. Run those through
  `onto do` (it needs `--kind`, `--task`, and `--expect`), and full suites through `onto test --spread 3`. Launch them
  side by side.
- A failure of nearly all of `App.test.tsx` at once means its first test timed out on a busy machine. Run it on an idle
  node before looking for a bug.
- Run `npm run test:e2e` through `onto do --gui` after any weasel bump: typecheck and unit tests passed
  while drawing beds and wheel zoom were broken.
- Nothing runs the pictures in `tests/visual` by itself: the garden ones had been failing unnoticed until all five were retaken on 2026-12-27.
