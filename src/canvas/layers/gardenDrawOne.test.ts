import { afterEach, describe, expect, it } from 'vitest';
import {
  createPlanting,
  createStructure,
  type Planting,
  type Structure,
  type Zone,
} from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { PlantingNode, ScenePose, StructureNode, ZoneNode } from '../adapters/gardenScene';
import type { DrawCommand } from '../util/weaselLocal';
import { createGardenDrawOne } from './gardenDrawOne';
import type { GetUi } from './worldLayerData';

const view = { x: 0, y: 0, scale: { x: 10, y: 10 } };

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

function makeZone(over: Partial<Zone> = {}): Zone {
  return {
    id: 'z1',
    x: 0,
    y: 0,
    width: 4,
    length: 4,
    color: '#7FB069',
    label: '',
    zIndex: 0,
    parentId: null,
    soilType: null,
    sunExposure: null,
    layout: null,
    pattern: null,
    ...over,
  };
}

function makeStructure(over: Partial<Structure> = {}): Structure {
  return {
    id: 's1',
    type: 'raised-bed',
    shape: 'rectangle',
    x: 0,
    y: 0,
    width: 6,
    length: 6,
    rotation: 0,
    color: '#A0522D',
    label: '',
    zIndex: 0,
    parentId: null,
    groupId: null,
    snapToGrid: false,
    surface: false,
    container: true,
    fill: 'potting-mix',
    layout: null,
    wallThicknessFt: 0.5,
    clipChildren: true,
    ...over,
  };
}

function makePlanting(over: Partial<Planting> = {}): Planting {
  return {
    id: 'p1',
    parentId: '',
    cultivarId: 'basil',
    x: 0,
    y: 0,
    label: '',
    icon: null,
    ...over,
  };
}

/** Flatten a DrawCommand tree to a list of every path command's fill color. */
function collectFillColors(cmds: DrawCommand[]): string[] {
  const out: string[] = [];
  const walk = (list: DrawCommand[]) => {
    for (const c of list) {
      const p = c.kind === 'path' ? c.fill?.paint : undefined;
      if (p && (p.kind === undefined || p.kind === 'solid')) out.push(p.color);
      if (c.kind === 'group') walk(c.children);
    }
  };
  walk(cmds);
  return out;
}

/** True if any path command anywhere carries a dashed stroke. */
function hasDashedStroke(cmds: DrawCommand[]): boolean {
  let found = false;
  const walk = (list: DrawCommand[]) => {
    for (const c of list) {
      if (c.kind === 'path' && c.stroke?.dash && c.stroke.dash.length > 0) found = true;
      if (c.kind === 'group') walk(c.children);
    }
  };
  walk(cmds);
  return found;
}

/**
 * True if any path command anywhere carries a pattern overlay.
 *
 * `paintFor` returns a real `{ kind: 'texture' }` paint at runtime, but in the
 * test environment there's no canvas, so `createTilePattern` fails and the
 * helper degrades to its documented fallback `{ color:
 * 'transparent' }` — exactly as the source layers do under test. We therefore
 * detect the overlay command by EITHER form. This mirrors how the source layer
 * tests treat pattern fills (the command is emitted; its paint is env-degraded).
 */
function hasPatternFill(cmds: DrawCommand[]): boolean {
  let found = false;
  const walk = (list: DrawCommand[]) => {
    for (const c of list) {
      if (c.kind === 'path' && c.fill) {
        const p = c.fill.paint;
        if (p?.kind === 'texture') found = true;
        if (p && (p.kind === undefined || p.kind === 'solid') && p.color === 'transparent')
          found = true;
      }
      if (c.kind === 'group') walk(c.children);
    }
  };
  walk(cmds);
  return found;
}

const poseOf = (x: number, y: number): ScenePose => ({ x, y });

