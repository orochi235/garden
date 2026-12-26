import { beforeEach, describe, expect, it } from 'vitest';
import { instantiatePreset } from '../model/trayCatalog';
import { useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

describe('gardenStore — Phase 4 in-place undo/redo', () => {
  beforeEach(() => {
    useUiStore.getState().setAppMode('garden');
    useGardenStore.getState().reset();
    // reset() loads defaultGarden(), which already seeds structures (paths +
    // raised-beds), so structures[0] exists without any extra setup.
  });

  it('undo restores a structure position, redo re-applies it', () => {
    const id = useGardenStore.getState().garden.structures[0].id;
    const startX = useGardenStore.getState().garden.structures[0].x;
    useGardenStore.getState().commitStructureUpdate(id, { x: startX + 3 });
    expect(useGardenStore.getState().garden.structures.find((s) => s.id === id)!.x).toBe(
      startX + 3,
    );
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.structures.find((s) => s.id === id)!.x).toBe(startX);
    useGardenStore.getState().redo();
    expect(useGardenStore.getState().garden.structures.find((s) => s.id === id)!.x).toBe(
      startX + 3,
    );
  });

  it('undo reverts a base field (name)', () => {
    const { name } = useGardenStore.getState().garden;
    useGardenStore.getState().updateGarden({ name: 'After' });
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.name).toBe(name);
    useGardenStore.getState().redo();
    expect(useGardenStore.getState().garden.name).toBe('After');
  });

  it('keeps the scene instances', () => {
    const store = useGardenStore.getState();
    const scenes = () => [store.getScene(), store.getNurseryScene()];
    const [garden, nursery] = scenes();
    const same = () => scenes()[0] === garden && scenes()[1] === nursery;
    store.commitStructureUpdate(store.garden.structures[0].id, { x: 1 });
    useUiStore.getState().setAppMode('nursery');
    store.addTray(instantiatePreset('1020-36')!);
    for (const go of [store.undo, store.undo, store.redo, store.redo]) {
      go();
      expect(same()).toBe(true);
    }
    expect(nursery.nodes.size).toBe(1);
  });

  it('survives many consecutive undo/redo cycles', () => {
    const id = useGardenStore.getState().garden.structures[0].id;
    const x0 = useGardenStore.getState().garden.structures[0].x;
    for (let i = 1; i <= 5; i++) {
      useGardenStore.getState().commitStructureUpdate(id, { x: x0 + i });
    }
    for (let i = 0; i < 5; i++) useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.structures.find((s) => s.id === id)!.x).toBe(x0);
    for (let i = 0; i < 5; i++) useGardenStore.getState().redo();
    expect(useGardenStore.getState().garden.structures.find((s) => s.id === id)!.x).toBe(x0 + 5);
  });
});
