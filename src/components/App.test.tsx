import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// What needs a WebGL canvas, or has nothing to do with saving.
vi.mock('../canvas/GardenCanvas', () => ({ GardenCanvas: () => null }));
vi.mock('./LayerSelector', () => ({ LayerSelector: () => null }));
vi.mock('./palette/ObjectPalette', () => ({ ObjectPalette: () => null }));
vi.mock('./palette/NurseryPalette', () => ({ NurseryPalette: () => null }));
vi.mock('./sidebar/Sidebar', () => ({ Sidebar: () => null }));

const GARDEN = 'garden-planner-autosave';
const PLANS = 'garden-planner-plans/';

/** Opens the app as a freshly loaded page would. */
async function open() {
  vi.resetModules();
  const { App } = await import('./App');
  const { useGardenStore } = await import('../store/gardenStore');
  const { usePlanStore } = await import('../store/planStore');
  await act(async () => {
    render(<App />);
  });
  return { user: userEvent.setup(), garden: useGardenStore.getState, plans: usePlanStore.getState };
}

/** Makes the browser refuse writes to keys that `full` picks, until it is restored. */
function fillStorage(full: (key: string) => boolean = () => true) {
  const setItem = Storage.prototype.setItem;
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (full(key)) throw new DOMException('full', 'QuotaExceededError');
    setItem.call(this, key, value);
  });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('garden-planner-welcome-seen', '1');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 404 })),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const alertText = () => screen.getByRole('alert').textContent;
const rename = (to: () => { updateGarden(u: { name: string }): void }, name: string) =>
  act(async () => to().updateGarden({ name }));
const dismiss = () => screen.getByRole('button', { name: 'Dismiss' });
const GARDEN_UNSAVED =
  "Your browser won't save your latest changes to the garden. " +
  'Its storage is full or turned off. ' +
  'To keep them, download a file: “Save” at the top for the garden and its collection.';

describe('a full browser store', () => {
  it('leaves the app running, and says the garden is not saved', async () => {
    const { garden } = await open();
    expect(alertText()).toBe('');
    fillStorage();
    await rename(garden, 'Back yard');
    expect(screen.getByText('Garden Planner')).toBeTruthy();
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });

  it('opens on a store that is already full', async () => {
    fillStorage();
    await open();
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });

  it('opens where the browser allows no storage at all', async () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'key').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'length', 'get').mockImplementation(blocked);
    await open();
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });

  it('goes quiet once the garden is saved again', async () => {
    const { garden } = await open();
    const full = fillStorage();
    await rename(garden, 'Back yard');
    full.mockRestore();
    await rename(garden, 'Front yard');
    expect(alertText()).toBe('');
    expect(localStorage.getItem(GARDEN)).toContain('Front yard');
  });

  it('stays dismissed until a save has worked', async () => {
    const { user, garden } = await open();
    const full = fillStorage();
    await rename(garden, 'One');
    await user.click(dismiss());
    expect(alertText()).toBe('');
    await rename(garden, 'Two');
    expect(alertText()).toBe('');
    full.mockRestore();
    await rename(garden, 'Three');
    fillStorage();
    await rename(garden, 'Four');
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });

  it('names a collection and a plan that are not saved, too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { garden, plans } = await open();
    const { flushPlans } = await import('../store/planStore');
    fillStorage();
    await act(async () => garden().setCollection([]));
    await act(async () => {
      plans().createPlan();
      await flushPlans();
    });
    expect(alertText()).toContain(
      'your latest changes to the garden, collection, and season plan.',
    );
    expect(alertText()).toContain(
      'download a file: “Save” at the top for the garden and its collection, and “Download” in the season plan for the plan.',
    );
  });

  it('speaks up again after being dismissed when something else is not saved', async () => {
    const { user, garden } = await open();
    fillStorage((key) => key === GARDEN);
    await rename(garden, 'One');
    await user.click(dismiss());
    vi.restoreAllMocks();
    fillStorage();
    await act(async () => garden().setCollection([]));
    expect(alertText()).toContain('changes to the garden and collection.');
  });
});

