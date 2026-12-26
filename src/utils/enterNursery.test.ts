import { beforeEach, describe, expect, it } from 'vitest';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { enterNursery } from './enterNursery';

const store = () => useGardenStore.getState();
const ui = () => useUiStore.getState();
const trayIds = () => store().garden.nursery.trays.map((t) => t.id);

describe('the tray a first visit to the tray view makes', () => {
  beforeEach(() => {
    ui().reset();
    store().loadGarden(blankGarden());
  });

  it('stays when a change from before the visit is undone and redone', () => {
    store().updateGarden({ name: 'One' });
    store().updateGarden({ name: 'Two' });
    store().undo();
    enterNursery();
    const trays = trayIds();
    expect(trays).toHaveLength(1);

    store().redo();
    expect(trayIds()).toEqual(trays);
    store().undo();
    store().undo();
    expect(store().garden.name).toBe('My Garden');
    expect(trayIds()).toEqual(trays);
  });

  it('is no undo step', () => {
    enterNursery();
    expect(store().canUndo()).toBe(false);
  });

  it('does not join the trays of a step from before they were removed', () => {
    enterNursery();
    const [first] = trayIds();
    store().removeTray(first);
    ui().setAppMode('garden');
    enterNursery();
    store().undo();
    expect(trayIds()).toEqual([first]);
  });
});
