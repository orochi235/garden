import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionContext } from '../types';
import { rotateCwAction } from './rotate';

const ctx: ActionContext = {
  clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
  target: { kind: 'selection' },
};

describe('rotate actions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rotates a selected structure (swaps width/height after animation)', async () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 2 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    rotateCwAction.execute(ctx);

    // Advance past animation duration
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(20);
    }

    const s = useGardenStore.getState().garden.structures[0];
    expect(s.width).toBe(2);
    expect(s.length).toBe(4);
  });

  it('does not rotate circles', () => {
    useGardenStore.getState().addStructure({ type: 'pot', x: 0, y: 0, width: 2, length: 2 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    rotateCwAction.execute(ctx);

    const s = useGardenStore.getState().garden.structures[0];
    expect(s.width).toBe(2);
    expect(s.length).toBe(2);
  });

  describe('while a bed is still turning', () => {
    const store = () => useGardenStore.getState();
    const size = () => {
      const { width, length, rotation } = store().garden.structures[0];
      return { width, length, rotation };
    };
    const lying = { width: 4, length: 2, rotation: 0 };
    const upright = { width: 2, length: 4, rotation: 90 };
    const finish = () => vi.advanceTimersByTimeAsync(400);

    beforeEach(async () => {
      store().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 2 });
      useUiStore.getState().select(store().garden.structures[0].id);
      rotateCwAction.execute(ctx);
      await vi.advanceTimersByTimeAsync(50);
    });

    it('undo puts it back for good, and redo turns it all the way', async () => {
      store().undo();
      await finish();
      expect(size()).toEqual(lying);
      store().redo();
      expect(size()).toEqual(upright);
    });

    it('turning it again keeps its size', async () => {
      rotateCwAction.execute(ctx);
      await finish();
      expect(size()).toEqual({ ...lying, rotation: 180 });
    });

    it('undoing a later change leaves it turned', async () => {
      store().updateGarden({ name: 'Back yard' });
      await finish();
      store().undo();
      expect(size()).toEqual(upright);
    });

    it('opening another garden leaves that one as it is', async () => {
      const { garden } = store();
      const structures = garden.structures.map((s) => ({ ...s, width: 3, length: 3 }));
      store().loadGarden({ ...garden, structures });
      await finish();
      expect(size()).toMatchObject({ width: 3, length: 3 });
    });
  });
});