describe('something stored that cannot be read', () => {
  const HALF = '{"version":1,"name":"Ros';
  const GARDEN_UNREADABLE = "The garden saved in this browser couldn't be read";

  it('says so for the garden, and keeps its text before saving another', async () => {
    localStorage.setItem(GARDEN, HALF);
    const { user } = await open();
    expect(alertText()).toContain(GARDEN_UNREADABLE);
    expect(JSON.parse(localStorage.getItem(GARDEN) as string).name).toBe('My Garden');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(HALF);
    await user.click(dismiss());
    expect(alertText()).toBe('');
  });

  it('keeps every damaged garden, each once', async () => {
    localStorage.setItem(`${GARDEN}-damaged`, 'an older one');
    localStorage.setItem(GARDEN, HALF);
    await open();
    localStorage.setItem(GARDEN, HALF);
    await open();
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe('an older one');
    expect(localStorage.getItem(`${GARDEN}-damaged-2`)).toBe(HALF);
    expect(localStorage.getItem(`${GARDEN}-damaged-3`)).toBeNull();
  });

  it('keeps a garden that parses but has lost its parts', async () => {
    const hollow = JSON.stringify({ version: 1, name: 'Rose bed', widthFt: 4, lengthFt: 4 });
    localStorage.setItem(GARDEN, hollow);
    await open();
    expect(alertText()).toContain(GARDEN_UNREADABLE);
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(hollow);
  });

  it('saves nothing over a damaged garden until there is room to keep it', async () => {
    localStorage.setItem(GARDEN, HALF);
    const full = fillStorage((key) => key.startsWith(`${GARDEN}-damaged`));
    const { garden } = await open();
    expect(localStorage.getItem(GARDEN)).toBe(HALF);
    expect(alertText()).toContain(GARDEN_UNSAVED);
    full.mockRestore();
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(HALF);
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
  });

  it('says so for a plan, and leaves it stored as it is', async () => {
    localStorage.setItem(`${PLANS}p`, 'half a pl{');
    await open();
    expect(alertText()).toContain("A season plan saved in this browser couldn't be read");
    expect(localStorage.getItem(`${PLANS}p`)).toBe('half a pl{');
  });
});

describe('a custom cultivar', () => {
  const COLLECTION = 'garden-planner-collection';
  /** A garden file with one plant of a cultivar only its own collection has. */
  async function customGarden(id = 'tomato.mine') {
    const { getBuiltinCultivar } = await import('../model/cultivars');
    const { blankGarden } = await import('../store/gardenStore');
    const { createStructure } = await import('../model/types');
    const { serializeGarden } = await import('../utils/file');
    const bed = createStructure({ type: 'raised-bed', x: 1, y: 1, width: 6, length: 6 });
    return serializeGarden({
      ...blankGarden(),
      structures: [bed],
      plantings: [
        { id: 'p1', parentId: bed.id, cultivarId: id, x: 2, y: 2, label: '', icon: null },
      ],
      collection: [{ ...getBuiltinCultivar('tomato.roma')!, id, name: 'Mine', color: '#123456' }],
    });
  }
  const ids = (garden: () => { garden: { collection: { id: string }[] } }) =>
    garden().garden.collection.map((c) => c.id);
  /** Clicks Load, and picks a file holding `text`. */
  async function load(user: Awaited<ReturnType<typeof open>>['user'], text: string) {
    let input: HTMLInputElement | undefined;
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      input = this;
    });
    await user.click(screen.getByRole('button', { name: 'Load' }));
    click.mockRestore();
    if (!input) throw new Error('no file input');
    Object.defineProperty(input, 'files', { value: [new File([text], 'a.garden')] });
    await act(async () => {
      input?.dispatchEvent(new Event('change'));
      await new Promise((done) => setTimeout(done, 50));
    });
  }

  it('planted in the saved garden stays in it though the saved collection lacks it', async () => {
    const roma = (await import('../model/cultivars')).getCultivar('tomato.roma')!;
    localStorage.setItem(GARDEN, await customGarden());
    localStorage.setItem(COLLECTION, JSON.stringify([roma]));
    const { garden } = await open();
    expect(ids(garden)).toEqual(['tomato.roma', 'tomato.mine']);
    const saved = JSON.parse(localStorage.getItem(GARDEN) ?? '');
    expect(saved.collection[1]).toMatchObject({ id: 'tomato.mine', color: '#123456' });
  });

  it('is kept with its plant when a file is loaded and the current collection kept', async () => {
    const { user, garden } = await open();
    const { getAllCultivars } = await import('../model/cultivars');
    const [a, b] = getAllCultivars();
    await act(async () => garden().setCollection([a, b]));
    vi.stubGlobal('confirm', () => true);
    await load(user, await customGarden());
    expect(ids(garden)).toEqual([a.id, b.id, 'tomato.mine']);
  });

  it("does not come back after a reload into a garden that didn't have it", async () => {
    const first = await open();
    vi.stubGlobal('confirm', () => false);
    await load(first.user, await customGarden('tomato.first'));
    await act(async () => first.garden().setCollection(first.garden().garden.collection));
    await load(first.user, await customGarden('tomato.second'));
    expect(ids(first.garden)).toEqual(['tomato.second']);
    cleanup();
    const again = await open();
    expect(ids(again.garden)).toEqual(['tomato.second']);
  });

  it('does not come back after a reload into a new garden started empty', async () => {
    const first = await open();
    await load(first.user, await customGarden());
    await act(async () => first.garden().setCollection(first.garden().garden.collection));
    vi.stubGlobal(
      'confirm',
      vi.fn((question: string) => question.startsWith('Start a new garden?')),
    );
    await first.user.click(screen.getByRole('button', { name: 'New' }));
    cleanup();
    expect(ids((await open()).garden)).toEqual([]);
  });
});
