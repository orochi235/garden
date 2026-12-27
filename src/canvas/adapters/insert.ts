import type { ClipboardSnapshot, InsertAdapter, Op } from '@weasel-js/core';
import { placing } from '../../actions/view/noteHidden';
import type { Planting, Structure, Zone } from '../../model/types';
import {
  createPlanting,
  createStructure,
  createZone,
  generateId,
  numberedLabel,
  objectLabels,
  structureTypeLabel,
} from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useUiStore } from '../../store/uiStore';
import { createGardenSceneAdapter } from './gardenScene';

type GardenObj = Structure | Zone | Planting;

type SnapshotItem =
  // The plants in a bed or zone go with it when it is cut.
  | { kind: 'structure'; data: Structure; plants?: Planting[] }
  | { kind: 'zone'; data: Zone; plants?: Planting[] }
  | { kind: 'planting'; data: Planting };

export type GardenInsertAdapter = InsertAdapter<GardenObj> & {
  removeNode(id: string): void;
  getNode(id: string): GardenObj | undefined;
};

/**
 * Pasting what is no longer in the garden, as after a cut, moves it: it comes back as it was, a bed
 * with its plants. Pasting what is still there makes a new one like it.
 */
export function createInsertAdapter(): GardenInsertAdapter {
  const tree = createGardenSceneAdapter();
  /** The plants that a pasted bed or zone brings back, until it is inserted. */
  const arriving = new Map<string, Planting[]>();
  const adapter: GardenInsertAdapter = {
    commitInsert(b) {
      const tool = useUiStore.getState().plottingTool;
      if (!tool || useUiStore.getState().layerLocked[tool.category]) return null;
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
      const plantsIn = (id: string) => garden.plantings.filter((p) => p.parentId === id);
      for (const s of garden.structures) {
        if (idSet.has(s.id)) items.push({ kind: 'structure', data: s, plants: plantsIn(s.id) });
      }
      for (const z of garden.zones) {
        if (idSet.has(z.id)) items.push({ kind: 'zone', data: z, plants: plantsIn(z.id) });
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
      /** A bed or zone that was cut, in its new place. */
      function moved<T extends Structure | Zone>(old: T, plants: Planting[] = [], base: string): T {
        const isFree = !labels.includes(old.label);
        if (isFree) labels.push(old.label);
        const id = generateId();
        arriving.set(
          id,
          plants.map((p) => ({ ...p, id: generateId(), parentId: id })),
        );
        return {
          ...old,
          id,
          x: old.x + offset.dx,
          y: old.y + offset.dy,
          label: isFree ? old.label : label(base),
        };
      }
      /** A plant in a new place, still planted if it was cut. */
      const plantAt = (p: Planting, at: Pick<Planting, 'parentId' | 'x' | 'y'>): Planting =>
        adapter.getNode(p.id)
          ? createPlanting({ ...at, cultivarId: p.cultivarId, planEntryId: p.planEntryId })
          : { ...p, ...at, id: generateId() };
      for (const raw of clipboard.items) {
        const item = raw as SnapshotItem;
        if (item.kind === 'structure') {
          const s = item.data;
          if (!adapter.getNode(s.id)) {
            out.push(moved(s, item.plants, structureTypeLabel(s.type)));
            continue;
          }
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
          const z = item.data;
          if (!adapter.getNode(z.id)) {
            out.push(moved(z, item.plants, 'Zone'));
            continue;
          }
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
          const p = item.data;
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
              plantAt(p, {
                parentId: container.id,
                x: worldX - container.x,
                y: worldY - container.y,
              }),
            );
          } else {
            out.push(plantAt(p, { parentId: p.parentId, x: p.x + offset.dx, y: p.y + offset.dy }));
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
      const { garden: g, applyGardenPatch } = useGardenStore.getState();
      if ('cultivarId' in obj) {
        applyGardenPatch({ plantings: [...g.plantings, obj] });
        return;
      }
      const plantings = [...g.plantings, ...(arriving.get(obj.id) ?? [])];
      arriving.delete(obj.id);
      if ('type' in obj) applyGardenPatch({ structures: [...g.structures, obj], plantings });
      else applyGardenPatch({ zones: [...g.zones, obj], plantings });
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
      // A plant pasted while the date hides it can't be selected.
      useUiStore.getState().setSelection(ids.filter(groundView().isShown));
    },
    getSelection() {
      return useUiStore.getState().selectedIds;
    },
    applyOps(ops: Op[], _label: string) {
      placing(() => {
        useGardenStore.getState().checkpoint();
        for (const op of ops) op.apply(adapter);
      });
    },
  };
  return adapter;
}
