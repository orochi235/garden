import { type Dims, PathBuilder, type RenderLayer, rectPath, type View } from '@weasel-js/core';
import { measureTextBounds } from '@weasel-js/text';
import { computeOccupancy, type OccupancyPlant, resolveFootprint } from '../../model/cellOccupancy';
import { computeContainerOverlay } from '../../model/containerOverlay';
import { getCultivar } from '../../model/cultivars';
import type { GroundTime } from '../../model/groundTime';
import { getSpecies } from '../../model/species';
import type { Planting, Structure, Zone } from '../../model/types';
import { getPlantableBounds } from '../../model/types';
import { groundView } from '../../store/groundView';
import { plantingWorldPose } from '../../utils/plantingPose';
import { plantDrawCommands } from '../plantRenderers';
import { circlePolygon, type DrawCommand, labelCommand, viewToMat3 } from '../util/weaselLocal';
import type { GetUi, LayerDescriptor } from './worldLayerData';
import { descriptorById } from './worldLayerData';

/**
 * Single source of truth for planting/container-layer metadata. Order = draw
 * order. Factory pulls label/alwaysOn/defaultVisible by id; the panel
 * imports the array for the "Plantings" group.
 */
/**
 * Planting glyph BODY rendering (the icon/footprint, clipped to the container
 * soil) and the selection-flash ring now live in the kit scene slot
 * (`createGardenDrawOne`), so the old `planting-icons` and `planting-highlights`
 * sub-layers were removed here. Every other overlay (container slot dots,
 * spacing conflicts, spacing rings, measurements, labels, container walls)
 * stays as a custom-keyed layer.
 */
export const PLANTING_LAYER_DESCRIPTORS: readonly LayerDescriptor[] = [
  { id: 'container-overlays', label: 'Container overlays' },
  { id: 'planting-conflicts', label: 'Spacing conflicts' },
  { id: 'planting-spacing', label: 'Plant spacing' },
  { id: 'planting-measurements', label: 'Plant measurements', defaultVisible: false },
  { id: 'planting-labels', label: 'Plant labels' },
  { id: 'container-walls', label: 'Container walls' },
];

interface RenderedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PlantingParent {
  x: number;
  y: number;
  width: number;
  length: number;
  shape?: string;
  layout: import('../../model/layout').Layout | null;
  wallThicknessFt?: number;
}

function px(view: View, p: number): number {
  return p / Math.max(0.0001, view.scale.x);
}