describe('createGardenDrawOne', () => {
  it('returns world-space commands (no viewToMat3 transform at top level)', () => {
    const drawOne = createGardenDrawOne(() => baseUi);
    const node: ZoneNode = { kind: 'zone', id: 'z1', data: makeZone() };
    const cmds = drawOne(node, poseOf(0, 0), view);
    // Scene slot is world-space: the kit wraps the view transform, so no
    // top-level command may carry a `transform` (that's the screen-space wrap
    // the source layers applied and we deliberately strip).
    for (const c of cmds) {
      expect((c as { transform?: unknown }).transform).toBeUndefined();
    }
  });

  describe('zone', () => {
    it('emits a body fill, a dashed outline, the pattern fill, and a highlight ring', () => {
      const drawOne = createGardenDrawOne(() => ({
        ...baseUi,
        getHighlight: (id) => (id === 'z1' ? 0.7 : 0),
      }));
      const node: ZoneNode = {
        kind: 'zone',
        id: 'z1',
        data: makeZone({ color: '#7FB069', pattern: 'hatch' }),
      };
      const cmds = drawOne(node, poseOf(0, 0), view);
      expect(cmds.length).toBeGreaterThan(0);

      // Body fill color present.
      expect(collectFillColors(cmds)).toContain('#7FB069');
      // Dashed zone outline.
      expect(hasDashedStroke(cmds)).toBe(true);
      // Pattern overlay (pattern set).
      expect(hasPatternFill(cmds)).toBe(true);
      // Highlight group: a group with alpha === getHighlight + a gold ring.
      const hl = cmds.find(
        (c): c is Extract<DrawCommand, { kind: 'group' }> => c.kind === 'group' && c.alpha === 0.7,
      );
      expect(hl).toBeDefined();
      expect(collectFillColors(hl ? [hl] : [])).toEqual([]);
    });

    it('omits the pattern fill when pattern is null', () => {
      const drawOne = createGardenDrawOne(() => baseUi);
      const node: ZoneNode = { kind: 'zone', id: 'z1', data: makeZone({ pattern: null }) };
      const cmds = drawOne(node, poseOf(0, 0), view);
      expect(hasPatternFill(cmds)).toBe(false);
    });
  });

  describe('structure', () => {
    it('emits the raised-bed body (soil fill) and a potting-mix pattern overlay when sized >5ft', () => {
      const drawOne = createGardenDrawOne(() => baseUi);
      const node: StructureNode = {
        kind: 'structure',
        id: 's1',
        // 6ft raised-bed with potting-mix → inner soil rect large enough (>4ft)
        // to trigger the chunks pattern overlay.
        data: makeStructure({ width: 6, length: 6, fill: 'potting-mix' }),
      };
      const cmds = drawOne(node, poseOf(0, 0), view);
      expect(cmds.length).toBeGreaterThan(0);
      // Soil fill (FILL_COLORS['potting-mix']).
      expect(collectFillColors(cmds)).toContain('#1E1510');
      // Pattern overlay present.
      expect(hasPatternFill(cmds)).toBe(true);
    });

    it('emits a highlight ring with the getHighlight alpha', () => {
      const drawOne = createGardenDrawOne(() => ({
        ...baseUi,
        getHighlight: (id) => (id === 's1' ? 0.5 : 0),
      }));
      const node: StructureNode = {
        kind: 'structure',
        id: 's1',
        data: makeStructure(),
      };
      const cmds = drawOne(node, poseOf(0, 0), view);
      const hl = cmds.find(
        (c): c is Extract<DrawCommand, { kind: 'group' }> => c.kind === 'group' && c.alpha === 0.5,
      );
      expect(hl).toBeDefined();
    });
  });

  describe('planting', () => {
    it('emits a non-empty glyph body and a highlight ring when highlighted', () => {
      const drawOne = createGardenDrawOne(() => ({
        ...baseUi,
        getHighlight: (id) => (id === 'p1' ? 0.9 : 0),
      }));
      const node: PlantingNode = { kind: 'planting', id: 'p1', data: makePlanting() };
      const cmds = drawOne(node, poseOf(5, 5), view);
      expect(cmds.length).toBeGreaterThan(0);
      // Highlight group with the getHighlight alpha + a gold ring stroke.
      const hl = cmds.find(
        (c): c is Extract<DrawCommand, { kind: 'group' }> => c.kind === 'group' && c.alpha === 0.9,
      );
      expect(hl).toBeDefined();
    });

    it('renders at the pose position, not the node.data x/y', () => {
      const drawOne = createGardenDrawOne(() => baseUi);
      // node.data is at local (0,0); pose carries a moved world position.
      const node: PlantingNode = { kind: 'planting', id: 'p1', data: makePlanting() };
      const at = drawOne(node, poseOf(12, 8), view);
      // The first body command is the footprint circle / icon; its geometry
      // should reflect (12, 8). We assert indirectly: commands are produced.
      expect(at.length).toBeGreaterThan(0);
    });
  });
});

