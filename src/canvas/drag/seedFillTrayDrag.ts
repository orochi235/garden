import type { PaletteEntry } from '../../components/palette/paletteData';
import { getCultivar } from '../../model/cultivars';
import { type Tray, trayInteriorOffsetIn } from '../../model/nursery';
import { cultivarHasTrayWarning, SEEDLING_WARNING_COLOR } from '../../model/seedlingWarnings';
import { useGardenStore } from '../../store/gardenStore';
import { linkFor } from '../../store/planTargets';
import { useUiStore } from '../../store/uiStore';
import { trayWorldOrigin } from '../adapters/nurseryScene';
import {
  getTrayDropTargets,
  hitTrayDropTarget,
  type TrayDropMeta,
} from '../layouts/trayDropTargets';
import { plantDrawCommands } from '../plantRenderers';
import { circlePolygon, type DrawCommand } from '../util/weaselLocal';
import type { Drag, DragPointerSample, DragViewport } from './putativeDrag';

/**
 * Palette → nursery tray drag (sow cell / fill row / fill column / fill tray).
 *
 * Owns its own preview rendering via `renderPreview` — the framework's
 * `dragPreviewLayer` calls into it inside a `viewToMat3(view)` group, so the
 * commands returned here are in world coords.
 */
export type SeedFillInput = {
  cultivarId: string;
  planEntryId?: string;
  world: { x: number; y: number } | null;
  shift: boolean;
};

interface SeedFillBase {
  trayId: string;
  cultivarId: string;
  planEntryId?: string;
  replace?: boolean;
}

export type SeedFillPutative = SeedFillBase &
  (
    | { scope: 'all' }
    | { scope: 'row'; index: number }
    | { scope: 'col'; index: number }
    | { scope: 'cell'; row: number; col: number }
  );

export const SEED_FILL_TRAY_DRAG_KIND = 'seed-fill-tray';

export function createSeedFillTrayDrag(opts: {
  getEntry: () => Pick<PaletteEntry, 'id' | 'planEntryId'> | null;
}): Drag<SeedFillInput, SeedFillPutative> {
  return {
    kind: SEED_FILL_TRAY_DRAG_KIND,

    read(sample: DragPointerSample, viewport: DragViewport): SeedFillInput {
      const entry = opts.getEntry();
      if (!entry) {
        return { cultivarId: '', world: null, shift: sample.modifiers.shift };
      }
      const world = clientToWorld(sample, viewport);
      return {
        cultivarId: entry.id,
        planEntryId: entry.planEntryId,
        world,
        shift: sample.modifiers.shift,
      };
    },

    compute(input: SeedFillInput): SeedFillPutative | null {
      if (!input.cultivarId || !input.world) return null;
      const tray = pickTrayAtWorld(input.world);
      if (!tray) return null;
      const local = worldToTrayLocal(input.world, tray);
      const replace = input.shift;
      const hit = hitTrayDropTarget(getTrayDropTargets(tray), local);
      if (!hit) return null;
      const { meta } = hit;
      const isSown =
        meta.kind === 'cell' && tray.slots[meta.row * tray.cols + meta.col].state === 'sown';
      if (isSown && !replace) return null;
      const { cultivarId, planEntryId } = input;
      return seedFill({ trayId: tray.id, cultivarId, planEntryId, replace }, meta);
    },

    renderPreview(
      putative: SeedFillPutative,
      view: { x: number; y: number; scale: number },
    ): DrawCommand[] {
      const ss = useGardenStore.getState().garden.nursery;
      const tray = ss.trays.find((t) => t.id === putative.trayId);
      if (!tray) return [];
      const cultivar = getCultivar(putative.cultivarId);
      if (!cultivar) return [];
      const showWarnings = useUiStore.getState().showSeedlingWarnings;
      const cells = fillPreviewCellCommands(tray, putative, showWarnings, view);
      if (cells.length === 0) return [];
      const o = trayWorldOrigin(tray, ss);
      return [
        {
          kind: 'group',
          transform: translateMat3(o.x, o.y),
          children: [{ kind: 'group', alpha: 0.4, children: cells }],
        },
      ];
    },

    commit: commitSeedFill,
  };
}

/** What filling a tray from one of its targets would sow. */
export function seedFill(base: SeedFillBase, target: TrayDropMeta): SeedFillPutative {
  switch (target.kind) {
    case 'all':
      return { ...base, scope: 'all' };
    case 'row':
      return { ...base, scope: 'row', index: target.row };
    case 'col':
      return { ...base, scope: 'col', index: target.col };
    case 'cell':
      return { ...base, scope: 'cell', row: target.row, col: target.col };
  }
}

