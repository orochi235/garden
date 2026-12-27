import * as ops from '@weasel-js/core/ops';
import { beforeEach, describe, expect, it } from 'vitest';
import { cutSelection } from '../../actions/editing/cutSelection';
import { pairsInOnePlace } from '../../model/bedSpace';
import { createPlanting, createStructure, createZone } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { createInsertAdapter } from './insert';

describe('createInsertAdapter', () => {
  beforeEach(() => {
    useUiStore.setState({ plottingTool: null } as never);
    useGardenStore.setState((s) => ({
      garden: { ...s.garden, structures: [], zones: [] },
    }));
  });

  it('commitInsert returns null when no plottingTool active', () => {
    const a = createInsertAdapter();
    expect(a.commitInsert!({ x: 0, y: 0, width: 1, height: 1 })).toBeNull();
  });

  it('commitInsert builds a Structure when category=structures', () => {
    useUiStore.setState({
      plottingTool: { category: 'structures', type: 'bed', color: '#abc' } as never,
    } as never);
    const a = createInsertAdapter();
    const obj = a.commitInsert!({ x: 1, y: 2, width: 3, height: 4 });
    expect(obj).toMatchObject({ x: 1, y: 2, width: 3, length: 4 });
    expect((obj as { type: string }).type).toBe('bed');
    expect(typeof obj!.id).toBe('string');
  });

  it('commitInsert builds a Zone when category=zones', () => {
    useUiStore.setState({
      plottingTool: { category: 'zones', color: '#abc', pattern: null } as never,
    } as never);
    const a = createInsertAdapter();
    const obj = a.commitInsert!({ x: 1, y: 2, width: 3, height: 4 });
    expect(obj).toMatchObject({ x: 1, y: 2, width: 3, length: 4 });
  });

  it('commitInsert builds nothing on a locked layer', () => {
    useUiStore.setState({
      plottingTool: { category: 'zones', color: '#abc', pattern: null } as never,
    } as never);
    useUiStore.getState().setLayerLocked('zones', true);
    const obj = createInsertAdapter().commitInsert!({ x: 1, y: 2, width: 3, height: 4 });
    useUiStore.getState().setLayerLocked('zones', false);
    expect(obj).toBeNull();
  });

  it('applyOps checkpoints + applies InsertOp; undo restores', () => {
    useUiStore.setState({
      plottingTool: { category: 'zones', color: '#abc', pattern: null } as never,
    } as never);
    const a = createInsertAdapter();
    const obj = a.commitInsert!({ x: 0, y: 0, width: 2, height: 2 })!;
    a.applyOps!([ops.insert({ node: obj })], 'Insert');
    expect(useGardenStore.getState().garden.zones).toHaveLength(1);
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.zones).toHaveLength(0);
  });
});

