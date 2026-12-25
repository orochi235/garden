import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Cultivar, getAllCultivars } from '../../model/cultivars';
import { createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { autosave, serializeGarden } from '../../utils/file';
import { KeepCollectionDialog } from '../collection/KeepCollectionDialog';
import { DebugThemePanel } from './DebugThemePanel';

const GARDEN = 'garden-planner-autosave';
const COLLECTION = 'garden-planner-collection';
const [builtin] = getAllCultivars();
const planted: Cultivar = { ...builtin, id: 'planted', name: 'Planted' };
const unused: Cultivar = { ...builtin, id: 'unused', name: 'Unused' };

const garden = () => useGardenStore.getState().garden;
const ids = () => garden().collection.map((c) => c.id);
const savedIds = () =>
  JSON.parse(localStorage.getItem(COLLECTION) ?? 'null')?.map((c: Cultivar) => c.id);
const alert = vi.fn();
const confirm = vi.fn((_: string) => true);
const fetched = vi.fn();

const press = (name: string) => userEvent.setup().click(screen.getByRole('button', { name }));

/** Clicks a reset, and waits for what it fetches. */
async function click(name: string) {
  render(
    <>
      <DebugThemePanel />
      <KeepCollectionDialog />
    </>,
  );
  await press(name);
  await act(() => new Promise((done) => setTimeout(done, 20)));
}

beforeEach(() => {
  localStorage.clear();
  const bed = createStructure({ type: 'raised-bed', x: 1, y: 1, width: 6, length: 6 });
  useGardenStore.getState().loadGarden({
    ...blankGarden(),
    name: 'Rose bed',
    structures: [bed],
    plantings: [
      { id: 'p', parentId: bed.id, cultivarId: 'planted', x: 2, y: 2, label: '', icon: null },
    ],
  });
  useGardenStore.getState().setCollection([builtin, planted, unused]);
  autosave(garden());
  alert.mockReset();
  confirm.mockReset().mockReturnValue(true);
  fetched.mockReset();
  vi.stubGlobal('alert', alert);
  vi.stubGlobal('confirm', confirm);
  vi.stubGlobal('fetch', fetched);
});

afterEach(() => vi.unstubAllGlobals());

describe('Reset to Default Garden', () => {
  const RESET = 'Reset to Default Garden';
  const defaultFile = () => serializeGarden({ ...blankGarden(), name: 'Default' });

  it.each([
    ['cannot be fetched', () => Promise.reject(new TypeError('offline'))],
    ['is not there', async () => new Response(defaultFile(), { status: 404 })],
    ['is damaged', async () => new Response('<!doctype html>')],
  ])('loses nothing when the default garden %s, and says so', async (_, answer) => {
    fetched.mockImplementation(answer);
    const before = garden();
    const stored = localStorage.getItem(GARDEN);
    await click(RESET);
    expect(stored).toContain('Rose bed');
    expect(localStorage.getItem(GARDEN)).toBe(stored);
    expect(garden()).toBe(before);
    expect(savedIds()).toEqual([builtin.id, 'planted', 'unused']);
    expect(alert).toHaveBeenCalledWith(
      "Couldn't load the default garden. Your garden hasn't changed.",
    );
  });

  it("saves the default garden's collection, when the current one isn't kept", async () => {
    fetched.mockImplementation(async () => new Response(defaultFile()));
    await click(RESET);
    await press("Use the default garden's collection");
    expect(garden().name).toBe('Default');
    expect(ids()).toEqual([]);
    expect(savedIds()).toEqual([]);
    expect(alert).not.toHaveBeenCalled();
  });

  it('asks whether to keep the current collection, and saves it if so', async () => {
    fetched.mockImplementation(async () => new Response(defaultFile()));
    await click(RESET);
    expect(screen.getByRole('dialog').textContent).toContain('3 cultivars');
    expect(garden().name).toBe('Rose bed');
    await press('Keep my collection');
    expect(garden().name).toBe('Default');
    expect(ids()).toEqual([builtin.id, 'planted', 'unused']);
    expect(savedIds()).toEqual([builtin.id, 'planted', 'unused']);
  });

  it.each([
    ['Escape', () => userEvent.setup().keyboard('{Escape}')],
    ['the close button', () => press('Close')],
    ['Cancel', () => press('Cancel')],
  ])('is called off by %s', async (_, callOff) => {
    fetched.mockImplementation(async () => new Response(defaultFile()));
    const before = garden();
    const stored = JSON.stringify({ ...localStorage });
    await click(RESET);
    await callOff();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(garden()).toBe(before);
    expect(JSON.stringify({ ...localStorage })).toBe(stored);
    expect(alert).not.toHaveBeenCalled();
  });

  it('keeps the stored garden and collection together when the default one is refused', async () => {
    fetched.mockImplementation(async () => new Response(defaultFile()));
    const stored = JSON.stringify({ ...localStorage });
    await click(RESET);
    const setItem = Storage.prototype.setItem;
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === GARDEN) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    await press("Use the default garden's collection");
    full.mockRestore();
    expect(garden().name).toBe('Default');
    expect(JSON.stringify({ ...localStorage })).toBe(stored);
    // Room again, so that nothing is left waiting for the next test.
    autosave(garden());
    expect(savedIds()).toEqual([]);
  });

  it('does nothing unless confirmed', async () => {
    confirm.mockReturnValue(false);
    await click(RESET);
    expect(fetched).not.toHaveBeenCalled();
    expect(garden().name).toBe('Rose bed');
  });
});

describe('Reset Collection', () => {
  it('keeps the custom cultivars that plants use', async () => {
    await click('Reset Collection');
    expect(garden().collection).toEqual([planted]);
    expect(savedIds()).toEqual(['planted']);
  });
});
