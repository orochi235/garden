import { createPlan } from '@eric/planner';
import { act, cleanup, render, screen, within } from '@testing-library/react';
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
  await listened();
  return { user: userEvent.setup(), garden: useGardenStore.getState, plans: usePlanStore.getState };
}

/** Waits until a screen reader would be listening for messages, which is when they are shown. */
const listened = () => act(() => new Promise((done) => setTimeout(done, 150)));

/** Closes the page, and opens it again with what the browser kept. */
async function reload() {
  cleanup();
  return open();
}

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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ids = (garden: () => { garden: { collection: { id: string }[] } }) =>
  garden().garden.collection.map((c) => c.id);
const COLLECTION = 'garden-planner-collection';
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
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1) });
    const { garden, plans } = await open();
    const { flushPlans } = await import('../store/planStore');
    fillStorage();
    await act(async () => garden().setCollection([]));
    await act(async () => {
      plans().createPlan();
      await flushPlans();
    });
    expect(alertText()).toContain(
      'your latest changes to the garden, collection, and season plan “2027 plan”.',
    );
    expect(alertText()).toContain(
      'download a file: “Save” at the top for the garden and its collection, and “Download” in the season plan for “2027 plan”.',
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

/** What the app saves for a garden called "Rose bed", with `changes` made to it. */
async function gardenText(changes: object = {}) {
  const { serializeGarden } = await import('../utils/file');
  const { blankGarden } = await import('../store/gardenStore');
  const whole = JSON.parse(serializeGarden({ ...blankGarden(), name: 'Rose bed' }));
  return JSON.stringify({ ...whole, ...changes });
}

describe('something stored that cannot be read', () => {
  const HALF = '{"version":1,"name":"Ros';
  const GARDEN_UNREADABLE = "A garden saved in this browser couldn't be read";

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
    expect(alertText()).toContain("A garden saved in this browser, “Rose bed”, couldn't be read");
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(hollow);
  });

  it('keeps a garden whose nursery cannot be drawn, in place of a blank page', async () => {
    const text = await gardenText({ nursery: { trays: [null], seedlings: [] } });
    localStorage.setItem(GARDEN, text);
    const { garden } = await open();
    expect(garden().garden.name).toBe('My Garden');
    expect(screen.getByText('Garden Planner')).toBeTruthy();
    expect(alertText()).toContain("“Rose bed”, couldn't be read");
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(text);
  });

  it('keeps a garden from a newer version, though it would load, and says why', async () => {
    const text = await gardenText({ version: 2 });
    localStorage.setItem(GARDEN, text);
    const { garden } = await open();
    expect(garden().garden.name).toBe('My Garden');
    expect(alertText()).toContain('“Rose bed”, is from a newer version of Garden Planner');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(text);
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

describe('a collection its own key has no room for', () => {
  /** Opens the app with one cultivar saved as the collection, and gives two to change it to. */
  async function withOld() {
    const [old, a, b] = (await import('../model/cultivars')).getAllCultivars();
    localStorage.setItem(COLLECTION, JSON.stringify([old]));
    const app = await open();
    expect(ids(app.garden)).toEqual([old.id]);
    return { ...app, old, a, b };
  }

  it('is saved at the next change to the garden, and is there after a reload', async () => {
    const { garden, a, b } = await withOld();
    const full = fillStorage();
    await act(async () => garden().setCollection([a, b]));
    expect(alertText()).toContain('changes to the garden and collection.');
    full.mockRestore();
    await rename(garden, 'Back yard');
    expect(alertText()).toBe('');
    expect(JSON.parse(localStorage.getItem(COLLECTION) ?? '')).toHaveLength(2);
    expect(ids((await reload()).garden)).toEqual([a.id, b.id]);
  });

  it('is there after a reload, if the garden it is in was saved', async () => {
    const { garden, a, b } = await withOld();
    const full = fillStorage((key) => key === COLLECTION);
    await act(async () => garden().setCollection([a, b]));
    await rename(garden, 'Back yard');
    expect(alertText()).toBe('');
    full.mockRestore();
    expect(ids((await reload()).garden)).toEqual([a.id, b.id]);
  });

  it('leaves the older one stored while the garden is not saved either', async () => {
    const { garden, old, a } = await withOld();
    const full = fillStorage();
    await act(async () => garden().setCollection([a]));
    await rename(garden, 'Back yard');
    full.mockRestore();
    expect(JSON.parse(localStorage.getItem(COLLECTION) ?? '')[0].id).toBe(old.id);
  });

  it("is an opened file's, after a reload", async () => {
    const { user, a, b } = await withOld();
    vi.stubGlobal('confirm', () => false);
    const full = fillStorage((key) => key === COLLECTION);
    await load(user, await gardenText({ collection: [{ id: a.id }, { id: b.id }] }));
    full.mockRestore();
    expect(ids((await reload()).garden)).toEqual([a.id, b.id]);
  });
});

describe('a garden that cannot be written out', () => {
  it('is not blamed on storage, is logged once, and leaves the app running', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, garden } = await open();
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    await act(async () => garden().applyGardenPatch({ blueprint: loop as never }));
    await rename(garden, 'Back yard');
    expect(screen.getByText('Garden Planner')).toBeTruthy();
    expect(alertText()).toContain('Something went wrong in Garden Planner');
    expect(alertText()).not.toContain('storage');
    expect(log).toHaveBeenCalledTimes(1);
    await user.click(dismiss());
    await rename(garden, 'Front yard');
    expect(alertText()).toBe('');
    await act(async () => garden().applyGardenPatch({ blueprint: null }));
    expect(localStorage.getItem(GARDEN)).toContain('Front yard');
  });
});

describe('a file that cannot be opened', () => {
  it.each([
    [
      'from a newer version',
      { version: 2 },
      'This garden was saved by a newer version of Garden Planner.',
    ],
    [
      'whose nursery cannot be drawn',
      { nursery: { trays: [null], seedlings: [] } },
      "Couldn't open that file. It is damaged, or isn't a garden.",
    ],
  ])('says so for one %s, and leaves the open garden alone', async (_, changes, message) => {
    const { user, garden } = await open();
    const before = garden().garden;
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    await load(user, await gardenText(changes));
    expect(alert).toHaveBeenCalledWith(message);
    expect(garden().garden).toBe(before);
  });
});

describe('the actions for something unreadable', () => {
  const HALF = '{"version":1,"name":"Ros';
  const KEPT = `${GARDEN}-damaged`;
  const button = (name: string) => screen.getByRole('button', { name });
  const plan = (id: string, changes = {}) =>
    JSON.stringify({ ...createPlan({ id, name: `Plan ${id}`, year: 2027 }), ...changes });

  it('download the exact text as a file', async () => {
    localStorage.setItem(GARDEN, HALF);
    const { user } = await open();
    let blob: Blob | undefined;
    let name = '';
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (b: Blob) => {
          blob = b;
          return 'blob:x';
        },
        revokeObjectURL: () => {},
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    await user.click(button('Download it'));
    expect(await blob?.text()).toBe(HALF);
    expect(name).toBe('Unreadable garden.garden');
    expect(localStorage.getItem(KEPT)).toBe(HALF);
  });

  it('come back on every visit until the garden is removed, which asks first', async () => {
    localStorage.setItem(GARDEN, HALF);
    await open();
    const { user } = await reload();
    await user.click(button('Remove it'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBe(HALF);
    await user.click(button('Cancel'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBe(HALF);
    await user.click(button('Remove it'));
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBeNull();
    expect(alertText()).toBe('');
    expect(localStorage.getItem(GARDEN)).toContain('My Garden');
    await reload();
    expect(alertText()).toBe('');
  });

  it('take one of several kept gardens, and leave the rest', async () => {
    localStorage.setItem(KEPT, 'one');
    localStorage.setItem(`${KEPT}-2`, 'two');
    localStorage.setItem(`${KEPT}-3`, 'three');
    localStorage.setItem(`${KEPT}-notes`, 'not one of ours');
    const { user } = await open();
    expect(screen.getAllByRole('button', { name: 'Remove it' })).toHaveLength(3);
    await user.click(screen.getAllByRole('button', { name: 'Remove it' })[1]);
    await user.click(button('Remove'));
    await listened();
    expect(screen.getAllByRole('button', { name: 'Remove it' })).toHaveLength(2);
    expect(localStorage.getItem(KEPT)).toBe('one');
    expect(localStorage.getItem(`${KEPT}-2`)).toBeNull();
    expect(localStorage.getItem(`${KEPT}-3`)).toBe('three');
    expect(localStorage.getItem(`${KEPT}-notes`)).toBe('not one of ours');
  });

  it('remove a garden there was no room to keep apart, and save the open one', async () => {
    localStorage.setItem(GARDEN, HALF);
    fillStorage((key) => key.startsWith(KEPT));
    const { user } = await open();
    expect(localStorage.getItem(GARDEN)).toBe(HALF);
    await user.click(button('Remove it'));
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(GARDEN)).toContain('My Garden');
    expect(alertText()).toBe('');
  });

  it('follow a garden to the key it is kept under once there is room', async () => {
    localStorage.setItem(GARDEN, HALF);
    const full = fillStorage((key) => key.startsWith(KEPT));
    const { user, garden } = await open();
    full.mockRestore();
    await rename(garden, 'Back yard');
    await user.click(button('Remove it'));
    await user.click(button('Remove'));
    expect(localStorage.getItem(KEPT)).toBeNull();
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
  });

  it.each([
    ['can be read by now', async () => gardenText()],
    ['is another unreadable one by now', async () => 'another'],
  ])('leave a kept garden that %s', async (_, now) => {
    localStorage.setItem(KEPT, HALF);
    const { user } = await open();
    await user.click(button('Remove it'));
    const text = await now();
    localStorage.setItem(KEPT, text);
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBe(text);
  });

  it('remove a kept garden that can be read by now, after asking', async () => {
    const text = await gardenText();
    localStorage.setItem(KEPT, text);
    const { user } = await open();
    expect(alertText()).toContain("“Rose bed”, couldn't be read before, but can be now");
    expect(button('Download it')).toBeTruthy();
    await user.click(button('Remove it'));
    const asked = screen.getByRole('dialog').textContent;
    expect(asked).toContain('The garden “Rose bed” can be read now');
    expect(asked).toContain('may be the only copy');
    expect(asked).not.toContain('unreadable');
    await user.click(button('Cancel'));
    expect(localStorage.getItem(KEPT)).toBe(text);
    await user.click(button('Remove it'));
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBeNull();
    await reload();
    expect(alertText()).toBe('');
  });

  it('leave a readable kept garden that has changed since it was reported', async () => {
    localStorage.setItem(KEPT, await gardenText());
    const { user } = await open();
    await user.click(button('Remove it'));
    const other = await gardenText({ name: 'Herb bed' });
    localStorage.setItem(KEPT, other);
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(KEPT)).toBe(other);
    expect(alertText()).toContain('“Herb bed”');
  });

  it("never remove another tab's garden from the open garden's own place", async () => {
    localStorage.setItem(GARDEN, HALF);
    fillStorage((key) => key.startsWith(KEPT));
    const { user } = await open();
    await user.click(button('Remove it'));
    const other = await gardenText();
    localStorage.setItem(GARDEN, other);
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(GARDEN)).toBe(other);
    expect(alertText()).toContain('“Rose bed”');
    expect(screen.queryByRole('button', { name: 'Remove it' })).toBeNull();
  });

  it('remove the plan named, and no other', async () => {
    localStorage.setItem(`${PLANS}a`, plan('a', { version: 2 }));
    localStorage.setItem(`${PLANS}b`, plan('b', { year: 'soon' }));
    localStorage.setItem(`${PLANS}c`, plan('c'));
    const { user } = await open();
    expect(alertText()).toContain('“Plan a”, is from a newer version of Garden Planner');
    expect(alertText()).toContain("“Plan b”, couldn't be read");
    const notice = screen.getByRole('group', { name: /Plan b/ });
    await user.click(within(notice).getByRole('button', { name: 'Remove it' }));
    expect(screen.getByRole('dialog').textContent).toContain('“Plan b”');
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(`${PLANS}a`)).toBe(plan('a', { version: 2 }));
    expect(localStorage.getItem(`${PLANS}b`)).toBeNull();
    expect(localStorage.getItem(`${PLANS}c`)).toBe(plan('c'));
    expect(alertText()).not.toContain('Plan b');
    await reload();
    expect(alertText()).not.toContain('Plan b');
  });

  it('leave a plan that can be read by now, and say so', async () => {
    localStorage.setItem(`${PLANS}a`, 'half a pl{');
    const { user } = await open();
    await user.click(button('Remove it'));
    localStorage.setItem(`${PLANS}a`, plan('a'));
    await user.click(button('Remove'));
    await listened();
    expect(localStorage.getItem(`${PLANS}a`)).toBe(plan('a'));
    expect(alertText()).toContain("“Plan a”, can be read now, so it wasn't removed");
  });
});

describe('hearing the messages', () => {
  it('adds the text after the region it goes in', async () => {
    fillStorage();
    vi.resetModules();
    const { App } = await import('./App');
    await act(async () => {
      render(<App />);
    });
    expect(alertText()).toBe('');
    await listened();
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });

  it('puts them in the top dialog while one is open', async () => {
    const { garden } = await open();
    const { useUiStore } = await import('../store/uiStore');
    fillStorage((key) => key === GARDEN);
    await rename(garden, 'Back yard');
    await act(async () => useUiStore.getState().setPlantsModalOpen(true));
    await listened();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('alert').textContent).toContain(GARDEN_UNSAVED);
    await act(async () => useUiStore.getState().setPlantsModalOpen(false));
    await listened();
    expect(alertText()).toContain(GARDEN_UNSAVED);
  });
});

