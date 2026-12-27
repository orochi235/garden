import { beforeEach, describe, expect, it } from 'vitest';
import { createStructure, createZone } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionContext } from '../types';
import { duplicateAction } from './duplicate';

const ctx: ActionContext = {
  clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
  target: { kind: 'selection' },
};

describe('duplicateAction', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
  });

  it('duplicates selected structure with offset', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    duplicateAction.execute(ctx);

    const structures = useGardenStore.getState().garden.structures;
    expect(structures).toHaveLength(2);
    expect(structures[1].x).toBeGreaterThan(0);
  });

  it('makes a copy that looks the same', () => {
    const like = { shape: 'circle', color: '#123456' } as const;
    const size = { x: 0, y: 0, width: 4, length: 4 };
    const bed = { ...createStructure({ type: 'raised-bed', ...size }), ...like };
    const zone = createZone({ ...size, color: '#abcdef', pattern: 'dots' });
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], zones: [zone] });
    useUiStore.getState().setSelection([bed.id, zone.id]);
    duplicateAction.execute(ctx);
    const { structures, zones } = useGardenStore.getState().garden;
    expect(structures[1]).toMatchObject(like);
    expect(zones[1]).toMatchObject({ color: '#abcdef', pattern: 'dots' });
  });
});
