import { createPlan } from '@eric/planner';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

/** Clicks the button called `name`. */
const press = (user: Awaited<ReturnType<typeof open>>['user'], name: string) =>
  user.click(screen.getByRole('button', { name }));
const KEEP = 'Keep my collection';
const USE_FILES = "Use the file's collection";
const question = () => screen.queryByRole('dialog', { name: 'Keep your current collection?' });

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

// The first load of the app can outlast a test's time on a busy machine, and a test that is cut off
// leaves its page open for all the others.
beforeAll(async () => {
  await import('./App');
}, 60_000);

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
  vi.unstubAllEnvs();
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

describe('the right-hand panel', () => {
  /** The panel's width, as the page lays it out. */
  const width = (container: Element) =>
    (container.firstElementChild as HTMLElement).style.gridTemplateColumns.split(' ').at(-1);

  it('opens the right-hand panel in the tray view, and keeps a width for each view', async () => {
    vi.resetModules();
    const { App } = await import('./App');
    const { useUiStore } = await import('../store/uiStore');
    let container!: HTMLElement;
    const openApp = () =>
      act(async () => {
        container = render(<App />).container;
      });
    await openApp();
    const go = (mode: 'garden' | 'nursery') => act(() => useUiStore.getState().setAppMode(mode));
    const drag = (dx: number) => {
      const handle = container.querySelector('[class*="rightHandle"]');
      if (!handle) throw new Error('no handle');
      fireEvent.mouseDown(handle, { clientX: 500 });
      fireEvent.mouseMove(window, { clientX: 500 + dx });
      fireEvent.mouseUp(window);
    };

    expect(width(container)).toBe('240px');
    drag(40);
    expect(width(container)).toBe('200px');
    go('nursery');
    expect(width(container)).toBe('240px');
    drag(60);
    expect(width(container)).toBe('180px');
    go('garden');
    expect(width(container)).toBe('200px');
    // Dragged shut, it stays shut in that view alone.
    drag(200);
    expect(width(container)).toBe('0px');
    go('nursery');
    expect(width(container)).toBe('180px');
    go('garden');
    expect(width(container)).toBe('0px');
    drag(-200);
    expect(width(container)).toBe('200px');

    // Widths aren't stored, so a panel left shut is there again after a reload.
    drag(200);
    cleanup();
    await openApp();
    expect(width(container)).toBe('240px');
  });
});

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
    const { garden } = await open();
    // Nothing of the gardener's is unsaved yet.
    expect(alertText()).toBe('');
    await rename(garden, 'Back yard');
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
    const { garden } = await open();
    await rename(garden, 'Back yard');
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
    const full = fillStorage((key) => key === COLLECTION);
    await load(user, await gardenText({ collection: [{ id: a.id }, { id: b.id }] }));
    await press(user, USE_FILES);
    expect(alertText()).toBe('');
    full.mockRestore();
    expect(ids((await reload()).garden)).toEqual([a.id, b.id]);
  });

  /** Has [a] refused, and the garden with it, then has another tab leave `theirs` under the key. */
  async function withOtherTab(theirs: (a: object, b: object) => string | null) {
    const app = await withOld();
    const full = fillStorage();
    await act(async () => app.garden().setCollection([app.a]));
    full.mockRestore();
    const text = theirs(app.a, app.b);
    if (text === null) localStorage.removeItem(COLLECTION);
    else localStorage.setItem(COLLECTION, text);
    return { ...app, text };
  }
  const OTHER_TAB =
    "Your collection here isn't saved, because another tab has saved a different one since.";

  it.each([
    ['there is room', false],
    ['there is none', true],
  ])("leaves another tab's newer one alone when %s, and says so", async (_, refuse) => {
    const { garden, text } = await withOtherTab((_a, b) => JSON.stringify([b]));
    if (refuse) fillStorage((key) => key === COLLECTION);
    await rename(garden, 'Back yard');
    await rename(garden, 'Front yard');
    expect(localStorage.getItem(COLLECTION)).toBe(text);
    expect(localStorage.getItem(GARDEN)).toContain('Front yard');
    expect(alertText()).toContain(OTHER_TAB);
    expect(alertText()).not.toContain('storage is full');
  });

  it("is saved over another tab's once the gardener changes it again", async () => {
    const { garden, a, b } = await withOtherTab((_a, other) => JSON.stringify([other]));
    await rename(garden, 'Back yard');
    await act(async () => garden().setCollection([a, b]));
    expect(alertText()).toBe('');
    expect(JSON.parse(localStorage.getItem(COLLECTION) ?? '')).toHaveLength(2);
  });

  it('counts as saved when another tab has saved the same one', async () => {
    const { garden, text } = await withOtherTab((a) => JSON.stringify([a]));
    await rename(garden, 'Back yard');
    expect(alertText()).toBe('');
    expect(localStorage.getItem(COLLECTION)).toBe(text);
  });

  it('counts as saved in its garden when another tab has emptied the key', async () => {
    const { garden, a } = await withOtherTab(() => null);
    await rename(garden, 'Back yard');
    expect(alertText()).toBe('');
    expect(localStorage.getItem(COLLECTION)).toBeNull();
    expect(ids((await reload()).garden)).toEqual([a.id]);
  });

  describe('while the garden it came with is not saved', () => {
    const BOTH = 'changes to the garden and collection.';

    /** Opens a file holding [a, b] over the saved [old], with no room for its garden. */
    async function refused() {
      const app = await withOld();
      const before = [localStorage.getItem(GARDEN), localStorage.getItem(COLLECTION)];
      const full = fillStorage((key) => key === GARDEN);
      await load(app.user, await gardenText({ collection: [{ id: app.a.id }, { id: app.b.id }] }));
      await press(app.user, USE_FILES);
      expect(app.garden().garden.name).toBe('Rose bed');
      return { ...app, before, full };
    }
    const stored = () => [localStorage.getItem(GARDEN), localStorage.getItem(COLLECTION)];

    it('leaves the last garden and its collection stored together, and says so', async () => {
      const { before, full, old } = await refused();
      expect(alertText()).toContain(BOTH);
      expect(stored()).toEqual(before);
      full.mockRestore();
      const { garden } = await reload();
      expect(garden().garden.name).toBe('My Garden');
      expect(ids(garden)).toEqual([old.id]);
    });

    it('is not stored when it is edited, either', async () => {
      const { before, garden, a } = await refused();
      await act(async () => garden().setCollection([a]));
      expect(alertText()).toContain(BOTH);
      expect(stored()).toEqual(before);
    });

    it('is stored along with the garden once there is room', async () => {
      const { full, garden, a } = await refused();
      await act(async () => garden().setCollection([a]));
      full.mockRestore();
      await rename(garden, 'Back yard');
      expect(alertText()).toBe('');
      const again = await reload();
      expect(again.garden().garden.name).toBe('Back yard');
      expect(ids(again.garden)).toEqual([a.id]);
    });

    it('waits for a new garden, too', async () => {
      const { user, old } = await withOld();
      const before = stored();
      vi.stubGlobal('confirm', () => true);
      const full = fillStorage((key) => key === GARDEN);
      await press(user, 'New');
      await press(user, 'Start with an empty collection');
      expect(alertText()).toContain(BOTH);
      expect(stored()).toEqual(before);
      full.mockRestore();
      expect(ids((await reload()).garden)).toEqual([old.id]);
    });
  });
});