describe('createInsertAdapter — snapshotSelection + commitPaste', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
  });

  it('snapshotSelection captures structures, zones, plantings matching ids', () => {
    useGardenStore.getState().addStructure({ type: 'pot', x: 0, y: 0, width: 1, length: 1 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    useGardenStore.getState().addZone({ x: 2, y: 2, width: 4, length: 4 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    const sId = useGardenStore.getState().garden.structures[0].id;
    const zId = useGardenStore.getState().garden.zones[0].id;
    const a = createInsertAdapter();
    const snap = a.snapshotSelection!([sId, zId]);
    expect(snap.items).toHaveLength(2);
  });

  it('snapshotSelection ignores ids not in garden', () => {
    const a = createInsertAdapter();
    const snap = a.snapshotSelection!(['nope']);
    expect(snap.items).toEqual([]);
  });

  it('commitPaste materializes a structure with a new id and offset coords', () => {
    useGardenStore.getState().addStructure({ type: 'pot', x: 5, y: 6, width: 1, length: 1 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    const sId = useGardenStore.getState().garden.structures[0].id;
    const a = createInsertAdapter();
    const snap = a.snapshotSelection!([sId]);
    const out = a.commitPaste!(snap, { dx: 1, dy: 2 });
    expect(out).toHaveLength(1);
    const made = out[0] as { id: string; x: number; y: number };
    expect(made.id).not.toBe(sId);
    expect(made.x).toBe(6);
    expect(made.y).toBe(8);
  });

  it('numbers the labels of drawn and pasted beds', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 2, length: 2 });
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 3, y: 0, width: 2, length: 2 });
    const ids = useGardenStore.getState().garden.structures.map((s) => s.id);
    const a = createInsertAdapter();
    const out = a.commitPaste!(a.snapshotSelection!(ids), { dx: 0, dy: 5 });
    expect(useGardenStore.getState().garden.structures.map((s) => s.label)).toEqual([
      'Raised Bed 1',
      'Raised Bed 2',
    ]);
    expect(out.map((o) => (o as { label: string }).label)).toEqual([
      'Raised Bed 3',
      'Raised Bed 4',
    ]);
  });

  it('commitPaste materializes a zone with a new id and offset coords', () => {
    useGardenStore.getState().addZone({ x: 5, y: 6, width: 4, length: 4 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    const zId = useGardenStore.getState().garden.zones[0].id;
    const a = createInsertAdapter();
    const snap = a.snapshotSelection!([zId]);
    const out = a.commitPaste!(snap, { dx: 2, dy: 3 });
    expect(out).toHaveLength(1);
    const made = out[0] as { id: string; x: number; y: number };
    expect(made.id).not.toBe(zId);
    expect(made.x).toBe(7);
    expect(made.y).toBe(9);
  });

  it('commitPaste materializes plantings (behavior change: legacy useClipboard dropped them)', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    const sId = useGardenStore.getState().garden.structures[0].id;
    // Insert a planting via direct setState (no addPlanting helper assumed).
    const planting = createPlanting({ parentId: sId, x: 1, y: 1, cultivarId: 'tomato' });
    useGardenStore.setState((s) => ({
      garden: { ...s.garden, plantings: [...s.garden.plantings, planting] },
    }));
    const a = createInsertAdapter();
    // Snapshot the planting only (parent stays in garden; clone keeps same parentId).
    const snap = a.snapshotSelection!([planting.id]);
    const out = a.commitPaste!(snap, { dx: 0.5, dy: 0.5 });
    expect(out).toHaveLength(1);
    const made = out[0] as { id: string; parentId: string; x: number; y: number };
    expect(made.id).not.toBe(planting.id);
    expect(made.parentId).toBe(sId);
    // Plantings are parent-relative; the offset still applies to local coords
    // so the paste is visible — otherwise it overlaps the original exactly.
    expect(made.x).toBe(1.5);
    expect(made.y).toBe(1.5);
  });

  it('getPasteOffset defaults to one grid cell down-right', () => {
    const a = createInsertAdapter();
    const cell = useGardenStore.getState().garden.gridCellSizeFt;
    const off = a.getPasteOffset!({ items: [] });
    expect(off).toEqual({ dx: cell, dy: cell });
  });
});

describe('createInsertAdapter — commitPaste with dropPoint', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
  });

  it('with dropPoint over a container, planting reparents and uses local coords', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 5, y: 6, width: 4, length: 4 });
    useGardenStore.getState().loadGarden(useGardenStore.getState().garden);
    const sId = useGardenStore.getState().garden.structures[0].id;
    // Source planting under a different (nonexistent) parent — proves reparenting
    const planting = createPlanting({ parentId: 'orig', x: 0, y: 0, cultivarId: 'tomato' });
    const a = createInsertAdapter();
    const snap = { items: [{ kind: 'planting', data: planting }] };
    const out = a.commitPaste!(
      snap,
      { dx: 0, dy: 0 },
      {
        dropPoint: { x: 7, y: 8 },
      },
    ) as Array<{ parentId: string; x: number; y: number }>;
    expect(out).toHaveLength(1);
    expect(out[0].parentId).toBe(sId);
    expect(out[0].x).toBe(2); // 7 - 5
    expect(out[0].y).toBe(2); // 8 - 6
  });

  it('with dropPoint outside any container, planting is silently dropped', () => {
    const planting = createPlanting({ parentId: 'orig', x: 0, y: 0, cultivarId: 'tomato' });
    const a = createInsertAdapter();
    const snap = { items: [{ kind: 'planting', data: planting }] };
    const out = a.commitPaste!(
      snap,
      { dx: 0, dy: 0 },
      {
        dropPoint: { x: 999, y: 999 },
      },
    );
    expect(out).toHaveLength(0);
  });

  it('without dropPoint, planting keeps original parent (paste behavior preserved)', () => {
    const planting = createPlanting({ parentId: 'orig', x: 1, y: 1, cultivarId: 'tomato' });
    const a = createInsertAdapter();
    const snap = { items: [{ kind: 'planting', data: planting }] };
    const out = a.commitPaste!(snap, { dx: 0.5, dy: 0.5 }) as Array<{
      parentId: string;
      x: number;
      y: number;
    }>;
    expect(out).toHaveLength(1);
    expect(out[0].parentId).toBe('orig');
    expect(out[0].x).toBe(1.5);
    expect(out[0].y).toBe(1.5);
  });

  it('with dropPoint, structure offset path unaffected', () => {
    const structure = createStructure({ type: 'pot', x: 5, y: 6, width: 1, length: 1 });
    const a = createInsertAdapter();
    const snap = { items: [{ kind: 'structure', data: structure }] };
    const out = a.commitPaste!(
      snap,
      { dx: 1, dy: 2 },
      {
        dropPoint: { x: 999, y: 999 },
      },
    ) as Array<{ x: number; y: number }>;
    expect(out[0].x).toBe(6);
    expect(out[0].y).toBe(8);
  });
});

