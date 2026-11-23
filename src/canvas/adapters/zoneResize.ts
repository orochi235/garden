import type { MoveAdapter } from '@weasel-js/core';
import type { Zone } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';

export interface ZoneResizePose {
  x: number;
  y: number;
  width: number;
  length: number;
}

type ZoneResizeAdapter = Pick<
  MoveAdapter<Zone, ZoneResizePose>,
  'getNode' | 'getPose' | 'setPose' | 'applyOps'
>;

export function createZoneResizeAdapter(): ZoneResizeAdapter {
  function getZone(id: string): Zone | undefined {
    return useGardenStore.getState().garden.zones.find((z) => z.id === id);
  }
  const adapter: ZoneResizeAdapter = {
    getNode(id) {
      return getZone(id);
    },
    getPose(id) {
      const z = getZone(id);
      if (!z) throw new Error(`zone not found: ${id}`);
      return { x: z.x, y: z.y, width: z.width, length: z.length };
    },
    setPose(id, pose) {
      useGardenStore.getState().updateZone(id, {
        x: pose.x,
        y: pose.y,
        width: pose.width,
        length: pose.length,
      });
    },
    applyOps(ops, _label) {
      useGardenStore.getState().checkpoint();
      for (const op of ops) op.apply(adapter);
    },
  };
  return adapter;
}