describe('another tab', () => {
  /** Stores `text` as another tab would, which this one hears of. */
  const saveElsewhere = (text: string) =>
    act(async () => {
      localStorage.setItem(GARDEN, text);
      window.dispatchEvent(new StorageEvent('storage', { key: GARDEN, newValue: text }));
    });

  it('has its garden shown here, collection and all, and not written back', async () => {
    const { garden } = await open();
    const [a] = (await import('../model/cultivars')).getAllCultivars();
    const text = await gardenText({ collection: [{ id: a.id }] });
    await saveElsewhere(text);
    expect(garden().garden.name).toBe('Rose bed');
    expect(ids(garden)).toEqual([a.id]);
    expect(localStorage.getItem(GARDEN)).toBe(text);
    // A change here goes on top of theirs.
    await act(async () => garden().updateGarden({ widthFt: 33 }));
    const stored = JSON.parse(localStorage.getItem(GARDEN) as string);
    expect([stored.name, stored.widthFt]).toEqual(['Rose bed', 33]);
    expect(alertText()).toBe('');
  });

  /** Makes a store read what the browser holds, then has another tab save `text` before the app shows. */
  async function openLate(text: string) {
    vi.resetModules();
    const { App } = await import('./App');
    const { useGardenStore } = await import('../store/gardenStore');
    localStorage.setItem(GARDEN, text);
    await act(async () => {
      render(<App />);
    });
    await listened();
    return useGardenStore.getState;
  }

  it.each([
    ['a saved garden', async () => localStorage.setItem(GARDEN, await gardenText())],
    ['nothing saved', async () => {}],
  ])('that saves while this one is starting is not overwritten: %s', async (_, before) => {
    await before();
    const text = await gardenText({ name: 'Just changed' });
    const garden = await openLate(text);
    expect(garden().garden.name).toBe('Just changed');
    expect(localStorage.getItem(GARDEN)).toBe(text);
    expect(alertText()).toBe('');
  });

  it('hears nothing when this one opens, even if loading a garden changes it', async () => {
    const [a] = (await import('../model/cultivars')).getAllCultivars();
    const mine = { ...a, id: 'tomato.mine' };
    const bed = { id: 'bed', type: 'raised-bed', x: 1, y: 1, width: 4, length: 4, zIndex: 0 };
    const beds = ['bed', 'bed2'].map((id) => ({
      ...bed,
      id,
      label: 'Raised Bed',
      rotation: 0,
      parentId: null,
      container: true,
    }));
    const plant = { id: 'p', parentId: 'bed', cultivarId: mine.id, x: 2, y: 2, label: '' };
    const text = await gardenText({
      structures: beds,
      plantings: [{ ...plant, icon: null }],
      collection: [mine, { id: a.id }],
    });
    localStorage.setItem(GARDEN, text);
    localStorage.setItem(COLLECTION, JSON.stringify([mine, a]));
    const { garden } = await open();
    expect(localStorage.getItem(GARDEN)).toBe(text);
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
  });

  it('has its garden kept if this one has a change to save before hearing of it', async () => {
    const { garden } = await open();
    const text = await gardenText();
    localStorage.setItem(GARDEN, text);
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(text);
    expect(alertText()).toContain('“Rose bed”, can be read, but');
  });

  it("is followed though it saved another collection over this one's, which is kept once", async () => {
    const { garden } = await open();
    const [a, b, c] = (await import('../model/cultivars')).getAllCultivars();
    const full = fillStorage((key) => key === COLLECTION);
    const removal = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('no');
    });
    await act(async () => garden().setCollection([a, b]));
    full.mockRestore();
    localStorage.setItem(COLLECTION, JSON.stringify([c]));
    await rename(garden, 'Mine');
    removal.mockRestore();
    expect(alertText()).toContain('another tab has saved a different one');
    const ours = localStorage.getItem(GARDEN);
    for (const name of ['One', 'Two', 'Three']) {
      await saveElsewhere(await gardenText({ name, collection: [{ id: c.id }] }));
      expect(garden().garden.name).toBe(name);
      await rename(garden, `${name} more`);
    }
    await listened();
    expect(ids(garden)).toEqual([c.id]);
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(ours);
    expect(localStorage.getItem(`${GARDEN}-damaged-2`)).toBeNull();
    expect(alertText()).toContain('“Mine”, can be read, but');
    expect(alertText()).not.toContain('another tab');
  });

  it("can have its unreadable garden removed, and this one's untouched garden is stored again", async () => {
    localStorage.setItem(GARDEN, await gardenText({ name: 'My work' }));
    const { user } = await open();
    await saveElsewhere(await gardenText({ version: 2 }));
    await listened();
    await press(user, 'Remove it');
    await press(user, 'Remove');
    expect(localStorage.getItem(GARDEN)).toContain('My work');
  });

  it("never has its garden kept as this one's, whose collection is still unsaved", async () => {
    const { garden } = await open();
    const [a, b, c] = (await import('../model/cultivars')).getAllCultivars();
    const full = fillStorage((key) => key === COLLECTION);
    const removal = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('no');
    });
    await act(async () => garden().setCollection([a, b]));
    full.mockRestore();
    localStorage.setItem(COLLECTION, JSON.stringify([c]));
    await rename(garden, 'Mine');
    removal.mockRestore();
    const noRoom = fillStorage((key) => key.startsWith(`${GARDEN}-damaged`));
    await saveElsewhere(await gardenText({ name: 'One' }));
    noRoom.mockRestore();
    await saveElsewhere(await gardenText({ name: 'Two' }));
    expect(garden().garden.name).toBe('Mine');
    expect(ids(garden)).toEqual([a.id, b.id]);
    expect(alertText()).toContain('another tab has saved a different one');
  });

  it('is caught up with when this one is shown again, if nothing was heard', async () => {
    const { garden } = await open();
    localStorage.setItem(GARDEN, await gardenText());
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(garden().garden.name).toBe('Rose bed');
  });

  it('calls off a collection question asked about the garden it replaced', async () => {
    const { user, garden } = await open();
    const [a, b] = (await import('../model/cultivars')).getAllCultivars();
    await act(async () => garden().setCollection([a]));
    await load(user, await gardenText({ name: 'File', collection: [{ id: b.id }] }));
    expect(question()).toBeTruthy();
    await saveElsewhere(await gardenText());
    expect(question()).toBeNull();
    expect(garden().garden.name).toBe('Rose bed');
  });

  it("has its garden set aside when this one's is unsaved, and both are kept", async () => {
    const { garden } = await open();
    const full = fillStorage((key) => key === GARDEN);
    await rename(garden, 'Back yard');
    full.mockRestore();
    const older = await gardenText();
    const last = await gardenText({ name: 'Herb bed' });
    await saveElsewhere(older);
    await saveElsewhere(last);
    expect(garden().garden.name).toBe('Back yard');
    expect(alertText()).toContain("“Herb bed”, can be read, but isn't the one open here");
    await rename(garden, 'Front yard');
    expect(localStorage.getItem(GARDEN)).toContain('Front yard');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(last);
    expect(localStorage.getItem(`${GARDEN}-damaged-2`)).toBeNull();
  });

  it('has a garden from a newer version kept before this one saves over it', async () => {
    const { garden } = await open();
    const newer = await gardenText({ version: 2 });
    await saveElsewhere(newer);
    expect(garden().garden.name).toBe('My Garden');
    expect(alertText()).toContain('is from a newer version');
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBe(newer);
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
  });

  it('is followed again once it saves a garden that can be read', async () => {
    const { garden } = await open();
    await saveElsewhere(await gardenText({ version: 2 }));
    await saveElsewhere(await gardenText());
    await listened();
    expect(garden().garden.name).toBe('Rose bed');
    expect(alertText()).toBe('');
  });
});