function rectsOverlap(a: RenderedRect, b: RenderedRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

interface ParentLookup {
  parentMap: Map<string, PlantingParent>;
  plantingsByParent: Map<string, Planting[]>;
}

function buildParentLookup(
  plantings: Planting[],
  zones: Zone[],
  structures: Structure[],
): ParentLookup {
  const parentMap = new Map<string, PlantingParent>();
  for (const z of zones) parentMap.set(z.id, z as PlantingParent);
  for (const s of structures) {
    if (s.container) parentMap.set(s.id, s as PlantingParent);
  }

  const plantingsByParent = new Map<string, Planting[]>();
  for (const p of plantings) {
    const group = plantingsByParent.get(p.parentId) ?? [];
    group.push(p);
    plantingsByParent.set(p.parentId, group);
  }
  return { parentMap, plantingsByParent };
}

/** Whether a plant is drawn as large as its bed: one laid out for a single plant, that it has to itself. */
const fillsItsBed = (p: Planting, parent: PlantingParent) =>
  parent.layout?.type === 'single' && groundView().isAlone(p);

function plantingRadius(p: Planting, parent: PlantingParent, plantIconScale: number): number {
  const cultivar = getCultivar(p.cultivarId);
  const footprint = cultivar?.footprintFt ?? 0.5;
  const isSingleFill = fillsItsBed(p, parent);
  return isSingleFill
    ? (Math.min(parent.width, parent.length) / 2) * plantIconScale
    : (footprint / 2) * plantIconScale;
}

export function createPlantingLayers(
  getPlantings: () => Planting[],
  getZones: () => Zone[],
  getStructures: () => Structure[],
  getUi: GetUi,
): RenderLayer<unknown>[] {
  const meta = descriptorById(PLANTING_LAYER_DESCRIPTORS);
  return [
    {
      ...meta['container-overlays'],
      space: 'screen' as const,
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const plantings = getPlantings();
        const zones = getZones();
        const structures = getStructures();
        const { parentMap } = buildParentLookup(plantings, zones, structures);

        const occupied = new Map<string, Set<string>>();
        for (const p of plantings) {
          let set = occupied.get(p.parentId);
          if (!set) {
            set = new Set();
            occupied.set(p.parentId, set);
          }
          set.add(`${p.x},${p.y}`);
        }

        const containers: { id: string; parent: PlantingParent }[] = [];
        for (const s of structures) {
          const parent = parentMap.get(s.id);
          if (parent) containers.push({ id: s.id, parent });
        }
        for (const z of zones) {
          const parent = parentMap.get(z.id);
          if (parent) containers.push({ id: z.id, parent });
        }

        const children: DrawCommand[] = [];
        for (const { id, parent } of containers) {
          if (!parent.layout) continue;
          const bounds = getPlantableBounds(parent);
          const occSet = occupied.get(id) ?? new Set<string>();
          const overlay = computeContainerOverlay(parent.layout, bounds, { occupiedSlots: occSet });

          for (const item of overlay.items) {
            if (item.type === 'slot-dot') {
              const r = px(view, 3);
              const color = item.occupied ? 'rgba(255,255,255,0.1)' : 'rgba(127,176,105,0.4)';
              children.push({
                kind: 'path',
                path: circlePolygon(item.x, item.y, r),
                fill: { paint: { color } },
              });
            } else if (item.type === 'highlight-slot') {
              const r = Math.max(px(view, 3), item.radiusFt / 2);
              children.push({
                kind: 'path',
                path: circlePolygon(item.x, item.y, r),
                stroke: {
                  paint: { color: 'rgba(127,176,105,0.8)' },
                  width: px(view, 2),
                },
              });
            } else if (item.type === 'grid-line') {
              const path = new PathBuilder()
                .moveTo(item.x1, item.y1)
                .lineTo(item.x2, item.y2)
                .build();
              children.push({
                kind: 'path',
                path,
                stroke: { paint: { color: 'rgba(0,0,0,0.18)' }, width: px(view, 1) },
              });
            }
          }
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },

    {
      ...meta['planting-conflicts'],
      space: 'screen' as const,
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const ui = getUi();
        const plantings = getPlantings();
        const zones = getZones();
        const structures = getStructures();
        const { parentMap, plantingsByParent } = buildParentLookup(plantings, zones, structures);

        const { times, hidden } = groundView();
        const draggedPlants = ui.getDraggedPlants?.() ?? [];
        const dragging = new Set(draggedPlants.map((p) => p.id));

        const children: DrawCommand[] = [];
        // Include any container that hosts plantings, OR one that a plant is
        // being dragged over (so its conflicts show up even when the container
        // has no real plantings yet).
        const parentIds = new Set([
          ...plantingsByParent.keys(),
          ...draggedPlants.map((p) => p.parentId),
        ]);

        for (const parentId of parentIds) {
          const parent = parentMap.get(parentId);
          if (parent?.layout?.type !== 'cell-grid') continue;
          const bounds = getPlantableBounds(parent);
          const cellSize = parent.layout.cellSizeFt;
          const footprintOf = (
            p: Pick<Planting, 'cultivarId' | 'x' | 'y'>,
            time?: GroundTime,
          ): OccupancyPlant[] => {
            const footprint = resolveFootprint(p, parent.x, parent.y);
            return footprint ? [{ ...footprint, time }] : [];
          };
          const conflictsOf = (competing: OccupancyPlant[]) =>
            computeOccupancy({ bounds, cellSizeFt: cellSize, plantings: competing });

          const group = plantingsByParent.get(parentId) ?? [];
          const dragged = draggedPlants
            .filter((p) => p.parentId === parentId)
            .flatMap((p) => footprintOf(p, p.time));
          const { validCells, footprintConflict, spacingConflict } = conflictsOf([
            ...group
              .filter((p) => !dragging.has(p.id))
              .flatMap((p) => footprintOf(p, times.get(p.id))),
            ...dragged,
          ]);
          // Plants out of sight count only against what is dragged, and are shown where they do.
          const faint: DrawCommand[] = [];
          for (const p of dragged.length > 0 ? hidden : []) {
            if (p.parentId !== parentId || dragging.has(p.id)) continue;
            const [footprint] = footprintOf(p, times.get(p.id));
            if (!footprint) continue;
            let isInTheWay = false;
            for (const d of dragged) {
              const reach = d.rSpacing + footprint.rSpacing;
              if (Math.hypot(d.x - footprint.x, d.y - footprint.y) > reach) continue;
              const conflicts = conflictsOf([d, footprint]);
              for (const k of conflicts.footprintConflict) footprintConflict.add(k);
              for (const k of conflicts.spacingConflict) spacingConflict.add(k);
              isInTheWay ||= conflicts.footprintConflict.size + conflicts.spacingConflict.size > 0;
            }
            if (isInTheWay) {
              const radius = plantingRadius(p, parent, ui.plantIconScale);
              const { color = '#4A7C59', iconBgColor } = getCultivar(p.cultivarId) ?? {};
              faint.push({
                kind: 'group',
                alpha: 0.35,
                children: plantDrawCommands(
                  p.cultivarId,
                  footprint.x,
                  footprint.y,
                  radius,
                  color,
                  ui.showFootprintCircles ? iconBgColor : 'transparent',
                ),
              });
            }
          }
          const cellByKey = new Map(validCells.map((c) => [`${c.col},${c.row}`, c]));
          children.push(...faint);
          // Yellow first, red on top so overlapping cells appear red.
          for (const k of spacingConflict) {
            const c = cellByKey.get(k);
            if (!c) continue;
            children.push({
              kind: 'path',
              path: rectPath(c.x - cellSize / 2, c.y - cellSize / 2, cellSize, cellSize),
              fill: { paint: { color: 'rgba(255, 215, 0, 0.35)' } },
            });
          }
          for (const k of footprintConflict) {
            const c = cellByKey.get(k);
            if (!c) continue;
            children.push({
              kind: 'path',
              path: rectPath(c.x - cellSize / 2, c.y - cellSize / 2, cellSize, cellSize),
              fill: { paint: { color: 'rgba(220, 50, 50, 0.5)' } },
            });
          }
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },

    {
      ...meta['planting-spacing'],
      space: 'screen' as const,
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const data = getUi();
        const plantings = getPlantings();
        const zones = getZones();
        const structures = getStructures();
        const { parentMap, plantingsByParent } = buildParentLookup(plantings, zones, structures);

        const children: DrawCommand[] = [];
        for (const [parentId, group] of plantingsByParent) {
          const parent = parentMap.get(parentId);
          if (!parent) continue;

          for (const p of group) {
            const cultivar = getCultivar(p.cultivarId);
            const spacing = cultivar?.spacingFt ?? 0.5;
            if (fillsItsBed(p, parent)) continue;
            const { x: wx, y: wy } = plantingWorldPose({ structures, zones }, p);
            const spacingHalf = (spacing / 2) * data.plantIconScale;

            const path =
              parent.shape === 'circle'
                ? circlePolygon(wx, wy, spacingHalf)
                : rectPath(wx - spacingHalf, wy - spacingHalf, spacingHalf * 2, spacingHalf * 2);
            children.push({
              kind: 'path',
              path,
              stroke: {
                paint: { color: 'rgba(255, 255, 255, 0.3)' },
                width: px(view, 1),
                dash: [px(view, 4), px(view, 3)],
              },
            });
          }
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },

    {
      ...meta['planting-measurements'],
      space: 'screen' as const,
      // Flagged: text commands require registerFont() wired at app boot.
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const data = getUi();
        const plantings = getPlantings();
        const zones = getZones();
        const structures = getStructures();
        const { parentMap, plantingsByParent } = buildParentLookup(plantings, zones, structures);

        const fontPx = 9 / Math.max(0.0001, view.scale.x);
        const children: DrawCommand[] = [];
        for (const [, group] of plantingsByParent) {
          const parent = parentMap.get(group[0]?.parentId ?? '');
          if (!parent) continue;
          for (const p of group) {
            const cultivar = getCultivar(p.cultivarId);
            if (!cultivar) continue;
            const footprint = cultivar.footprintFt ?? 0.5;
            const spacing = cultivar.spacingFt ?? 0.5;
            if (fillsItsBed(p, parent)) continue;
            const { x: wx, y: wy } = plantingWorldPose({ structures, zones }, p);
            const radius = Math.max(px(view, 3), (footprint / 2) * data.plantIconScale);
            const labelX = wx + radius + px(view, 3);
            children.push(
              labelCommand(labelX, wy - px(view, 2), `${footprint.toFixed(1)}ft`, {
                fontSize: fontPx,
                align: 'left',
                fill: { paint: { color: 'rgba(255, 255, 255, 0.7)' } },
              }),
            );
            children.push(
              labelCommand(labelX, wy + px(view, 8), `${spacing.toFixed(1)}ft`, {
                fontSize: fontPx,
                align: 'left',
                fill: { paint: { color: 'rgba(255, 255, 200, 0.5)' } },
              }),
            );
          }
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },

    {
      ...meta['planting-labels'],
      space: 'screen' as const,
      // Flagged: text commands require registerFont() wired at app boot.
      // NOTE(concern): Markdown label rendering (bold species name + italic variety)
      // previously used createMarkdownRenderer(ctx,...) which requires a canvas
      // context. Here we fall back to a plain text command with species+variety
      // concatenated. Full markdown rendering will need a DrawCommand-compatible
      // markdown renderer.
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const data = getUi();
        if (data.labelMode === 'none') return [];
        const plantings = getPlantings();
        const zones = getZones();
        const structures = getStructures();
        const { parentMap, plantingsByParent } = buildParentLookup(plantings, zones, structures);

        const fontPx = data.labelFontSize / Math.max(0.0001, view.scale.x);

        const labelOccluders: RenderedRect[] = [];
        const candidates: { text: string; rect: RenderedRect; selected: boolean }[] = [];

        for (const [, group] of plantingsByParent) {
          const parent = parentMap.get(group[0]?.parentId ?? '');
          if (!parent) continue;
          for (const p of group) {
            const cultivar = getCultivar(p.cultivarId);
            if (!cultivar) continue;
            const { x: wx, y: wy } = plantingWorldPose({ structures, zones }, p);
            const radius = Math.max(px(view, 3), plantingRadius(p, parent, data.plantIconScale));
            const isSelected = data.selectedIds.includes(p.id);
            const showThis =
              data.labelMode === 'all' ||
              data.labelMode === 'active-layer' ||
              (data.labelMode === 'selection' && isSelected) ||
              data.getHighlight(p.id) > 0;
            if (!showThis) continue;

            const species = getSpecies(cultivar.speciesId);
            const speciesName = species?.name ?? cultivar.name;
            const variety = cultivar.variety;
            const text = variety ? `${speciesName} (${variety})` : speciesName;
            // Measure via the MSDF atlas so the pill fits the rendered glyphs
            // exactly (matches `textCommand`); + 2×padX horizontal padding.
            const padX = px(view, 4);
            const approxW = measureTextBounds(text, { fontSize: fontPx }).width + padX * 2;
            const labelY = wy + radius + px(view, 8);
            candidates.push({
              text,
              rect: { x: wx - approxW / 2, y: labelY, w: approxW, h: fontPx },
              selected: isSelected,
            });
          }
        }

        const children: DrawCommand[] = [];
        for (const label of candidates) {
          if (!label.selected) {
            const overlaps = labelOccluders.some((r) => rectsOverlap(label.rect, r));
            if (overlaps) continue;
          }
          const padY = px(view, 2);
          const padX = px(view, 4);
          children.push({
            kind: 'path',
            path: rectPath(
              label.rect.x - padX,
              label.rect.y - padY,
              label.rect.w + padX * 2,
              label.rect.h + padY * 2,
            ),
            fill: { paint: { color: 'rgba(0, 0, 0, 0.6)' } },
          });
          children.push(
            labelCommand(label.rect.x + label.rect.w / 2, label.rect.y, label.text, {
              fontSize: fontPx,
              align: 'center',
              fill: { paint: { color: '#ffffff' } },
            }),
          );
          labelOccluders.push(label.rect);
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },

    {
      ...meta['container-walls'],
      space: 'screen' as const,
      // Inner-rim stroke marking the soil/wall boundary.
      draw(_data: unknown, view: View, _dims: Dims): DrawCommand[] {
        const structures = getStructures();
        const children: DrawCommand[] = [];
        for (const s of structures) {
          if (!s.container || (s.wallThicknessFt ?? 0) <= 0) continue;
          const strokeColor = s.type === 'pot' ? '#8a3a18' : '#333333';
          const lw = px(view, 1);
          const wallWidth = s.wallThicknessFt;
          if (s.type === 'pot' || s.type === 'felt-planter') {
            const cx = s.x + s.width / 2;
            const cy = s.y + s.length / 2;
            const rOuter = Math.min(s.width, s.length) / 2;
            const rInner = rOuter - wallWidth;
            if (rInner > 0) {
              children.push({
                kind: 'path',
                path: circlePolygon(cx, cy, rInner),
                stroke: { paint: { color: strokeColor }, width: lw },
              });
            }
          } else {
            const innerW = s.width - wallWidth * 2;
            const innerH = s.length - wallWidth * 2;
            if (innerW > 0 && innerH > 0) {
              children.push({
                kind: 'path',
                path: rectPath(s.x + wallWidth, s.y + wallWidth, innerW, innerH),
                stroke: { paint: { color: strokeColor }, width: lw },
              });
            }
          }
        }
        return [{ kind: 'group', transform: viewToMat3(view), children }];
      },
    },
  ];
}
