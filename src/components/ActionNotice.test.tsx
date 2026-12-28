import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trackFocusOrigin } from '../actions/focusOrigin';
import { createSeedling, createTray, setCell } from '../model/nursery';
import { createPlanting, createStructure } from '../model/types';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { ActionNotice } from './ActionNotice';
import { Sidebar } from './sidebar/Sidebar';

const store = () => useGardenStore.getState();
const ui = () => useUiStore.getState();
const plantings = () => store().garden.plantings;

function Page() {
  const sidebar = useRef<HTMLDivElement>(null);
  return (
    <>
      <button type="button">Before</button>
      <button type="button">After</button>
      <ActionNotice returnFocus={sidebar} />
      <div ref={sidebar} tabIndex={-1} data-testid="sidebar">
        <Sidebar />
      </div>
    </>
  );
}

const notice = () => screen.getByTestId('notice');
const text = () => notice().querySelector('p')?.textContent;
const button = (name: string) => screen.getByRole('button', { name });
const hasFocusInSidebar = () => screen.getByTestId('sidebar').contains(document.activeElement);

/** Opens a bed with one plant in it, and a tray of two seedlings, and moves both of those. */
function plantOut() {
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const old = createPlanting({ parentId: bed.id, cultivarId: 'basil', x: 1, y: 1 });
  let tray = createTray({ rows: 1, cols: 2, cellSize: 'medium', label: 'Tray 1' });
  const seedlings = [0, 1].map((col) =>
    createSeedling({ cultivarId: 'tomato', trayId: tray.id, row: 0, col }),
  );
  for (const [col, { id }] of seedlings.entries()) {
    tray = setCell(tray, 0, col, { state: 'sown', seedlingId: id });
  }
  store().loadGarden({
    ...blankGarden(),
    structures: [bed],
    plantings: [{ ...old, id: 'old', plantedOn: '2027-04-01' }],
    nursery: { trays: [tray], seedlings },
  });
  ui().setAppMode('nursery');
  ui().setCurrentTrayId(tray.id);
  const ids = seedlings.map((s) => s.id);
  const plantIds = store().plantOut(ids, bed.id, null, '2027-05-04');
  ui().setNotice({ text: '2 planted in Raised Bed 2', plantIds });
  return plantIds;
}

beforeEach(() => {
  localStorage.clear();
  ui().reset();
});
afterEach(() => vi.useRealTimers());

/** For the tests of how long it stays. user-event waits for real timers. */
const fakeTime = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it('says what was planted, with Show and Undo', async () => {
  render(<Page />);
  // There before it has anything to say, or a screen reader may miss it.
  expect(screen.getByRole('status').childNodes).toHaveLength(0);
  let ids: string[] = [];
  act(() => {
    ids = plantOut();
  });
  expect(screen.getByRole('status').textContent).toContain('2 planted in Raised Bed 2');
  expect(document.activeElement).toBe(document.body);

  await userEvent.setup().click(button('Show'));
  expect(ui()).toMatchObject({ appMode: 'garden', selectedIds: ids, notice: null });
  expect(screen.getByRole('status').childNodes).toHaveLength(0);
  expect(hasFocusInSidebar()).toBe(true);
});

it('takes back the move on Undo', async () => {
  render(<Page />);
  act(() => void plantOut());
  await userEvent.setup().click(button('Undo'));
  expect(plantings().map((p) => p.id)).toEqual(['old']);
  expect(store().garden.nursery.seedlings).toHaveLength(2);
  expect([ui().notice, ui().appMode]).toEqual([null, 'nursery']);
  expect(hasFocusInSidebar()).toBe(true);
});

it('goes away at the next change, and after 10 seconds', () => {
  fakeTime();
  render(<Page />);
  act(() => void plantOut());
  wait(9_900);
  expect(text()).toBe('2 planted in Raised Bed 2');
  wait(200);
  expect(ui().notice).toBeNull();
  expect(screen.queryByTestId('notice')).toBeNull();

  const changes: (() => void)[] = [
    () => store().removePlanting('old'),
    () => store().undo(),
    // These two leave no change to undo, or no step to undo it with.
    () => store().checkpoint(),
    () => store().applyGardenPatch({ name: 'New name' }),
  ];
  for (const change of changes) {
    act(() => void plantOut());
    expect(notice()).toBeDefined();
    act(change);
    expect(screen.queryByTestId('notice')).toBeNull();
  }
});

