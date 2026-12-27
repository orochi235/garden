import type { AreaSelectAdapter, Op } from '@weasel-js/core';
import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useUiStore } from '../../store/uiStore';
import { hitTestArea } from '../hitTest';

export function createAreaSelectAdapter(): Required<AreaSelectAdapter> {
  const adapter: Required<AreaSelectAdapter> = {
    hitTestArea(rect) {
      const { garden } = useGardenStore.getState();
      const hits = hitTestArea(rect, garden.structures, garden.zones, groundView().shown);
      return hits.map((h) => h.id);
    },
    getSelection() {
      return useUiStore.getState().selectedIds;
    },
    setSelection(ids) {
      useUiStore.getState().setSelection(ids);
    },
    applyOps(ops: Op[]) {
      for (const op of ops) op.apply(adapter);
    },
  };
  return adapter;
}