describe('createInsertAdapter — commitPaste and the season plan', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  });

  function paste(
    fields: { planEntryId?: string; plantedOn?: string; outOn?: string },
    ctx?: { dropPoint: { x: number; y: number } },
  ) {
    const parentId = useGardenStore.getState().garden.structures[0].id;
    const planting = createPlanting({ parentId, x: 1, y: 1, cultivarId: 'tomato', ...fields });
    useGardenStore.getState().applyGardenPatch({ plantings: [planting] });
    const a = createInsertAdapter();
    return a.commitPaste!(a.snapshotSelection!([planting.id]), { dx: 0.5, dy: 0.5 }, ctx)[0];
  }

  describe.each([
    ['without a dropPoint', undefined],
    ['with a dropPoint', { dropPoint: { x: 2, y: 2 } }],
  ])('%s', (_, ctx) => {
    it('pastes a planted plant as planned, in the same sowing', () => {
      const pasted = paste(
        { planEntryId: 'e1', plantedOn: '2027-05-04', outOn: '2027-09-30' },
        ctx,
      );
      expect(pasted).toHaveProperty('planEntryId', 'e1');
      expect(pasted).not.toHaveProperty('plantedOn');
      expect(pasted).not.toHaveProperty('outOn');
    });

    it('pastes an unlinked plant unlinked', () => {
      expect(paste({}, ctx)).not.toHaveProperty('planEntryId');
    });
  });
});

describe('createInsertAdapter — where pasted plants go', () => {
  const store = () => useGardenStore.getState();
  const patio = createStructure({ type: 'patio', x: 0, y: 0, width: 20, length: 20 });
  const bed = createStructure({ type: 'raised-bed', x: 2, y: 2, width: 4, length: 4 });
  const pot = createStructure({ type: 'pot', x: 10, y: 10, width: 2, length: 2 });
  const tomato = (parentId: string, x: number, y: number) =>
    createPlanting({ parentId, x, y, cultivarId: 'tomato' });
  const a = createInsertAdapter();
  const placesIn = (id: string) => store().garden.plantings.filter((p) => p.parentId === id);

  function paste(ids: string[], dx: number, ctx?: { dropPoint: { x: number; y: number } }) {
    const made = a.commitPaste!(a.snapshotSelection!(ids), { dx, dy: 0 }, ctx);
    a.applyOps!(
      made.map((node) => ops.insert({ node })),
      'Paste',
    );
  }

  it('keeps each clear of the plants there, and of those pasted with it', () => {
    const there = [tomato(bed.id, 1, 1), tomato(bed.id, 1, 2.5)];
    store().loadGarden({ ...blankGarden(), structures: [bed], plantings: there });
    paste(
      there.map((p) => p.id),
      0.5,
    );
    const plants = placesIn(bed.id);
    expect(plants).toHaveLength(4);
    expect(pairsInOnePlace(plants)).toEqual([]);
    store().undo();
    expect(placesIn(bed.id)).toHaveLength(2);
  });

  it('puts one dropped over a bed on a patio in the bed, and one over only the patio nowhere', () => {
    const plant = tomato(pot.id, 1, 1);
    store().loadGarden({ ...blankGarden(), structures: [patio, bed, pot], plantings: [plant] });
    paste([plant.id], 0, { dropPoint: { x: 4, y: 4 } });
    expect(placesIn(bed.id)).toHaveLength(1);
    paste([plant.id], 0, { dropPoint: { x: 15, y: 4 } });
    expect(store().garden.plantings).toHaveLength(2);
  });

  it('puts one dropped into a pot in its middle', () => {
    const plant = tomato(bed.id, 1, 1);
    store().loadGarden({ ...blankGarden(), structures: [bed, pot], plantings: [plant] });
    paste([plant.id], 0, { dropPoint: { x: 10.4, y: 11 } });
    expect(placesIn(pot.id)).toMatchObject([{ x: 1, y: 1 }]);
  });
});