describe('a custom cultivar whose id is not text', () => {
  it('is left out of a file, as it is of the stored collection', async () => {
    const { user, garden } = await open();
    const custom = { speciesId: 'tomato', name: 'Mine', color: '#123456' };
    await load(
      user,
      await gardenText({
        collection: [
          { ...custom, id: 7 },
          { ...custom, id: 'tomato.mine' },
        ],
      }),
    );
    expect(ids(garden)).toEqual(['tomato.mine']);
    expect(ids((await reload()).garden)).toEqual(['tomato.mine']);
  });
});

describe('a stored collection that is damaged', () => {
  it.each(['"half"', '[null]', '{"length":1}'])('leaves the app running: %s', async (text) => {
    localStorage.setItem(COLLECTION, text);
    const { garden } = await open();
    expect(garden().garden.collection).toEqual([]);
    expect(screen.getByText('Garden Planner')).toBeTruthy();
    expect(localStorage.getItem(COLLECTION)).toBe(text);
  });
});

describe('a first visit whose default garden is slow', () => {
  /** Opens the app as a deployed build on a first visit. `arrive` delivers the default garden. */
  async function firstVisit() {
    vi.stubEnv('PROD', true);
    const text = await gardenText({ name: 'Default' });
    let deliver = (_: Response) => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((done) => (deliver = done))),
    );
    const app = await open();
    const arrive = () =>
      act(async () => {
        deliver(new Response(text));
        await new Promise((done) => setTimeout(done, 20));
      });
    return { ...app, arrive };
  }

  it('opens it when nothing has been touched', async () => {
    const { garden, arrive } = await firstVisit();
    await arrive();
    expect(garden().garden.name).toBe('Default');
  });

  it('stores nothing until it arrives, so a visit cut short gets it on the next one', async () => {
    const cut = await firstVisit();
    expect(cut.garden().garden.name).toBe('My Garden');
    expect(localStorage.getItem(GARDEN)).toBeNull();
    expect(alertText()).toBe('');
    cleanup();
    const { garden, arrive } = await firstVisit();
    await arrive();
    expect(garden().garden.name).toBe('Default');
    expect(localStorage.getItem(GARDEN)).toContain('Default');
  });

  it('is fetched again on the next visit if it could not be', async () => {
    await open();
    expect(localStorage.getItem(GARDEN)).toBeNull();
    cleanup();
    const { garden, arrive } = await firstVisit();
    await arrive();
    expect(garden().garden.name).toBe('Default');
  });

  it('is still to come after a kept garden is removed', async () => {
    localStorage.setItem(`${GARDEN}-damaged`, 'half');
    const { user } = await firstVisit();
    await press(user, 'Remove it');
    await press(user, 'Remove');
    expect(localStorage.getItem(`${GARDEN}-damaged`)).toBeNull();
    expect(localStorage.getItem(GARDEN)).toBeNull();
  });

  it('saves every change at once, though it never arrives', async () => {
    const { garden } = await firstVisit();
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
    await rename(garden, 'My Garden');
    expect(localStorage.getItem(GARDEN)).toContain('My Garden');
    cleanup();
    const again = await firstVisit();
    await again.arrive();
    expect(again.garden().garden.name).toBe('My Garden');
  });

  it('keeps a change made meanwhile', async () => {
    const { garden, arrive } = await firstVisit();
    await rename(garden, 'Back yard');
    await arrive();
    expect(garden().garden.name).toBe('Back yard');
    expect(localStorage.getItem(GARDEN)).toContain('Back yard');
  });

  it('keeps a garden opened meanwhile', async () => {
    const { user, garden, arrive } = await firstVisit();
    await load(user, await gardenText());
    await arrive();
    expect(garden().garden.name).toBe('Rose bed');
  });

  it('keeps a collection chosen meanwhile', async () => {
    const { garden, arrive } = await firstVisit();
    const [a] = (await import('../model/cultivars')).getAllCultivars();
    await act(async () => garden().setCollection([a]));
    await arrive();
    expect(garden().garden.name).toBe('My Garden');
    expect(ids(garden)).toEqual([a.id]);
  });

  it('has the saved collection from the start, and in the default garden', async () => {
    const [a] = (await import('../model/cultivars')).getAllCultivars();
    localStorage.setItem(COLLECTION, JSON.stringify([a]));
    const { garden, arrive } = await firstVisit();
    expect(ids(garden)).toEqual([a.id]);
    await arrive();
    expect(garden().garden.name).toBe('Default');
    expect(ids(garden)).toEqual([a.id]);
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

  it("keeps an opened file's collection unsaved too, for the same reason", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, garden } = await open();
    const { getAllCultivars } = await import('../model/cultivars');
    const { replaceGarden } = await import('../utils/replaceGarden');
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    const stored = localStorage.getItem(COLLECTION);
    const next = { ...garden().garden, blueprint: loop as never };
    await act(async () => {
      await replaceGarden({ ...next, collection: getAllCultivars().slice(0, 2) }, 'file');
    });
    expect(alertText()).toContain('latest changes to the garden and collection');
    expect(alertText()).not.toContain('storage');
    expect(localStorage.getItem(COLLECTION)).toBe(stored);
    await user.click(dismiss());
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
    expect(alertText()).toContain("“Rose bed”, can be read, but isn't the one open here");
    expect(button('Download it')).toBeTruthy();
    await user.click(button('Remove it'));
    const asked = screen.getByRole('dialog').textContent;
    expect(asked).toContain('The garden “Rose bed” can be read,');
    expect(asked).toContain('may be the only copy');
    expect(asked).not.toContain('unreadable');
    await user.click(button('Cancel'));
    await listened();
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
    expect(alertText()).not.toContain('you can remove');
  });

  it("keep another tab's garden apart, removable, once there is room to save the open one", async () => {
    localStorage.setItem(GARDEN, HALF);
    const full = fillStorage((key) => key.startsWith(KEPT));
    const { user, garden } = await open();
    await user.click(button('Remove it'));
    const other = await gardenText();
    localStorage.setItem(GARDEN, other);
    await user.click(button('Remove'));
    await rename(garden, 'Back yard');
    expect(localStorage.getItem(GARDEN)).toBe(other);
    full.mockRestore();
    await rename(garden, 'Front yard');
    await listened();
    expect(localStorage.getItem(GARDEN)).toContain('Front yard');
    expect(localStorage.getItem(KEPT)).toBe(other);
    expect(alertText()).toContain('you can remove this copy');
    expect(button('Remove it')).toBeTruthy();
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
    const { useGardenStore } = await import('../store/gardenStore');
    await act(async () => {
      render(<App />);
    });
    await rename(useGardenStore.getState, 'Back yard');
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
    expect(saved.collection).toContainEqual(
      expect.objectContaining({ id: 'tomato.mine', color: '#123456' }),
    );
  });

  it('is kept with its plant when a file is loaded and the current collection kept', async () => {
    const { user, garden } = await open();
    const { getAllCultivars } = await import('../model/cultivars');
    const [a, b] = getAllCultivars();
    await act(async () => garden().setCollection([a, b]));
    await load(user, await customGarden());
    await press(user, KEEP);
    expect(ids(garden)).toEqual([a.id, b.id, 'tomato.mine']);
  });

  it("does not come back after a reload into a garden that didn't have it", async () => {
    const first = await open();
    await load(first.user, await customGarden('tomato.first'));
    await act(async () => first.garden().setCollection(first.garden().garden.collection));
    await load(first.user, await customGarden('tomato.second'));
    await press(first.user, USE_FILES);
    expect(ids(first.garden)).toEqual(['tomato.second']);
    cleanup();
    const again = await open();
    expect(ids(again.garden)).toEqual(['tomato.second']);
  });

  it('does not come back after a reload into a new garden started empty', async () => {
    const first = await open();
    await load(first.user, await customGarden());
    await act(async () => first.garden().setCollection(first.garden().garden.collection));
    vi.stubGlobal('confirm', () => true);
    await press(first.user, 'New');
    await press(first.user, 'Start with an empty collection');
    cleanup();
    expect(ids((await open()).garden)).toEqual([]);
  });
});