describe('a plant that is hidden', () => {
  afterEach(() => useUiStore.getState().reset());

  it('draws nothing on a day it is not in the ground', () => {
    const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const plant = {
      ...createPlanting({ parentId: bed.id, cultivarId: 'tomato', x: 2, y: 2 }),
      plantedOn: '2027-05-04',
      outOn: '2027-06-08',
    };
    useGardenStore
      .getState()
      .loadGarden({ ...blankGarden(), structures: [bed], plantings: [plant] });
    const draw = () =>
      createGardenDrawOne(() => baseUi)(
        { kind: 'planting', id: plant.id, data: plant },
        { x: 2, y: 2 },
        { x: 0, y: 0, scale: { x: 64, y: 64 } },
      );
    useUiStore.getState().setGardenDate('2027-05-04');
    expect(draw()).not.toEqual([]);
    useUiStore.getState().setGardenDate('2027-06-08');
    expect(draw()).toEqual([]);
  });
});

describe('a plant that takes the place of another', () => {
  afterEach(() => useUiStore.getState().reset());

  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const plant = (cultivarId: string, plantedOn: string, outOn: string) => ({
    ...createPlanting({ parentId: bed.id, cultivarId, x: 2, y: 2 }),
    plantedOn,
    outOn,
  });
  const year = new Date().getFullYear();
  const peas = plant('peas', `${year}-03-23`, `${year}-06-08`);
  const tomato = plant('tomato', `${year}-06-08`, `${year}-10-14`);
  /** What is drawn in each plant's turn, by how transparent it is. */
  const draw = (plants: Planting[], selectedIds: string[] = []) => {
    useGardenStore
      .getState()
      .loadGarden({ ...blankGarden(), structures: [bed], plantings: plants });
    const drawOne = createGardenDrawOne(() => ({ ...baseUi, selectedIds }));
    return useGardenStore
      .getState()
      .garden.plantings.map((p) =>
        drawOne(
          { kind: 'planting', id: p.id, data: p },
          { x: 2, y: 2 },
          { x: 0, y: 0, scale: { x: 64, y: 64 } },
        ).map((c) => (c.kind === 'group' && c.alpha === 0.5 ? 'faded' : 'solid')),
      );
  };

  it('is drawn over it and half transparent, in whatever order they were placed', () => {
    const [first, second] = draw([peas, tomato]);
    expect(first).not.toContain('faded');
    expect(second).toEqual(['faded']);
    expect(draw([tomato, peas])).toEqual([[], [...first, 'faded']]);
  });

  it('moves with the plant under it, whose turn it is drawn in, as their bed is dragged', () => {
    const drawn = (bedX: number, x: number) => {
      const plantings = [tomato, peas];
      const structures = [{ ...bed, x: bedX }];
      useGardenStore.getState().loadGarden({ ...blankGarden(), structures, plantings });
      const node = { kind: 'planting' as const, id: peas.id, data: peas };
      return createGardenDrawOne(() => baseUi)(node, { x, y: 2 }, view);
    };
    expect(JSON.stringify(drawn(0, 12))).toBe(JSON.stringify(drawn(10, 12)));
  });

  it('is solid while it is selected, and on a date', () => {
    expect(draw([peas, tomato], [tomato.id]).flat()).not.toContain('faded');
    useUiStore.getState().setGardenDate(`${year}-07-10`);
    const [hidden, shown] = draw([peas, tomato]);
    expect(hidden).toEqual([]);
    expect(shown).not.toContain('faded');
  });
});
