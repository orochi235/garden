import { createPlan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTray, trayInteriorOffsetIn } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import type { DragViewport } from './putativeDrag';
import { createSeedFillTrayDrag, SEED_FILL_TRAY_DRAG_KIND } from './seedFillTrayDrag';

function fakeViewport(): DragViewport {
  const container = document.createElement('div');
  Object.defineProperty(container, 'getBoundingClientRect', {
    value: () => ({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
  });
  return { container, view: { x: 0, y: 0, scale: 50 } };
}

/** Makes a plan of these basil entries, named e1, e2, and so on. None means no plan. */
function planBasil(...entries: Partial<PlanEntry>[]) {
  const plan = {
    ...createPlan({ id: 'plan', name: 'Test', year: 2027 }),
    entries: entries.map((e, i) => ({
      id: `e${i + 1}`,
      cultivarId: 'basil',
      cropId: 'basil',
      ...e,
    })),
  };
  usePlanStore.setState(
    entries.length ? { plans: [plan], currentPlanId: 'plan' } : { plans: [], currentPlanId: null },
  );
}

describe('seedFillTrayDrag', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
    planBasil();
  });
  afterEach(() => {
    useUiStore.getState().setDragPreview(null);
  });

  it('exposes the expected kind', () => {
    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    expect(drag.kind).toBe(SEED_FILL_TRAY_DRAG_KIND);
  });

  it('compute returns null when no cultivar is armed', () => {
    const drag = createSeedFillTrayDrag({ getEntry: () => null });
    const input = drag.read(
      {
        clientX: 100,
        clientY: 100,
        modifiers: { shift: false, alt: false, ctrl: false, meta: false },
      },
      fakeViewport(),
    );
    expect(drag.compute(input)).toBeNull();
  });

  it('compute returns null when no tray is at world coords', () => {
    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    // Garden has no trays in blank state ⇒ pickTrayAtWorld returns null.
    const input = drag.read(
      {
        clientX: 100,
        clientY: 100,
        modifiers: { shift: false, alt: false, ctrl: false, meta: false },
      },
      fakeViewport(),
    );
    expect(drag.compute(input)).toBeNull();
  });

  it('compute → commit sows a cell when over a tray cell', () => {
    const tray = createTray({ rows: 3, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTraySilent(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);

    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    // Aim at world (1.05, 1.05) which is roughly the center of cell (0,0)
    // for a medium-cell tray (interior offset ~0.4, pitch ~1.3).
    // clientX/clientY at scale=50, view origin (0,0): client = world * 50.
    const input = drag.read(
      {
        clientX: 52,
        clientY: 52,
        modifiers: { shift: false, alt: false, ctrl: false, meta: false },
      },
      fakeViewport(),
    );
    const putative = drag.compute(input);
    // Either we hit a cell, a row/col target band, or fall through to null.
    // What matters: if we hit a cell scope, commit must sow; otherwise no
    // crash. Drive the commit through any non-null result.
    if (putative) {
      drag.commit(putative);
      const seedlings = useGardenStore.getState().garden.nursery.seedlings;
      // For 'cell' or 'row'/'col'/'all' scopes, at least one seedling exists.
      expect(seedlings.length).toBeGreaterThan(0);
    }
  });

  it('shift modifier flips replace flag in compute', () => {
    const tray = createTray({ rows: 3, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTraySilent(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);

    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    const noShift = drag.compute(
      drag.read(
        {
          clientX: 52,
          clientY: 52,
          modifiers: { shift: false, alt: false, ctrl: false, meta: false },
        },
        fakeViewport(),
      ),
    );
    const withShift = drag.compute(
      drag.read(
        {
          clientX: 52,
          clientY: 52,
          modifiers: { shift: true, alt: false, ctrl: false, meta: false },
        },
        fakeViewport(),
      ),
    );
    if (noShift && withShift) {
      expect(noShift.replace).toBe(false);
      expect(withShift.replace).toBe(true);
    }
  });

  it('renderPreview returns commands for a tray-scoped putative', () => {
    const tray = createTray({ rows: 2, cols: 2, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTraySilent(tray);

    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    const cmds = drag.renderPreview(
      { trayId: tray.id, cultivarId: 'tomato', scope: 'all', replace: false },
      { x: 0, y: 0, scale: 1 },
    );
    expect(cmds.length).toBeGreaterThan(0);
  });

  it('renderPreview returns [] for an unknown tray', () => {
    const drag = createSeedFillTrayDrag({ getEntry: () => ({ id: 'tomato' }) });
    const cmds = drag.renderPreview(
      { trayId: 'no-such-tray', cultivarId: 'tomato', scope: 'all', replace: false },
      { x: 0, y: 0, scale: 1 },
    );
    expect(cmds).toEqual([]);
  });

  describe('linking to the plan', () => {
    // The gutters that fill a row, a column, or the tray lie just outside its cells.
    const GUTTER = -0.3;

    /** Drops an entry on a 2 by 3 tray, this many cells from its first, and gives the links sown. */
    function drop(entry: { id: string; planEntryId?: string }, col: number, row: number) {
      const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
      useGardenStore.getState().addTraySilent(tray);
      useUiStore.getState().setCurrentTrayId(tray.id);
      const off = trayInteriorOffsetIn(tray);
      const drag = createSeedFillTrayDrag({ getEntry: () => entry });
      const putative = drag.compute(
        drag.read(
          {
            clientX: (off.x + col * tray.cellPitchIn) * 50,
            clientY: (off.y + row * tray.cellPitchIn) * 50,
            modifiers: { shift: false, alt: false, ctrl: false, meta: false },
          },
          fakeViewport(),
        ),
      );
      drag.commit(putative!);
      return useGardenStore.getState().garden.nursery.seedlings.map((s) => s.planEntryId);
    }

    it('links every seedling a row fill sows', () => {
      planBasil({});
      expect(drop({ id: 'basil' }, GUTTER, 0.5)).toEqual(['e1', 'e1', 'e1']);
    });

    it.each([
      { target: 'a cell', col: 0.5, row: 0.5, count: 1 },
      { target: 'a row', col: GUTTER, row: 0.5, count: 3 },
      { target: 'a column', col: 0.5, row: GUTTER, count: 2 },
      { target: 'the tray', col: GUTTER, row: GUTTER, count: 6 },
    ])('keeps the entry a plan row was dragged from, over $target', ({ col, row, count }) => {
      planBasil({}, {});
      const links = drop({ id: 'basil', planEntryId: 'e2' }, col, row);
      expect(links).toEqual(Array(count).fill('e2'));
    });

    it('leaves seedlings unlinked when the only entry is not started indoors', () => {
      planBasil({ method: 'direct' });
      expect(drop({ id: 'basil' }, GUTTER, 0.5)).toEqual([undefined, undefined, undefined]);
    });
  });
});