describe("loading a file whose collection isn't the open one", () => {
  /** Opens the app holding `mine`, and loads a file holding `theirs`. */
  async function loadOver(mine: object[], theirs: object[]) {
    const app = await open();
    await act(async () => app.garden().setCollection(mine as never));
    await load(app.user, await gardenText({ collection: theirs }));
    return app;
  }
  const builtins = async () => (await import('../model/cultivars')).getAllCultivars();
  const custom = { id: 'tomato.mine', speciesId: 'tomato', name: 'Mine', color: '#123456' };

  it.each([true, false])('asks when they are the same size (keep: %s)', async (keep) => {
    const [a, b, c, d] = await builtins();
    const app = await loadOver([a, b], [{ id: c.id }, { id: d.id }]);
    expect(app.garden().garden.name).toBe('My Garden');
    await press(app.user, keep ? KEEP : USE_FILES);
    expect(question()).toBeNull();
    expect(app.garden().garden.name).toBe('Rose bed');
    const left = keep ? [a.id, b.id] : [c.id, d.id];
    expect(ids(app.garden)).toEqual(left);
    expect(ids((await reload()).garden)).toEqual(left);
  });

  it("asks when a custom cultivar's data differs under the same id", async () => {
    const { user, garden } = await loadOver([custom], [{ ...custom, color: '#654321' }]);
    await press(user, KEEP);
    expect(garden().garden.name).toBe('Rose bed');
    expect(garden().garden.collection).toEqual([custom]);
  });

  it('does not ask when they hold the same, in any order', async () => {
    const [a] = await builtins();
    const { id, ...rest } = custom;
    // A stored collection may hold an older copy of a built-in cultivar.
    const { garden } = await loadOver(
      [custom, { ...a, name: 'Old name' }],
      [{ id: a.id }, { ...rest, id }],
    );
    expect(question()).toBeNull();
    expect(garden().garden.name).toBe('Rose bed');
  });

  const ways: [string, (user: Awaited<ReturnType<typeof open>>['user']) => Promise<void>][] = [
    ['Escape', (user) => user.keyboard('{Escape}')],
    ['the close button', (user) => press(user, 'Close')],
    ['Cancel', (user) => press(user, 'Cancel')],
    ['Enter, pressed at once', (user) => user.keyboard('{Enter}')],
  ];

  it.each(ways)('calls off the load on %s', async (_, callOff) => {
    const [a, b] = await builtins();
    const { user, garden } = await loadOver([a], [{ id: b.id }]);
    const before = garden().garden;
    const stored = JSON.stringify({ ...localStorage });
    expect(before.name).toBe('My Garden');
    await callOff(user);
    expect(question()).toBeNull();
    expect(garden().garden).toBe(before);
    expect(JSON.stringify({ ...localStorage })).toBe(stored);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Load' }));
  });

  it.each(ways)('calls off a new garden on %s', async (_, callOff) => {
    const [a] = await builtins();
    const { user, garden } = await open();
    await act(async () => garden().setCollection([a]));
    const before = garden().garden;
    const stored = JSON.stringify({ ...localStorage });
    vi.stubGlobal('confirm', () => true);
    await press(user, 'New');
    expect(question()?.textContent).toContain('1 cultivar.');
    await callOff(user);
    expect(question()).toBeNull();
    expect(garden().garden).toBe(before);
    expect(JSON.stringify({ ...localStorage })).toBe(stored);
  });

  it('keeps the whole collection in a new garden when asked to', async () => {
    const { user, garden } = await open();
    await act(async () => garden().setCollection([custom as never]));
    vi.stubGlobal('confirm', () => true);
    const before = garden().garden.id;
    await press(user, 'New');
    await press(user, KEEP);
    expect(garden().garden.id).not.toBe(before);
    expect(garden().garden.collection).toEqual([custom]);
    expect((await reload()).garden().garden.collection).toEqual([custom]);
  });

  it("says when the file's plants need its version of a cultivar being kept", async () => {
    const { createStructure } = await import('../model/types');
    const bed = createStructure({ type: 'raised-bed', x: 1, y: 1, width: 6, length: 6 });
    const plant = { id: 'p', parentId: bed.id, cultivarId: custom.id, x: 2, y: 2, label: '' };
    const { serializeGarden } = await import('../utils/file');
    const { blankGarden } = await import('../store/gardenStore');
    const { user, garden } = await open();
    await act(async () => garden().setCollection([custom as never]));
    const text = serializeGarden({
      ...blankGarden(),
      structures: [bed],
      plantings: [{ ...plant, icon: null }],
      collection: [{ ...custom, color: '#654321' } as never],
    });
    await load(user, text);
    expect(question()?.textContent).toContain('even if you keep your collection: Mine.');
    await press(user, KEEP);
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