it('stays while the focus is in it or the pointer is over it, and 10 seconds more', () => {
  fakeTime();
  render(<Page />);
  act(() => void plantOut());
  wait(9_000);
  act(() => button('Undo').focus());
  wait(60_000);
  fireEvent.pointerEnter(notice());
  act(() => button('Undo').blur());
  wait(60_000);
  fireEvent.pointerLeave(notice());
  wait(9_900);
  expect(notice()).toBeDefined();
  wait(200);
  expect(screen.queryByTestId('notice')).toBeNull();
});

it('waits for someone going about by Tab', () => {
  fakeTime();
  render(<Page />);
  act(() => void plantOut());
  // The first goes to it, and these are after it has been left.
  fireEvent.keyDown(document.body, { key: 'Tab' });
  act(() => button('Show').blur());
  for (let i = 0; i < 4; i++) {
    wait(6_000);
    fireEvent.keyDown(document.body, { key: 'Tab' });
  }
  expect(notice()).toBeDefined();
  wait(10_100);
  expect(screen.queryByTestId('notice')).toBeNull();
});

it('goes before a click on Undo counts when a date being typed is saved by it', async () => {
  render(<Page />);
  act(() => {
    plantOut();
    ui().setAppMode('garden');
    ui().select('old');
  });
  const date = screen.getByLabelText<HTMLInputElement>('Planted date');
  act(() => date.focus());
  fireEvent.keyDown(date, { key: '1' });
  fireEvent.input(date, { target: { value: '2027-04-12' } });

  const undo = button('Undo');
  await userEvent.setup().click(undo);
  // The date is saved, and neither it nor the move is undone.
  expect(plantings().find((p) => p.id === 'old')?.plantedOn).toBe('2027-04-12');
  expect(plantings()).toHaveLength(3);
  expect(ui().notice).toBeNull();
  // A click on the button that is no longer there does nothing either.
  fireEvent.click(undo);
  expect(plantings()).toHaveLength(3);
  act(() => store().undo());
  act(() => store().undo());
  expect(plantings().map((p) => [p.id, p.plantedOn])).toEqual([['old', '2027-04-01']]);
});

it("takes back a change that isn't the garden's by its own undo, and shows no plants for it", async () => {
  render(<Page />);
  act(() => void plantOut());
  const undo = vi.fn();
  act(() => ui().setNotice({ text: 'Ordered: Basil', plantIds: [], undo }));
  expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
  await userEvent.setup().click(button('Undo'));
  expect(undo).toHaveBeenCalledOnce();
  expect(ui().notice).toBeNull();
  // The garden's own last step is left alone.
  expect(plantings()).toHaveLength(3);
});

it('hands on the focus when a key takes the notice away', () => {
  render(<Page />);
  act(() => void plantOut());
  act(() => button('Show').focus());
  act(() => store().undo());
  expect(screen.queryByTestId('notice')).toBeNull();
  expect(hasFocusInSidebar()).toBe(true);
});

describe('by keyboard', () => {
  let stop: () => void;
  beforeEach(() => {
    stop = trackFocusOrigin();
  });
  afterEach(() => stop());

  /** Has the message come while the focus is on "Before", put there by a key or by a click. */
  async function start(how: 'key' | 'click') {
    const user = userEvent.setup();
    render(<Page />);
    if (how === 'click') await user.click(button('Before'));
    else await user.tab();
    expect(document.activeElement).toBe(button('Before'));
    act(() => void plantOut());
    return user;
  }

  it('is the next thing Tab reaches, once, and goes on from where the focus was', async () => {
    const user = await start('key');
    await user.tab();
    expect(document.activeElement).toBe(button('Show'));
    await user.tab();
    expect(document.activeElement).toBe(button('Undo'));
    await user.tab();
    expect(document.activeElement).toBe(button('After'));
    await user.tab({ shift: true });
    await user.tab();
    expect(document.activeElement).toBe(button('After'));
  });

  it('goes back to where the focus was with Shift+Tab', async () => {
    const user = await start('key');
    await user.tab();
    await user.tab();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(button('Show'));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(button('Before'));
  });

  it('leaves Tab alone after a click', async () => {
    const user = await start('click');
    await user.tab();
    expect(document.activeElement).toBe(button('After'));
  });

  it('takes Tab again for the next message', async () => {
    const user = await start('key');
    await user.tab();
    await user.tab();
    await user.tab();
    act(() => ui().setNotice({ text: 'Ordered: Basil', plantIds: [], undo: () => {} }));
    await user.tab();
    expect(document.activeElement).toBe(button('Undo'));
  });
});

it('has nothing to undo where nothing was done', () => {
  render(<Page />);
  act(() => ui().setNotice({ text: 'Tray 1 is full.', plantIds: [], undo: null }));
  expect(screen.getByRole('status').textContent).toBe('Tray 1 is full.');
});
