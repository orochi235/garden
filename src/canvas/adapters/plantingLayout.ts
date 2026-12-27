/**
 * `plantingLayoutFor` returns a `LayoutStrategy<PlantingPose>` for a given
 * container id (structure or zone). Weasel's `useMove` calls this through
 * `MoveAdapter.getLayout`; the strategy drives drop-targeting, snap, and the
 * commit ops (reparent + transform).
 *
 * Strategies bridge eric's `Layout` model to weasel: `getSlots`/`getGridCells`
 * are the authority on where children go, this file just shapes that into the
 * `DropTarget` / `LayoutStrategy` contract weasel expects.
 */

import type {
  DropTarget,
  LayoutChild,
  LayoutDrop,
  LayoutSnap,
  LayoutStrategy,
} from '@weasel-js/core';
import * as ops from '@weasel-js/core/ops';
import { getCultivar } from '../../model/cultivars';
import { ALWAYS, overlaps } from '../../model/groundTime';
import { getGridCells, getSlots, type Layout } from '../../model/layout';
import type { Garden, Structure, Zone } from '../../model/types';
import { getPlantableBounds, isExclusionZone } from '../../model/types';
import { groundViewOf } from '../../store/gardenGround';
import type { PlantingPose } from './plantingMove';

type Container = (Structure | Zone) & { layout: Layout | null };

function findContainer(garden: Garden, id: string): Container | null {
  const s = garden.structures.find((x) => x.id === id);
  if (s?.container) return s as Container;
  const z = garden.zones.find((x) => x.id === id);
  if (z && !isExclusionZone(z)) return z as Container;
  return null;
}

/** True if a circle (cx,cy,r) overlaps an axis-aligned cell whose center is (cellCx,cellCy) with half-width halfCell. */
function circleIntersectsCell(
  cx: number,
  cy: number,
  r: number,
  cellCx: number,
  cellCy: number,
  halfCell: number,
): boolean {
  const nearX = Math.max(cellCx - halfCell, Math.min(cx, cellCx + halfCell));
  const nearY = Math.max(cellCy - halfCell, Math.min(cy, cellCy + halfCell));
  const dx = cx - nearX;
  const dy = cy - nearY;
  return dx * dx + dy * dy <= r * r;
}

/** Pick the nearest drop target by Euclidean distance from the pointer. */
function nearestSlotSnap(): LayoutSnap<PlantingPose> {
  return {
    pickTarget(targets, pointer) {
      let best: DropTarget<PlantingPose> | null = null;
      let bestDist = Infinity;
      for (const t of targets) {
        const dx = t.origin.x - pointer.x;
        const dy = t.origin.y - pointer.y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = t;
        }
      }
      return best;
    },
  };
}

type Point = { x: number; y: number };

/** A child already in the container, as the free-slot search sees it. */
type Resident = { id: string; pose: PlantingPose };

function toTarget(p: Point): DropTarget<PlantingPose> {
  return { pose: { x: p.x, y: p.y }, origin: { x: p.x, y: p.y } };
}

/**
 * Every point in `c` where the planting `draggedId` could land, given the
 * `residents` already there (any entry for `draggedId` itself is ignored, and
 * so is one that is never in the ground with it).
 */
function freeSlotsFor(
  garden: Garden,
  c: Container & { layout: Layout },
  residents: ReadonlyArray<Resident>,
  draggedId: string,
): Point[] {
  const bounds = getPlantableBounds(c);
  const { times } = groundViewOf(garden);
  const timeOf = (id: string) => times.get(id) ?? ALWAYS;
  const others = residents.filter(
    ({ id }) => id !== draggedId && overlaps(timeOf(id), timeOf(draggedId)),
  );

  // cell-grid: every valid cell is a drop target; nearestSlotSnap picks
  // the one under the cursor. We don't filter out occupied cells — the
  // conflict overlay shows red when the user drops onto another plant
  // and they decide whether to release.
  if (c.layout.type === 'cell-grid') {
    return getSlots(c.layout, bounds);
  }

  if (c.layout.type !== 'grid') {
    const pts = getSlots(c.layout, bounds);
    const occupied = new Set(others.map((ch) => `${ch.pose.x},${ch.pose.y}`));
    return pts.filter((p) => !occupied.has(`${p.x},${p.y}`));
  }

  // Grid mode: footprint-based cell occupancy.
  // A plant claims every cell whose AABB overlaps its footprint circle.
  const cells = getGridCells(c.layout.cellSizeFt, bounds);
  const halfCell = c.layout.cellSizeFt / 2;

  const occupiedKeys = new Set<string>();
  for (const child of others) {
    const planting = garden.plantings.find((p) => p.id === child.id);
    const cultivar = planting ? getCultivar(planting.cultivarId) : null;
    const r = cultivar ? cultivar.footprintFt / 2 : halfCell;
    for (const cell of cells) {
      if (circleIntersectsCell(child.pose.x, child.pose.y, r, cell.x, cell.y, halfCell)) {
        occupiedKeys.add(`${cell.x},${cell.y}`);
      }
    }
  }

  const dragPlanting = garden.plantings.find((p) => p.id === draggedId);
  const dragCultivar = dragPlanting ? getCultivar(dragPlanting.cultivarId) : null;
  const dragRadius = dragCultivar ? dragCultivar.footprintFt / 2 : halfCell;

  return cells.filter((candidate) => {
    for (const cell of cells) {
      if (
        circleIntersectsCell(candidate.x, candidate.y, dragRadius, cell.x, cell.y, halfCell) &&
        occupiedKeys.has(`${cell.x},${cell.y}`)
      )
        return false;
    }
    return true;
  });
}

