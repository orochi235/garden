import { createPlan, type PlanEntry } from '@eric/planner';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTray, trayInteriorOffsetIn } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import type { GesturePoint } from './nurseryGestures';
import { sowCellGesture } from './useSowCellTool';

function at(worldX: number, worldY: number, shift = false): GesturePoint {
  return { worldX, worldY, shift, alt: false };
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

describe('sowCellGesture', () => {
  beforeEach(() => {
    useUiStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    planBasil();
  });

  it('declines when no cultivar is set (neither drag nor armed)', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    const off = trayInteriorOffsetIn(tray);
    expect(sowCellGesture.click(at(off.x + 0.1, off.y + 0.1))).toBe(false);
  });

  it('handles the click and sows when armedCultivarId is set', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setArmedCultivarId('tomato');

    const off = trayInteriorOffsetIn(tray);
    expect(sowCellGesture.click(at(off.x + 0.1, off.y + 0.1))).toBe(true);
    const seedlings = useGardenStore.getState().garden.nursery.seedlings;
    expect(seedlings).toHaveLength(1);
    expect(seedlings[0].cultivarId).toBe('tomato');
    expect(seedlings[0].row).toBe(0);
    expect(seedlings[0].col).toBe(0);
  });

  it('prefers seedDragCultivarId over armedCultivarId when both set', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setSeedDragCultivarId('basil');
    useUiStore.getState().setArmedCultivarId('tomato');

    const off = trayInteriorOffsetIn(tray);
    sowCellGesture.click(at(off.x + 0.1, off.y + 0.1));
    const seedlings = useGardenStore.getState().garden.nursery.seedlings;
    expect(seedlings).toHaveLength(1);
    expect(seedlings[0].cultivarId).toBe('basil');
  });

  it('declines on an occupied cell without shift', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setArmedCultivarId('tomato');
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil');

    const off = trayInteriorOffsetIn(tray);
    expect(sowCellGesture.click(at(off.x + 0.1, off.y + 0.1))).toBe(false);
  });

  it('overwrites an occupied cell with shift held', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setArmedCultivarId('tomato');
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil');

    const off = trayInteriorOffsetIn(tray);
    expect(sowCellGesture.click(at(off.x + 0.1, off.y + 0.1, true))).toBe(true);
    const seedlings = useGardenStore.getState().garden.nursery.seedlings;
    expect(seedlings).toHaveLength(1);
    expect(seedlings[0].cultivarId).toBe('tomato');
  });

  it('does not auto-disarm after a sow', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setArmedCultivarId('tomato');

    const off = trayInteriorOffsetIn(tray);
    sowCellGesture.click(at(off.x + 0.1, off.y + 0.1));
    expect(useUiStore.getState().armedCultivarId).toBe('tomato');
  });

  describe('linking to the plan', () => {
    /** Clicks the tray's next empty cell, and gives the seedling sown there. */
    function sow() {
      const { trays, seedlings } = useGardenStore.getState().garden.nursery;
      const [tray] = trays;
      const col = seedlings.length;
      const off = trayInteriorOffsetIn(tray);
      expect(sowCellGesture.click(at(off.x + (col + 0.5) * tray.cellPitchIn, off.y + 0.1))).toBe(
        true,
      );
      return useGardenStore.getState().garden.nursery.seedlings[col];
    }

    beforeEach(() => {
      const tray = createTray({ rows: 2, cols: 6, cellSize: 'medium', label: 't' });
      useGardenStore.getState().addTray(tray);
    });

    it('sows with the armed entry, and forgets it when disarmed', () => {
      planBasil({}, {});
      useUiStore.getState().setArmedCultivarId('basil', 'e2');
      expect(sow().planEntryId).toBe('e2');
      useUiStore.getState().setArmedCultivarId(null);
      useUiStore.getState().setArmedCultivarId('basil');
      expect(sow()).not.toHaveProperty('planEntryId');
    });

    it('links to the only entry started indoors when armed without one', () => {
      planBasil({ method: 'direct' }, {});
      useUiStore.getState().setArmedCultivarId('basil');
      expect(sow().planEntryId).toBe('e2');
      planBasil({ method: 'direct' });
      expect(sow()).not.toHaveProperty('planEntryId');
    });

    it('still sows when the armed entry has been deleted', () => {
      useUiStore.getState().setArmedCultivarId('basil', 'gone');
      expect(sow()).toMatchObject({ cultivarId: 'basil', planEntryId: 'gone' });
    });

    it("does not give a dragged cultivar the armed one's entry", () => {
      planBasil({}, {});
      useUiStore.getState().setArmedCultivarId('basil', 'e2');
      useUiStore.getState().setSeedDragCultivarId('basil');
      expect(sow()).not.toHaveProperty('planEntryId');
    });
  });
});
