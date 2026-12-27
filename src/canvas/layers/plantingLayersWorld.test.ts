import { asNodeId, boundsOfPath, rectPath } from '@weasel-js/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlanting, createStructure, type Planting, type Structure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { GARDEN_PALETTE_DRAG_KIND } from '../drag/gardenPaletteDrag';
import { draggedPlants } from '../draggedPlants';
import type { DrawCommand } from '../util/weaselLocal';
import { createPlantingLayers } from './plantingLayersWorld';
import type { GetUi } from './worldLayerData';

const view = { x: 0, y: 0, scale: { x: 10, y: 10 } };
const dims = { width: 100, height: 100, dpr: 1 };
const baseUi: ReturnType<GetUi> = {
  selectedIds: [],
  labelMode: 'none',
  labelFontSize: 13,
  plantIconScale: 1,
  showFootprintCircles: true,
  getHighlight: () => 0,
  debugOverlappingLabels: false,
  dragClashIds: [],
};

describe('createPlantingLayers (world)', () => {
  it('returns the non-body overlay layers in canonical order (icons/highlights moved to the scene slot)', () => {
    const layers = createPlantingLayers(
      () => [],
      () => [],
      () => [],
      () => baseUi,
    );
    expect(layers.map((l) => l.id)).toEqual([
      'container-overlays',
      'planting-conflicts',
      'planting-spacing',
      'planting-measurements',
      'planting-labels',
      'container-walls',
    ]);
  });

  it('planting-measurements has defaultVisible=false', () => {
    const layers = createPlantingLayers(
      () => [],
      () => [],
      () => [],
      () => baseUi,
    );
    expect(layers.find((l) => l.id === 'planting-measurements')?.defaultVisible).toBe(false);
  });

  it('renders no-op cleanly with empty inputs', () => {
    const layers = createPlantingLayers(
      () => [],
      () => [],
      () => [],
      () => baseUi,
    );
    for (const layer of layers) {
      expect(() => layer.draw({}, view, dims)).not.toThrow();
    }
  });
});

type Clip = NonNullable<Extract<DrawCommand, { kind: 'group' }>['clip']>;

/** What a layer draws, each with the bounds of what it is clipped to, from the outside in. */
function withClips(
  commands: DrawCommand[],
  within: Clip[] = [],
): { kind: string; clips: Clip[] }[] {
  return commands.flatMap((c) =>
    c.kind === 'group'
      ? withClips(c.children, c.clip ? [...within, c.clip] : within)
      : [{ kind: c.kind, clips: within }],
  );
}

describe('the spacing border', () => {
  const bed = createStructure({ type: 'raised-bed', x: 10, y: 10, width: 4, length: 4 });
  const plant = createPlanting({ parentId: bed.id, cultivarId: 'tomato', x: 3.9, y: 2 });

  function clipsOf(structures: Structure[], parentId = bed.id) {
    const plantings = [{ ...plant, parentId }];
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures, plantings });
    const { garden } = useGardenStore.getState();
    const layer = createPlantingLayers(
      () => garden.plantings,
      () => garden.zones,
      () => garden.structures,
      () => baseUi,
    ).find((l) => l.id === 'planting-spacing');
    const drawn = withClips(layer!.draw({}, view, dims));
    expect(drawn).toHaveLength(1);
    return drawn[0].clips.map((clip) => boundsOfPath(clip));
  }

  it('is clipped to the bed, as the plant is', () => {
    expect(clipsOf([bed])).toEqual([rectPath(10, 10, 4, 4)]);
  });

  it('is not clipped in a bed that lets its plants out', () => {
    expect(clipsOf([{ ...bed, clipChildren: false }])).toEqual([]);
  });

  it('is clipped to what its bed stands on too', () => {
    const patio = createStructure({ type: 'patio', x: 8, y: 8, width: 5, length: 8 });
    expect(clipsOf([patio, { ...bed, parentId: patio.id }])).toEqual([
      rectPath(8, 8, 5, 8),
      rectPath(10, 10, 4, 4),
    ]);
  });
});

