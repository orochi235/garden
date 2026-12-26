import type { ClipboardSnapshot, InsertAdapter, Op } from '@weasel-js/core';
import type { Planting, Structure, Zone } from '../../model/types';
import {
  createPlanting,
  createStructure,
  createZone,
  numberedLabel,
  objectLabels,
  structureTypeLabel,
} from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { createGardenSceneAdapter } from './gardenScene';

type GardenObj = Structure | Zone | Planting;

interface SnapshotItem {
  kind: 'structure' | 'zone' | 'planting';
  data: Structure | Zone | Planting;
}

export type GardenInsertAdapter = InsertAdapter<GardenObj> & {
  removeNode(id: string): void;
  getNode(id: string): GardenObj | undefined;
};

export function createInsertAdapter(): GardenInsertAdapter {
  const tree = createGardenSceneAdapter();
  const adapter: GardenInsertAdapter = {
    commitInsert(b) {
      const tool = useUiStore.getState().plottingTool;
      if (!tool) return null;
      if (tool.category === 'structures') {
        return createStructure({
          type: tool.type,
          label: numberedLabel(
            structureTypeLabel(tool.type),
            objectLabels(useGardenStore.getState().garden),
          ),
          x: b.x,
          y: b.y,
          width: b.width,
          length: b.height, // weasel InsertAdapter passes `height`; map to our `length`
        });
      }
      if (tool.category === 'zones') {
        return createZone({
          label: numberedLabel('Zone', objectLabels(useGardenStore.getState().garden)),
          x: b.x,
          y: b.y,
          width: b.width,
          length: b.height, // weasel InsertAdapter passes `height`; map to our `length`
          color: tool.color,
          pattern: tool.pattern ?? null,
        });
      }
      return null;
    },
    snapshotSelection(ids) {
      const { garden } = useGardenStore.getState();
      const idSet = new Set(ids);
      const items: SnapshotItem[] = [];
      for (const s of garden.structures) {
        if (idSet.has(s.id)) items.push({ kind: 'structure', data: s });
      }
      for (const z of garden.zones) {
        if (idSet.has(z.id)) items.push({ kind: 'zone', data: z });
      }
      for (const p of garden.plantings) {
        if (idSet.has(p.id)) items.push({ kind: 'planting', data: p });
      }
      return { items };
    },
    commitPaste(
      clipboard: ClipboardSnapshot,
      offset,
      ctx?: { dropPoint?: { x: number; y: number } },
    ) {
      const out: GardenObj[] = [];
      const labels = objectLabels(useGardenStore.getState().garden);
      const label = (base: string) => {
        const l = numberedLabel(base, labels);
        labels.push(l);
        return l;
      };
      for (const raw of clipboard.items) {
        const item = raw as SnapshotItem;
        if (item.kind === 'structure') {
          const s = item.data as Structure;
          out.push(
            createStructure({
              type: s.type,
              label: label(structureTypeLabel(s.type)),
              x: s.x + offset.dx,
              y: s.y + offset.dy,
              width: s.width,
              length: s.length,
              shape: s.shape,
              groupId: s.groupId ?? undefined,
            }),
          );
        } else if (item.kind === 'zone') {
          const z = item.data as Zone;
          out.push(
            createZone({
              label: label('Zone'),
              x: z.x + offset.dx,
              y: z.y + offset.dy,
              width: z.width,
              length: z.length,
              color: z.color,
              pattern: z.pattern,
            }),
          );
        } else {
          const p = item.data as Planting;
          if (ctx?.dropPoint) {
            const { x: worldX, y: worldY } = ctx.dropPoint;
            const { garden } = useGardenStore.getState();
            const container =
              garden.structures.find(
                (s) =>
                  worldX >= s.x &&
                  worldX <= s.x + s.width &&
                  worldY >= s.y &&
                  worldY <= s.y + s.length,
              ) ??
              garden.zones.find(
                (z) =>
                  worldX >= z.x &&
                  worldX <= z.x + z.width &&
                  worldY >= z.y &&
                  worldY <= z.y + z.length,
              );
            if (!container) continue; // silent drop
            out.push(
              createPlanting({
                parentId: container.id,
                x: worldX - container.x,
                y: worldY - container.y,
                cultivarId: p.cultivarId,
                planEntryId: p.planEntryId,
              }),
            );
          } else {
            out.push(
              createPlanting({
                parentId: p.parentId,
                x: p.x + offset.dx,
                y: p.y + offset.dy,
                cultivarId: p.cultivarId,
                planEntryId: p.planEntryId,
              }),
            );
          }
        }
      }
      return out;
    },
    getPasteOffset(_clipboard) {
      const cell = useGardenStore.getState().garden.gridCellSizeFt;
      return { dx: cell, dy: cell };
    },
    insertNode(obj) {
      const g = useGardenStore.getState().garden;
      if ('cultivarId' in obj) {
        useGardenStore
          .getState()
          .applyGardenPatch({ plantings: [...g.plantings, obj as Planting] });
      } else if ('type' in obj) {
        useGardenStore
          .getState()
          .applyGardenPatch({ structures: [...g.structures, obj as Structure] });
      } else {
        useGardenStore.getState().applyGardenPatch({ zones: [...g.zones, obj as Zone] });
      }
    },
    removeNode(id) {
      const g = useGardenStore.getState().garden;
      useGardenStore.getState().applyGardenPatch({
        structures: g.structures.filter((x) => x.id !== id),
        zones: g.zones.filter((x) => x.id !== id),
        plantings: g.plantings.filter((x) => x.id !== id),
      });
    },
    getParent: (id) => tree.getParent(id),
    getChildren: (id) => tree.getChildren(id),
    getNode(id) {
      const { garden } = useGardenStore.getState();
      return (
        garden.structures.find((x) => x.id === id) ??
        garden.zones.find((x) => x.id === id) ??
        garden.plantings.find((x) => x.id === id)
      );
    },
    setSelection(ids) {
      useUiStore.getState().setSelection(ids);
    },
    getSelection() {
      return useUiStore.getState().selectedIds;
    },
    applyOps(ops: Op[], _label: string) {
      useGardenStore.getState().checkpoint();
      for (const op of ops) op.apply(adapter);
    },
  };
  return adapter;
}