describe('createInsertAdapter — cut and paste', () => {
  const store = () => useGardenStore.getState();
  const bed = {
    ...createStructure({
      type: 'raised-bed',
      label: 'By the fence',
      x: 0,
      y: 0,
      width: 4,
      length: 4,
    }),
    color: '#123456',
    layout: null,
  };
  const zone = { ...createZone({ label: 'Herbs', x: 9, y: 0, width: 3, length: 3 }), layout: null };
  const inBed = createPlanting({
    parentId: bed.id,
    x: 1,
    y: 1,
    cultivarId: 'tomato',
    label: 'From Ann',
    plantedOn: '2027-05-04',
    outOn: '2027-09-30',
    planEntryId: 'e1',
  });
  const inZone = createPlanting({ parentId: zone.id, x: 1, y: 1, cultivarId: 'basil' });
  const a = createInsertAdapter();

  beforeEach(() => {
    store().reset();
    useUiStore.getState().reset();
    store().loadGarden({
      ...blankGarden(),
      structures: [bed],
      zones: [zone],
      plantings: [inBed, inZone],
    });
  });

  function cut(id: string) {
    useUiStore.getState().setSelection([id]);
    let items: unknown[] = [];
    cutSelection((ids) => {
      ({ items } = a.snapshotSelection!(ids));
      return items.length > 0;
    });
    return { items };
  }

  /** Pastes as the kit does, and returns what it selects. */
  function paste(
    snap: { items: unknown[] },
    ctx?: { dropPoint: { x: number; y: number } },
  ): string[] {
    const made = a.commitPaste!(snap, { dx: 1, dy: 1 }, ctx);
    a.applyOps!(
      made.map((node) => ops.insert({ node })),
      'Paste',
    );
    return made.map((o) => o.id);
  }

  it.each([
    ['in place', undefined, { parentId: bed.id, x: 2, y: 2 }],
    ['at the pointer', { dropPoint: { x: 11, y: 2 } }, { parentId: zone.id, x: 2, y: 2 }],
  ])('keeps all there is to a plant pasted %s', (_, ctx, at) => {
    paste(cut(inBed.id), ctx);
    expect(store().garden.plantings.at(-1)).toEqual({ ...inBed, ...at, id: expect.any(String) });
  });

  it('pastes a planned plant once the cut is undone, as the first one is still there', () => {
    const snap = cut(inBed.id);
    store().undo();
    paste(snap);
    expect(store().garden.plantings.at(-1)).not.toHaveProperty('plantedOn');
  });

  it('pastes a planned plant the second time', () => {
    const ids = paste(cut(inBed.id));
    paste(a.snapshotSelection!(ids));
    expect(store().garden.plantings.map((p) => p.plantedOn)).toEqual([
      undefined,
      '2027-05-04',
      undefined,
    ]);
  });

  it.each([
    ['bed', bed, inBed, () => store().garden.structures],
    ['zone', zone, inZone, () => store().garden.zones],
  ])('keeps a %s as it was, with its plants, and selects only it', (_, parent, plant, all) => {
    const ids = paste(cut(parent.id));
    expect(all()).toEqual([
      { ...parent, id: expect.any(String), x: parent.x + 1, y: parent.y + 1 },
    ]);
    const [{ id }] = all();
    expect(ids).toEqual([id]);
    expect(store().garden.plantings).toContainEqual({
      ...plant,
      id: expect.any(String),
      parentId: id,
    });
    expect(store().garden.plantings).toHaveLength(2);
    store().undo();
    expect(all()).toEqual([]);
  });

  it('gives a bed another name when its own has been taken', () => {
    const snap = cut(bed.id);
    store().applyGardenPatch({ structures: [{ ...bed, id: 'other' }] });
    paste(snap);
    expect(store().garden.structures[1].label).toBe('Raised Bed 1');
  });

  it('copies a bed without its plants', () => {
    paste(a.snapshotSelection!([bed.id]));
    expect(store().garden.structures[1].label).toBe('Raised Bed 1');
    expect(store().garden.plantings).toHaveLength(2);
  });
});
