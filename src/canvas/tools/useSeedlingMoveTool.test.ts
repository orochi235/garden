import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTray, trayInteriorOffsetIn } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { toKitView } from '../layers/worldLayerData';
import { getTrayDropTargets, hitTrayDropTarget } from '../layouts/trayDropTargets';
import type { GesturePoint } from './nurseryGestures';
import { useSeedlingMoveGesture } from './useSeedlingMoveTool';

/**
 * Tests cover the gutter-affordance overlay that this tool owns (per the
 * gutter-affordance ADR, drag-spread markers live as a tool-owned overlay
 * rather than in `trayLayersWorld`). We exercise:
 *   - visibility gating: overlay only draws while a single-seedling drag is
 *     active (or a palette-drag is active);
 *   - hover state: `scratch.affordance` written by `drag.onMove` flows into
 *     the overlay rendering (verified by checking that hovered/non-hovered
 *     markers receive different fill colors in the DrawCommand tree).
 */

type DrawCommand = {
  kind: string;
  fill?: { paint?: { color?: string } };
  stroke?: { paint: { color: string } };
  children?: DrawCommand[];
  alpha?: number;
  transform?: unknown;
};

function collectFills(cmds: DrawCommand[]): string[] {
  const fills: string[] = [];
  for (const cmd of cmds) {
    if (cmd.fill?.paint?.color) fills.push(cmd.fill.paint.color);
    if (cmd.children) fills.push(...collectFills(cmd.children));
  }
  return fills;
}

function at(worldX: number, worldY: number, shift = false): GesturePoint {
  return { worldX, worldY, shift, alt: false };
}

function renderTool() {
  return renderHook(() => useSeedlingMoveGesture());
}

