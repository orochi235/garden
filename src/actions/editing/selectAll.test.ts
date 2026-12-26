import { beforeEach, describe, expect, it } from 'vitest';
import { createSeedling } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionContext } from '../types';
import { selectAllAction } from './selectAll';

const ctx: ActionContext = {
  clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
  target: { kind: 'none' },
};

describe('selectAllAction', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
  });

  it('selectAll selects all objects in active layer', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    useGardenStore.getState().addStructure({ type: 'pot', x: 5, y: 5, width: 2, length: 2 });
    useUiStore.getState().setActiveLayer('structures');
    selectAllAction.execute(ctx);
    expect(useUiStore.getState().selectedIds).toHaveLength(2);
  });

  it('selects no seedling that is in no tray, in a tray view with none', () => {
    const nursery = { trays: [], seedlings: [createSeedling({ cultivarId: 'basil' })] };
    useGardenStore.getState().loadGarden({ ...blankGarden(), nursery });
    useUiStore.getState().setAppMode('nursery');
    selectAllAction.execute(ctx);
    expect(useUiStore.getState().selectedIds).toEqual([]);
  });
});
