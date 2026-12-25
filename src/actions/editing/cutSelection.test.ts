import type { ClipboardSnapshot } from '@weasel-js/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { createInsertAdapter } from '../../canvas/adapters/insert';
import { createPlanting, createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { cutSelection } from './cutSelection';

const bed = (x: number, groupId?: string) =>
  createStructure({ type: 'raised-bed', x, y: 0, width: 4, length: 4, groupId });

/** Cuts the way App does, through the real adapter, and returns what the clipboard took. */
function cut(): unknown[] {
  let snapshot: ClipboardSnapshot | undefined;
  cutSelection((ids) => {
    snapshot = createInsertAdapter().snapshotSelection?.(ids);
    return (snapshot?.items.length ?? 0) > 0;
  });
  return (snapshot?.items ?? []).map((item) => (item as { data: { id: string } }).data.id);
}

describe('cutSelection', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
  });

  it('cuts every sibling of a grouped structure as one undo step', () => {
    const [a, b, c] = [bed(0, 'g1'), bed(10, 'g1'), bed(20)];
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [a, b, c] });
    useUiStore.getState().select(a.id);

    expect(cut()).toEqual([a.id, b.id]);
    expect(useGardenStore.getState().garden.structures.map((s) => s.id)).toEqual([c.id]);
    expect(useUiStore.getState().selectedIds).toEqual([]);

    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.structures.map((s) => s.id)).toEqual([
      a.id,
      b.id,
      c.id,
    ]);
    expect(useGardenStore.getState().canUndo()).toBe(false);
  });

  it('takes the plantings of a cut bed with it', () => {
    const a = bed(0);
    const kept = bed(10);
    const plant = (parentId: string) =>
      createPlanting({ parentId, x: 1, y: 1, cultivarId: 'tomato' });
    const stays = plant(kept.id);
    useGardenStore
      .getState()
      .loadGarden({ ...blankGarden(), structures: [a, kept], plantings: [plant(a.id), stays] });
    useUiStore.getState().select(a.id);

    cut();
    expect(useGardenStore.getState().garden.plantings.map((p) => p.id)).toEqual([stays.id]);
  });

  it('leaves the garden and its history alone when nothing is selected', () => {
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed(0)] });
    expect(cut()).toEqual([]);
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
    expect(useGardenStore.getState().canUndo()).toBe(false);
  });
});