describe('a custom cultivar', () => {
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

describe("loading a file whose collection isn't the open one", () => {
  /** Opens the app holding `mine`, loads a file holding `theirs`, and answers every question `keep`. */
  async function loadOver(mine: object[], theirs: object[], keep: boolean) {
    const app = await open();
    await act(async () => app.garden().setCollection(mine as never));
    const confirm = vi.fn((_: string) => keep);
    vi.stubGlobal('confirm', confirm);
    await load(app.user, await gardenText({ collection: theirs }));
    expect(app.garden().garden.name).toBe('Rose bed');
    return { ...app, confirm };
  }
  const builtins = async () => (await import('../model/cultivars')).getAllCultivars();
  const custom = { id: 'tomato.mine', speciesId: 'tomato', name: 'Mine', color: '#123456' };

  it.each([true, false])('asks when they are the same size (keep: %s)', async (keep) => {
    const [a, b, c, d] = await builtins();
    const app = await loadOver([a, b], [{ id: c.id }, { id: d.id }], keep);
    expect(app.confirm).toHaveBeenCalledTimes(1);
    const left = keep ? [a.id, b.id] : [c.id, d.id];
    expect(ids(app.garden)).toEqual(left);
    expect(ids((await reload()).garden)).toEqual(left);
  });

  it("asks when a custom cultivar's data differs under the same id", async () => {
    const { confirm, garden } = await loadOver([custom], [{ ...custom, color: '#654321' }], true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(garden().garden.collection).toEqual([custom]);
  });

  it('does not ask when they hold the same, in any order', async () => {
    const [a] = await builtins();
    const { id, ...rest } = custom;
    // A stored collection may hold an older copy of a built-in cultivar.
    const { confirm } = await loadOver(
      [custom, { ...a, name: 'Old name' }],
      [{ id: a.id }, { ...rest, id }],
      false,
    );
    expect(confirm).not.toHaveBeenCalled();
  });

  it("says when the file's plants need its version of a cultivar being kept", async () => {
    const { createStructure } = await import('../model/types');
    const bed = createStructure({ type: 'raised-bed', x: 1, y: 1, width: 6, length: 6 });
    const plant = { id: 'p', parentId: bed.id, cultivarId: custom.id, x: 2, y: 2, label: '' };
    const { serializeGarden } = await import('../utils/file');
    const { blankGarden } = await import('../store/gardenStore');
    const { user, garden } = await open();
    await act(async () => garden().setCollection([custom as never]));
    const confirm = vi.fn((_: string) => true);
    vi.stubGlobal('confirm', confirm);
    const text = serializeGarden({
      ...blankGarden(),
      structures: [bed],
      plantings: [{ ...plant, icon: null }],
      collection: [{ ...custom, color: '#654321' } as never],
    });
    await load(user, text);
    expect(confirm.mock.calls[0][0]).toContain('replaces yours either way: Mine.');
    expect(garden().garden.collection[0].color).toBe('#654321');
  });
});

describe('the dev menu', () => {
  it('takes an Escape for itself, and leaves the nursery open', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Nursery mode' }));
    await user.click(screen.getByRole('button', { name: /^dev/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    const nursery = () =>
      screen.getByRole('button', { name: 'Nursery mode' }).getAttribute('aria-pressed');
    expect(nursery()).toBe('true');
    await user.keyboard('{Escape}');
    expect(nursery()).toBe('false');
  });
});