describe('spacing conflicts', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 1));
    usePlanStore.setState({ plans: [], currentPlanId: null });
    useUiStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  const bed = createStructure({ type: 'raised-bed', x: 10, y: 10, width: 8, length: 4 });
  const plant = (cultivarId: string, x: number, plantedOn: string, outOn?: string): Planting => ({
    ...createPlanting({ parentId: bed.id, cultivarId, x, y: 2 }),
    plantedOn,
    outOn,
  });
  const peas = plant('peas', 1.5, '2027-03-23', '2027-06-08');
  const load = (...plantings: Planting[]) =>
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], plantings });

  function marks() {
    const { garden } = useGardenStore.getState();
    const layer = createPlantingLayers(
      () => groundView().shown,
      () => garden.zones,
      () => garden.structures,
      () => ({ ...baseUi, getDraggedPlants: draggedPlants }),
    ).find((l) => l.id === 'planting-conflicts');
    const drawn = layer!.draw({}, view, dims);
    // The plants themselves stop at the edge of the bed, so a hidden one drawn faintly does too.
    const inBed = drawn.flatMap((c) => (c.kind === 'group' && c.clip ? c.children : []));
    return {
      cells: drawn.some((c) => c.kind === 'path'),
      faint: inBed.filter((c) => c.kind === 'group' && (c.alpha ?? 1) < 0.5).length,
    };
  }
  const NONE = { cells: false, faint: 0 };

  it('are marked between plants in the ground together, and not between those that follow', () => {
    load(peas, plant('tomato', 1.5, '2027-06-08'));
    expect(marks()).toEqual(NONE);
    load(peas, plant('tomato', 1.5, '2027-06-07'));
    expect(marks()).toEqual({ cells: true, faint: 0 });
    // On a day that shows only one of them, there would be nothing in the mark.
    useUiStore.getState().setGardenDate('2027-07-10');
    expect(marks()).toEqual(NONE);
  });

  it('are marked where a plant is dragged, with the hidden ones it would clash with drawn faintly', () => {
    const kale = plant('kale', 6, '2027-04-01');
    load(peas, plant('peas', 4, '2027-03-23', '2027-06-08'), kale);
    useUiStore.getState().setGardenDate('2027-07-10');
    expect(marks()).toEqual(NONE);
    const { overrides, get } = useGardenStore.getState().getScene();
    const id = asNodeId(kale.id);
    overrides.set(id, { pose: { ...get(id)!.pose, x: 1.5 } });
    overrides.commit();
    expect(marks()).toEqual({ cells: true, faint: 1 });
    // One that goes in once the peas are out doesn't clash with them.
    useGardenStore.getState().markPlanted([kale.id], '2027-06-08');
    expect(marks()).toEqual(NONE);
    overrides.clear(id);
  });

  it('are not marked with hidden plants while their whole bed is moved', () => {
    const kale = plant('kale', 1.5, '2027-04-01');
    load(peas, kale);
    useUiStore.getState().setGardenDate('2027-07-10');
    const { overrides, get } = useGardenStore.getState().getScene();
    for (const id of [bed.id, kale.id].map(asNodeId)) {
      overrides.set(id, { pose: { ...get(id)!.pose } });
    }
    overrides.commit();
    expect(marks()).toEqual(NONE);
    overrides.clearAll();
  });

  it('are marked where a crop from the palette is dragged', () => {
    load(peas);
    useUiStore.getState().setGardenDate('2027-07-10');
    const dragTo = (x: number) =>
      useUiStore.setState({
        dragPreview: {
          kind: GARDEN_PALETTE_DRAG_KIND,
          putative: { parentId: bed.id, cultivarId: 'tomato', x: bed.x + x, y: bed.y + 2 },
        },
      });
    dragTo(6);
    expect(marks()).toEqual(NONE);
    dragTo(1.5);
    expect(marks()).toEqual({ cells: true, faint: 1 });
  });
});