describe('useSeedlingMoveGesture gutter-affordance overlay', () => {
  beforeEach(() => {
    useUiStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().setAppMode('nursery');
  });

  it('overlay draws nothing when no drag is in flight', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);

    const { result } = renderTool();
    const tool = result.current;
    expect(tool.overlay).toBeDefined();

    const cmds = tool.overlay.draw(undefined as never, toKitView({ x: 0, y: 0, scale: 50 }), {
      width: 800,
      height: 600,
      dpr: 1,
    });
    expect(cmds).toHaveLength(0);
  });

  it('overlay draws gutter markers when a single-seedling drag is active', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);
    // Sow a seedling so we have something to drag.
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'tomato');
    const seedling = useGardenStore.getState().garden.nursery.seedlings[0];

    const { result } = renderTool();
    const tool = result.current;

    // Simulate drag-start by driving onDown / onStart at the seedling's center.
    const off = trayInteriorOffsetIn(tray);
    const cellCx = off.x + 0.5 * tray.cellPitchIn;
    const cellCy = off.y + 0.5 * tray.cellPitchIn;

    void tool.gesture.start(at(cellCx, cellCy));
    const scratch = tool.scratchRef.current;

    // Sanity: scratch reflects an active single-seedling drag.
    expect(scratch.active).toBe(true);
    expect(scratch.isGroup).toBe(false);
    expect(scratch.draggedId).toBe(seedling.id);

    const cmds = tool.overlay.draw(undefined as never, toKitView({ x: 0, y: 0, scale: 50 }), {
      width: 800,
      height: 600,
      dpr: 1,
    });
    const fills = collectFills(cmds as DrawCommand[]);
    // Markers were drawn — at least one fill with the base marker color.
    expect(fills.some((f) => f === '#d4a55a')).toBe(true);
    // No marker is hovered yet → no hover-fill color emitted.
    expect(fills.some((f) => f === '#ffd27a')).toBe(false);
  });

  it('hovered marker uses hover fill when scratch.affordance points at it', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'tomato');

    const { result } = renderTool();
    const tool = result.current;

    const off = trayInteriorOffsetIn(tray);
    const cellCx = off.x + 0.5 * tray.cellPitchIn;
    const cellCy = off.y + 0.5 * tray.cellPitchIn;

    const handle = tool.gesture.start(at(cellCx, cellCy));
    const scratch = tool.scratchRef.current;

    // Drive onMove into the row-0 gutter region to set scratch.affordance.
    const targets = getTrayDropTargets(tray);
    const rowTarget = targets.find((t) => t.meta.kind === 'row' && t.meta.row === 0);
    expect(rowTarget).toBeDefined();
    const rb = rowTarget!.hitBounds!;
    const inGutterX = rb.x + rb.width / 2;
    const inGutterY = rb.y + rb.height / 2;
    // Sanity-check the hit-tester agrees we're inside.
    expect(hitTrayDropTarget(targets, { x: inGutterX, y: inGutterY })?.meta.kind).toBe('row');

    handle?.move(at(inGutterX, inGutterY));
    expect(scratch.affordance?.kind).toBe('row');

    const cmds = tool.overlay.draw(undefined as never, toKitView({ x: 0, y: 0, scale: 50 }), {
      width: 800,
      height: 600,
      dpr: 1,
    });
    const fills = collectFills(cmds as DrawCommand[]);
    // Both base and hover colors were emitted (row marker hovered, others not).
    expect(fills).toContain('#d4a55a');
    expect(fills).toContain('#ffd27a');
  });

  it('a seedling dragged to a gutter fills with its own plan entry, in one undo step', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'tomato', { planEntryId: 'e1' });
    const [{ id }] = useGardenStore.getState().garden.nursery.seedlings;

    const off = trayInteriorOffsetIn(tray);
    const half = tray.cellPitchIn / 2;
    const handle = renderTool().result.current.gesture.start(at(off.x + half, off.y + half));
    // The second row, which the seedling isn't in.
    const row = getTrayDropTargets(tray).filter((t) => t.meta.kind === 'row')[1].pose;
    handle?.move(at(row.x, row.y));
    handle?.end(at(row.x, row.y));

    const { seedlings, trays } = useGardenStore.getState().garden.nursery;
    expect(seedlings.map((s) => [s.row, s.planEntryId])).toEqual([1, 1, 1].map((r) => [r, 'e1']));
    expect(trays[0].slots.map((s) => s.state === 'sown')).toEqual(
      [0, 0, 0, 1, 1, 1].map((sown) => sown === 1),
    );

    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.nursery.seedlings.map((s) => s.id)).toEqual([id]);
  });

  it('overlay does not draw markers during a multi-seedling (group) drag', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'tomato');
    useGardenStore.getState().sowCell(tray.id, 0, 1, 'tomato');
    const ss = useGardenStore.getState().garden.nursery;
    useUiStore.getState().setSelection(ss.seedlings.map((s) => s.id));

    const { result } = renderTool();
    const tool = result.current;
    const off = trayInteriorOffsetIn(tray);
    const cellCx = off.x + 0.5 * tray.cellPitchIn;
    const cellCy = off.y + 0.5 * tray.cellPitchIn;

    void tool.gesture.start(at(cellCx, cellCy));
    const scratch = tool.scratchRef.current;
    expect(scratch.isGroup).toBe(true);
    expect(scratch.active).toBe(true);

    const cmds = tool.overlay.draw(undefined as never, toKitView({ x: 0, y: 0, scale: 50 }), {
      width: 800,
      height: 600,
      dpr: 1,
    });
    const fills = collectFills(cmds as DrawCommand[]);
    // Group drags suppress the gutter overlay (single-seedling-only feature).
    expect(fills.some((f) => f === '#d4a55a')).toBe(false);
    expect(fills.some((f) => f === '#ffd27a')).toBe(false);
  });

  it('cross-tray drag: drop on tray B moves seedling from tray A in one undo step', () => {
    // Two trays — second tray's world origin is non-zero (column-major
    // auto-flow lays it below tray A).
    const a = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'A' });
    const b = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'B' });
    useGardenStore.getState().addTray(a);
    useGardenStore.getState().addTray(b);
    useUiStore.getState().setCurrentTrayId(a.id);
    useGardenStore.getState().sowCell(a.id, 0, 0, 'tomato');
    const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;
    const ss0 = useGardenStore.getState().garden.nursery;
    // World origin for tray B (use the same fn the tool uses).
    const trayBOrigin = (() => {
      // Recompute via the adapter export — column-major auto-flow.
      // Tray A is at (0,0); B sits below it.
      return { x: 0, y: a.heightIn + /* gutter */ 2 };
    })();
    void ss0;

    const { result } = renderTool();
    const tool = result.current;

    // Press on the seedling (tray A cell 0,0).
    const offA = trayInteriorOffsetIn(a);
    const cellA = { x: offA.x + 0.5 * a.cellPitchIn, y: offA.y + 0.5 * a.cellPitchIn };
    const handle = tool.gesture.start(at(cellA.x, cellA.y));
    const scratch = tool.scratchRef.current;
    expect(scratch.active).toBe(true);
    expect(scratch.isGroup).toBe(false);

    // Drop on tray B cell (1, 1).
    const offB = trayInteriorOffsetIn(b);
    const dropX = trayBOrigin.x + offB.x + 1.5 * b.cellPitchIn;
    const dropY = trayBOrigin.y + offB.y + 1.5 * b.cellPitchIn;
    handle?.end(at(dropX, dropY));

    // Seedling now lives in tray B.
    const ss = useGardenStore.getState().garden.nursery;
    const trayB = ss.trays.find((t) => t.id === b.id)!;
    expect(trayB.slots[1 * trayB.cols + 1].seedlingId).toBe(sId);
    const moved = ss.seedlings.find((s) => s.id === sId)!;
    expect(moved.trayId).toBe(b.id);
    expect(moved.row).toBe(1);
    expect(moved.col).toBe(1);

    // Single undo restores.
    useGardenStore.getState().undo();
    const ss2 = useGardenStore.getState().garden.nursery;
    expect(ss2.seedlings.find((s) => s.id === sId)!.trayId).toBe(a.id);
  });

  it('cross-tray drag onto an occupied dest cell is rejected (no state change)', () => {
    const a = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'A' });
    const b = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'B' });
    useGardenStore.getState().addTray(a);
    useGardenStore.getState().addTray(b);
    useUiStore.getState().setCurrentTrayId(a.id);
    useGardenStore.getState().sowCell(a.id, 0, 0, 'tomato');
    useGardenStore.getState().sowCell(b.id, 1, 1, 'tomato'); // occupies dest

    const ssBefore = useGardenStore.getState().garden.nursery;

    const { result } = renderTool();
    const tool = result.current;

    const offA = trayInteriorOffsetIn(a);
    const cellA = { x: offA.x + 0.5 * a.cellPitchIn, y: offA.y + 0.5 * a.cellPitchIn };
    const handle = tool.gesture.start(at(cellA.x, cellA.y));

    // Tray B at (0, a.heightIn + 2) per column-major auto-flow.
    const trayBOrigin = { x: 0, y: a.heightIn + 2 };
    const offB = trayInteriorOffsetIn(b);
    const dropX = trayBOrigin.x + offB.x + 1.5 * b.cellPitchIn;
    const dropY = trayBOrigin.y + offB.y + 1.5 * b.cellPitchIn;
    handle?.end(at(dropX, dropY));

    // Source seedling unchanged.
    const ssAfter = useGardenStore.getState().garden.nursery;
    const aSeedling = ssAfter.seedlings.find((s) => s.trayId === a.id);
    expect(aSeedling).toBeDefined();
    expect(aSeedling!.row).toBe(0);
    expect(aSeedling!.col).toBe(0);
    void ssBefore;
  });

  it('within-tray drag still flows through moveSeedling (regression)', () => {
    const a = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'A' });
    useGardenStore.getState().addTray(a);
    useUiStore.getState().setCurrentTrayId(a.id);
    useGardenStore.getState().sowCell(a.id, 0, 0, 'tomato');
    const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;

    const { result } = renderTool();
    const tool = result.current;
    const off = trayInteriorOffsetIn(a);
    const handle = tool.gesture.start(at(off.x + 0.5 * a.cellPitchIn, off.y + 0.5 * a.cellPitchIn));

    handle?.end(at(off.x + 2.5 * a.cellPitchIn, off.y + 1.5 * a.cellPitchIn));

    const trayA = useGardenStore.getState().garden.nursery.trays[0];
    expect(trayA.slots[1 * trayA.cols + 2].seedlingId).toBe(sId);
    expect(trayA.slots[0].state).toBe('empty');
  });

  it('overlay draws when a palette drag is active even without a seedling drag', () => {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);

    const { result } = renderTool();
    const tool = result.current;

    // Arm a palette drag — overlay's secondary trigger.
    useUiStore.getState().setSeedDragCultivarId('tomato');

    const cmds = tool.overlay.draw(undefined as never, toKitView({ x: 0, y: 0, scale: 50 }), {
      width: 800,
      height: 600,
      dpr: 1,
    });
    const fills = collectFills(cmds as DrawCommand[]);
    expect(fills.some((f) => f === '#d4a55a')).toBe(true);
  });
});