/** Sows a fill, linking each seedling to the plan entry given or the only one it could be. */
export function commitSeedFill(putative: SeedFillPutative): void {
  const { trayId, cultivarId, planEntryId, replace = false } = putative;
  const gs = useGardenStore.getState();
  const opts = { replace, planEntryId: linkFor(cultivarId, { inTray: true, planEntryId }) };
  switch (putative.scope) {
    case 'all':
      gs.fillTray(trayId, cultivarId, opts);
      break;
    case 'row':
      gs.fillRow(trayId, putative.index, cultivarId, opts);
      break;
    case 'col':
      gs.fillColumn(trayId, putative.index, cultivarId, opts);
      break;
    case 'cell':
      gs.sowCell(trayId, putative.row, putative.col, cultivarId, opts);
      break;
  }
}

function clientToWorld(
  sample: DragPointerSample,
  viewport: DragViewport,
): { x: number; y: number } | null {
  const rect = viewport.container.getBoundingClientRect();
  const view = viewport.view;
  if (!view?.scale) return null;
  return {
    x: (sample.clientX - rect.left) / view.scale + view.x,
    y: (sample.clientY - rect.top) / view.scale + view.y,
  };
}

function pickTrayAtWorld(world: { x: number; y: number }): Tray | null {
  const ss = useGardenStore.getState().garden.nursery;
  for (const t of ss.trays) {
    const o = trayWorldOrigin(t, ss);
    if (
      world.x >= o.x &&
      world.y >= o.y &&
      world.x < o.x + t.widthIn &&
      world.y < o.y + t.heightIn
    ) {
      return t;
    }
  }
  // Fallback: current tray (so a sloppy off-tray drop still fills the active tray).
  const currentTrayId = useUiStore.getState().currentTrayId;
  return ss.trays.find((t) => t.id === currentTrayId) ?? null;
}

/** A point in the tray view, in inches from the tray's own corner, as its drop targets are. */
export function worldToTrayLocal(
  world: { x: number; y: number },
  tray: Tray,
): { x: number; y: number } {
  const ss = useGardenStore.getState().garden.nursery;
  const o = trayWorldOrigin(tray, ss);
  return { x: world.x - o.x, y: world.y - o.y };
}

function fillPreviewCellCommands(
  tray: Tray,
  preview: SeedFillPutative,
  showWarnings: boolean,
  view: { x: number; y: number; scale: number },
): DrawCommand[] {
  const p = tray.cellPitchIn;
  const off = trayInteriorOffsetIn(tray);
  const radius = (p * 0.85) / 2;
  const previewWarn = showWarnings && cultivarHasTrayWarning(preview.cultivarId, tray);

  const cmds: DrawCommand[] = [];
  for (let r = 0; r < tray.rows; r++) {
    for (let c = 0; c < tray.cols; c++) {
      if (preview.scope === 'row' && r !== preview.index) continue;
      if (preview.scope === 'col' && c !== preview.index) continue;
      if (preview.scope === 'cell' && (r !== preview.row || c !== preview.col)) continue;
      const slot = tray.slots[r * tray.cols + c];
      if (slot.state === 'sown' && !preview.replace) continue;
      const cx = off.x + c * p + p / 2;
      const cy = off.y + r * p + p / 2;
      const cultivar = getCultivar(preview.cultivarId);
      const color = cultivar?.color ?? '#4A7C59';
      const iconBgColor = cultivar?.iconBgColor ?? null;
      const glyph = plantDrawCommands(preview.cultivarId, 0, 0, radius, color, iconBgColor);
      cmds.push({
        kind: 'group',
        transform: translateMat3(cx, cy),
        children: glyph,
      });
      if (previewWarn) {
        const strokePx = 1.5 / Math.max(0.0001, view.scale);
        const padPx = 2 / Math.max(0.0001, view.scale);
        cmds.push({
          kind: 'path',
          path: circlePolygon(cx, cy, radius + padPx),
          stroke: { paint: { color: SEEDLING_WARNING_COLOR }, width: strokePx },
        });
      }
    }
  }
  return cmds;
}

/** Column-major 3×3 translation matrix. */
function translateMat3(tx: number, ty: number): Float32Array {
  return new Float32Array([1, 0, 0, 0, 1, 0, tx, ty, 1]);
}