/**
 * Where the drop's non-lead members land once the lead sits at `leadPose`:
 * each in drag order, at the free slot the snap picks for its own probe,
 * treating the lead and the members placed before it as residents. Null when
 * any of them finds no slot — a container that can't take every member of the
 * drop takes none.
 */
function placeFollowers(
  garden: Garden,
  c: Container & { layout: Layout },
  snap: LayoutSnap<PlantingPose>,
  children: ReadonlyArray<LayoutChild<PlantingPose>>,
  drop: LayoutDrop<PlantingPose>,
  leadPose: PlantingPose,
): Map<string, PlantingPose> | null {
  const [lead, ...followers] = drop.members;
  const landed = new Map<string, PlantingPose>();
  if (!lead) return landed;
  const residents: Resident[] = children.map((ch) => ({ id: ch.id, pose: ch.pose }));
  residents.push({ id: lead.id, pose: leadPose });
  for (const m of followers) {
    const targets = freeSlotsFor(garden, c, residents, m.id).map(toTarget);
    const picked = snap.pickTarget(targets, m.probe);
    if (!picked) return null;
    landed.set(m.id, picked.pose);
    residents.push({ id: m.id, pose: picked.pose });
  }
  return landed;
}

/** Followers' landings stashed on a target by `getDropTargets`. */
type TargetMeta = { followers?: Map<string, PlantingPose> };

export function plantingLayoutFor(
  getGarden: () => Garden,
  containerId: string,
): LayoutStrategy<PlantingPose> | null {
  const probe = findContainer(getGarden(), containerId);
  if (!probe?.layout) return null;

  const snap = nearestSlotSnap();

  /** Every member's landing for a drop on `target`, lead first. */
  function landings(
    children: ReadonlyArray<LayoutChild<PlantingPose>>,
    drop: LayoutDrop<PlantingPose>,
    target: DropTarget<PlantingPose>,
  ): Map<string, PlantingPose> {
    const [lead] = drop.members;
    const out = new Map<string, PlantingPose>();
    if (!lead) return out;
    out.set(lead.id, target.pose);
    let followers = (target.meta as TargetMeta | undefined)?.followers;
    if (!followers && drop.members.length > 1) {
      const c = findContainer(getGarden(), containerId);
      if (c?.layout) {
        followers =
          placeFollowers(
            getGarden(),
            c as Container & { layout: Layout },
            snap,
            children,
            drop,
            target.pose,
          ) ?? undefined;
      }
    }
    if (followers) for (const [id, pose] of followers) out.set(id, pose);
    return out;
  }

  return {
    snap,

    contains(_pose, point) {
      // Use live garden state — the pose passed in is the dragged-pose origin
      // when the gesture probes; eric stores world geometry on the container.
      const c = findContainer(getGarden(), containerId);
      if (!c) return false;
      const shape = (c as Structure).shape ?? 'rectangle';
      if (shape === 'circle') {
        const cx = c.x + c.width / 2;
        const cy = c.y + c.length / 2;
        const rx = c.width / 2;
        const ry = c.length / 2;
        if (rx === 0 || ry === 0) return false;
        return (point.x - cx) ** 2 / (rx * rx) + (point.y - cy) ** 2 / (ry * ry) <= 1;
      }
      return (
        point.x >= c.x && point.x <= c.x + c.width && point.y >= c.y && point.y <= c.y + c.length
      );
    },

    childPoses(_container, children) {
      const out = new Map<string, PlantingPose>();
      for (const c of children) out.set(c.id, c.pose);
      return out;
    },

    // The drop's lead member picks the target; any other members of a
    // multi-selection are placed after it, each at the free slot nearest its
    // own probe, and a lead slot that leaves one of them nowhere to go isn't
    // offered.
    getDropTargets(_container, children, drop) {
      const garden = getGarden();
      const c = findContainer(garden, containerId);
      if (!c?.layout) return [];
      const [lead] = drop.members;
      if (!lead) return [];
      const container = c as Container & { layout: Layout };

      const leadTargets = freeSlotsFor(garden, container, children, lead.id).map(toTarget);
      if (drop.members.length === 1) return leadTargets;

      const out: DropTarget<PlantingPose>[] = [];
      for (const t of leadTargets) {
        const followers = placeFollowers(garden, container, snap, children, drop, t.pose);
        if (followers) out.push({ ...t, meta: { followers } satisfies TargetMeta });
      }
      return out;
    },

    // Siblings never move to make room; only the dropped plantings land.
    reflowPoses(_container, children, drop, target) {
      if (target === null) return new Map();
      return landings(children, drop, target);
    },

    commitDrop(_container, children, drop, target) {
      // Pose ops only. The kit's move action owns the cross-container reparent
      // (`move.ts` layout-drop commit emits `createReparentOp` when the source
      // and destination containers differ), matching the kit's reference
      // strategies (tileGrid/freeform/snapPoint), which emit pose ops alone.
      if (target === null) return [];
      const landed = landings(children, drop, target);
      const out = [];
      for (const m of drop.members) {
        const to = landed.get(m.id);
        if (to === undefined) continue;
        out.push(
          ops.setPose<PlantingPose>({
            id: m.id,
            from: m.originPose,
            to,
            label: 'Drop into container',
          }),
        );
      }
      return out;
    },
  };
}

/** Returns a `getLayout` callback suitable for `MoveAdapter.getLayout`. */
export function createPlantingGetLayout(
  getGarden: () => Garden,
): (id: string) => LayoutStrategy<PlantingPose> | null {
  return (id) => plantingLayoutFor(getGarden, id);
}
