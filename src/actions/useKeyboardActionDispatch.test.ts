import { fireEvent, render, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal, useEscapeLayer } from '../components/modal/Modal';
import { createSeedling, createTray, setCell, type Tray } from '../model/nursery';
import { createPlanting, createStructure } from '../model/types';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { useKeyboardActionDispatch } from './useKeyboardActionDispatch';

function fireKey(key: string, opts: Partial<KeyboardEventInit> = {}) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...opts }));
}

describe('useKeyboardActionDispatch', () => {
  const mockClipboard = {
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    isEmpty: vi.fn(() => false),
  };

  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
    vi.clearAllMocks();
  });

  function setup() {
    return renderHook(() => useKeyboardActionDispatch({ clipboard: mockClipboard }));
  }

  it('dispatches undo on Cmd+Z', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);

    setup();
    fireKey('z', { metaKey: true });

    expect(useGardenStore.getState().garden.structures).toHaveLength(0);
  });

  it('dispatches selectAll on Cmd+A', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    useGardenStore.getState().addStructure({ type: 'pot', x: 5, y: 5, width: 2, length: 2 });
    useUiStore.getState().setActiveLayer('structures');

    setup();
    fireKey('a', { metaKey: true });

    expect(useUiStore.getState().selectedIds).toHaveLength(2);
  });

  it('dispatches delete on Backspace when objects selected', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    setup();
    fireKey('Backspace');

    expect(useGardenStore.getState().garden.structures).toHaveLength(0);
  });

  it('does not dispatch canvas-scoped actions when input is focused', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    setup();
    fireKey('Backspace');

    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
    document.body.removeChild(input);
  });

  it('does not intercept OS shortcuts when canvas is focused', () => {
    setup();

    const osShortcuts: KeyboardEventInit[] = [
      { key: 'Tab', metaKey: true }, // Cmd+Tab (app switcher)
      { key: 'Tab', metaKey: true, shiftKey: true }, // Cmd+Shift+Tab
      { key: 'q', metaKey: true }, // Cmd+Q (quit)
      { key: 'w', metaKey: true }, // Cmd+W (close window)
      { key: 'h', metaKey: true }, // Cmd+H (hide)
      { key: 'm', metaKey: true }, // Cmd+M (minimize)
      { key: ' ', metaKey: true }, // Cmd+Space (Spotlight)
      { key: 'Tab', altKey: true }, // Alt+Tab
      { key: 'F4', altKey: true }, // Alt+F4 (close, Windows)
      { key: 'l', metaKey: true }, // Cmd+L (address bar)
      { key: 't', metaKey: true }, // Cmd+T (new tab)
      { key: 'n', metaKey: true }, // Cmd+N (new window)
      { key: 'r', metaKey: true }, // Cmd+R (reload)
      { key: '0', metaKey: true }, // Cmd+0 (reset zoom)
      { key: 'y', metaKey: true }, // Cmd+Y (history, Chrome)
    ];

    for (const opts of osShortcuts) {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...opts });
      const prevented = !window.dispatchEvent(event);
      const label = [
        opts.metaKey && 'Cmd',
        opts.ctrlKey && 'Ctrl',
        opts.altKey && 'Alt',
        opts.shiftKey && 'Shift',
        opts.key,
      ]
        .filter(Boolean)
        .join('+');
      expect(prevented, `${label} should not be intercepted`).toBe(false);
    }
  });

  /** A selected structure, after one change there is to undo. */
  function selectedStructure() {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    useGardenStore.getState().addStructure({ type: 'pot', x: 5, y: 5, width: 2, length: 2 });
    useUiStore.getState().setActiveLayer('structures');
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);
    return id;
  }

  const openModal = () =>
    // biome-ignore lint/correctness/noChildrenProp: Modal's props require children.
    render(createElement(Modal, { title: 'Any', onClose: () => {}, children: null }));

  /** Whether the dispatcher left the key to the browser. */
  const untouched = (init: KeyboardEventInit) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));

  describe('Tab with the focus on a control', () => {
    const tab = { key: 'Tab' };
    /** Two buttons, and the dispatcher, with a structure selected. */
    function withButtons() {
      selectedStructure();
      setup();
      const button = (name: string) => createElement('button', { type: 'button', key: name }, name);
      const { getByRole } = render(createElement('div', {}, [button('one'), button('two')]));
      const [one, two] = ['one', 'two'].map((name) => getByRole('button', { name }));
      /** What a browser does on a click: the pointer first, and then the focus. */
      const press = (element: HTMLElement) => {
        fireEvent.pointerDown(element);
        element.focus();
      };
      return { one, two, press };
    }

    it('cycles the selection, however often, when a click put it there', () => {
      const { one, press } = withButtons();
      press(one);
      const seen = [1, 2].map(() => {
        expect(untouched(tab)).toBe(false);
        return useUiStore.getState().selectedIds[0];
      });
      expect(new Set(seen).size).toBe(2);
    });

    it('goes on cycling when that takes away the button that was clicked', () => {
      const { one, press } = withButtons();
      press(one);
      expect(untouched(tab)).toBe(false);
      one.blur();
      expect(document.activeElement).toBe(document.body);
      expect(untouched(tab)).toBe(false);
      expect(untouched(tab)).toBe(false);
    });

    it('moves on when the keyboard put it there, also after a click elsewhere', () => {
      const { one, two, press } = withButtons();
      press(one);
      fireKey('Enter');
      two.focus();
      expect(untouched(tab)).toBe(true);
      one.focus();
      expect(untouched(tab)).toBe(true);
    });

    it('cycles after a click on the control it is already on', () => {
      const { one } = withButtons();
      one.focus();
      expect(untouched(tab)).toBe(true);
      fireEvent.pointerDown(one);
      expect(untouched(tab)).toBe(false);
    });

    it('keeps to how it was when the window is left and entered again', () => {
      const { one, two, press } = withButtons();
      press(one);
      fireEvent.blur(window);
      fireEvent.focusIn(one);
      expect(untouched(tab)).toBe(false);
      // Tab from the address bar goes to a control with no key press on the page.
      fireEvent.blur(window);
      two.focus();
      expect(untouched(tab)).toBe(true);
    });
  });

  it('moves the focus on from a control, and after it has gone, until a click', () => {
    const id = selectedStructure();
    setup();
    const { getByRole, unmount } = render(createElement('button', { type: 'button' }, 'Any'));
    getByRole('button').focus();
    for (const shiftKey of [false, true]) expect(untouched({ key: 'Tab', shiftKey })).toBe(true);
    expect(useUiStore.getState().selectedIds).toEqual([id]);
    unmount();
    expect(document.activeElement).toBe(document.body);
    expect(untouched({ key: 'Tab' })).toBe(true);
    expect(useUiStore.getState().selectedIds).toEqual([id]);
    fireEvent.pointerDown(document.body);
    expect(untouched({ key: 'Tab' })).toBe(false);
    expect(useUiStore.getState().selectedIds).not.toEqual([id]);
  });

  describe('Tab with nothing focused', () => {
    const tab = { key: 'Tab' };

    it('moves on, on a new page', () => {
      const id = selectedStructure();
      setup();
      for (const shiftKey of [false, true]) expect(untouched({ ...tab, shiftKey })).toBe(true);
      expect(useUiStore.getState().selectedIds).toEqual([id]);
    });

    it('cycles the selection, however often, after a click on what takes no focus', () => {
      selectedStructure();
      setup();
      const button = render(createElement('button', { type: 'button' }, 'Any')).getByRole('button');
      button.focus();
      fireKey('Enter');
      fireEvent.pointerDown(document.body);
      button.blur();
      const seen = [1, 2, 3].map(() => {
        expect(untouched(tab)).toBe(false);
        return useUiStore.getState().selectedIds[0];
      });
      expect(seen[0]).not.toBe(seen[1]);
      expect(seen[0]).toBe(seen[2]);
    });

    it.each([
      ['the keyboard', true],
      ['the pointer', false],
    ])('after a dialog is closed by %s, takes that for how it got there', (_, byKeyboard) => {
      selectedStructure();
      setup();
      const dialog = openModal();
      const close = dialog.getByRole('button', { name: 'Close' });
      // Opened by a click, and then reached the other way.
      fireEvent.pointerDown(document.body);
      if (byKeyboard) {
        close.focus();
        fireEvent.keyDown(close, { key: 'Enter' });
      } else {
        fireEvent.keyDown(document.body, tab);
        close.focus();
        fireEvent.pointerDown(close);
      }
      dialog.unmount();
      expect(document.activeElement).toBe(document.body);
      expect(untouched(tab)).toBe(byKeyboard);
    });
  });

  describe('in the tray view', () => {
    /** Two trays of two seedlings, the first of them open, and a selected bed out of sight. */
    function openTray() {
      const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
      const trays = ['t1', 't2'].map((id) => {
        let tray: Tray = { ...createTray({ rows: 1, cols: 2, cellSize: 'medium', label: id }), id };
        const seedlings = [0, 1].map((col) => {
          const seedling = createSeedling({ cultivarId: 'basil', trayId: id, row: 0, col });
          tray = setCell(tray, 0, col, { state: 'sown', seedlingId: seedling.id });
          return seedling;
        });
        return { tray, seedlings };
      });
      useGardenStore.getState().loadGarden({
        ...blankGarden(),
        structures: [bed],
        plantings: [createPlanting({ parentId: bed.id, cultivarId: 'basil', x: 1, y: 1 })],
        nursery: { trays: trays.map((t) => t.tray), seedlings: trays.flatMap((t) => t.seedlings) },
      });
      const ui = useUiStore.getState();
      ui.setActiveLayer('plantings');
      ui.setAppMode('nursery');
      ui.setCurrentTrayId('t1');
      setup();
      return { bed, ids: trays[0].seedlings.map((s) => s.id) };
    }
    const garden = () => useGardenStore.getState().garden;
    const selected = () => useUiStore.getState().selectedIds;

    it("selects the current tray's seedlings on Cmd+A, and deletes them", () => {
      const { ids } = openTray();
      const { structures, plantings } = garden();
      fireKey('a', { metaKey: true });
      expect(selected()).toEqual(ids);
      fireKey('Delete');
      expect(garden().nursery.seedlings.map((s) => s.trayId)).toEqual(['t2', 't2']);
      expect(garden().nursery.trays[0].slots.map((s) => s.state)).toEqual(['empty', 'empty']);
      expect(garden()).toMatchObject({ structures, plantings });
      fireKey('z', { metaKey: true });
      expect(garden().nursery.seedlings).toHaveLength(4);
      expect(useUiStore.getState()).toMatchObject({ appMode: 'nursery', currentTrayId: 't1' });
      expect(selected()).toEqual(ids);
    });

    it('never deletes what is in the garden', () => {
      const { bed } = openTray();
      const before = garden();
      useUiStore.getState().setSelection([bed.id, before.plantings[0].id]);
      fireKey('Delete');
      expect(garden()).toBe(before);
      expect(useGardenStore.getState().canUndo()).toBe(false);
    });

    it('leaves Tab to the browser, and Cmd+V when there is nothing to paste', () => {
      openTray();
      fireEvent.pointerDown(document.body);
      expect(untouched({ key: 'Tab' })).toBe(true);
      expect(untouched({ key: 'Tab', shiftKey: true })).toBe(true);
      mockClipboard.isEmpty.mockReturnValueOnce(true);
      expect(untouched({ key: 'v', metaKey: true })).toBe(true);
      expect(selected()).toEqual([]);
      expect(mockClipboard.paste).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['Cmd+Shift+Z', { key: 'z', metaKey: true, shiftKey: true }],
    ['Ctrl+Shift+Z on Windows', { key: 'Z', ctrlKey: true, shiftKey: true }],
    ['Ctrl+Y', { key: 'y', ctrlKey: true }],
  ])('redoes on %s', (_, init) => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    useGardenStore.getState().undo();
    setup();
    expect(untouched(init)).toBe(false);
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
  });

  it('leaves the garden and the keys alone while any modal is open', () => {
    const id = selectedStructure();
    const before = useGardenStore.getState().garden;
    setup();
    const outer = openModal();
    const inner = openModal();
    const keys = [{ key: 'Delete' }, { key: 'z', metaKey: true }, { key: 'Tab' }];
    for (const init of keys) expect(untouched(init), init.key).toBe(true);
    inner.unmount();
    for (const init of keys) expect(untouched(init), init.key).toBe(true);
    expect(useGardenStore.getState().garden).toBe(before);
    expect(useUiStore.getState().selectedIds).toEqual([id]);
    outer.unmount();

    fireEvent.pointerDown(document.body);
    expect(untouched({ key: 'Tab' })).toBe(false);
    expect(useUiStore.getState().selectedIds).not.toEqual([id]);
    expect(untouched({ key: 'z', metaKey: true })).toBe(false);
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
    useUiStore.getState().select(id);
    expect(untouched({ key: 'Delete' })).toBe(false);
    expect(useGardenStore.getState().garden.structures).toHaveLength(0);
  });

  it('keeps working under an Escape layer that is not a modal', () => {
    selectedStructure();
    setup();
    renderHook(() => useEscapeLayer(() => {}));
    fireKey('Delete');
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
  });

  it('records one undo step for a delete', () => {
    useGardenStore.getState().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useUiStore.getState().select(id);

    setup();
    fireKey('Backspace');

    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.structures).toHaveLength(0);
  });

  it('records one undo step for duplicating several objects, and puts no copy just over another', () => {
    const { addStructure, addZone, canUndo, loadGarden, undo } = useGardenStore.getState();
    const objects = () => {
      const { structures, zones } = useGardenStore.getState().garden;
      return [...structures, ...zones];
    };
    addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    addStructure({ type: 'pot', x: 10, y: 0, width: 2, length: 2 });
    addZone({ x: 0, y: 10, width: 4, length: 4 });
    loadGarden(useGardenStore.getState().garden);
    const before = objects().map((o) => o.id);
    useUiStore.getState().setSelection(before);
    setup();
    fireKey('d', { metaKey: true });
    const copies = objects().filter((o) => !before.includes(o.id));
    expect(copies.map((o) => o.label)).toEqual(['Raised Bed 2', 'Pot 2', 'Zone 2']);
    expect(useUiStore.getState().selectedIds).toEqual(copies.map((o) => o.id));
    undo();
    expect(objects().map((o) => o.id)).toEqual(before);
    expect(canUndo()).toBe(false);

    fireKey('d', { metaKey: true });
    useUiStore.getState().setSelection(before);
    fireKey('d', { metaKey: true });
    const places = objects().map(({ x, y }) => `${x},${y}`);
    expect(places).toHaveLength(9);
    expect(new Set(places).size).toBe(9);
  });

  it('records no undo step for turning what does not turn', () => {
    const { addStructure, canUndo, garden, loadGarden } = useGardenStore.getState();
    const seedling = createSeedling({ cultivarId: 'basil', trayId: null, row: null, col: null });
    loadGarden({ ...garden, nursery: { trays: [], seedlings: [seedling] } });
    setup();
    useUiStore.getState().select(seedling.id);
    fireKey('r');
    expect(canUndo()).toBe(false);

    addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 2 });
    loadGarden(useGardenStore.getState().garden);
    useUiStore.getState().select(useGardenStore.getState().garden.structures[0].id);
    useUiStore.getState().setLayerLocked('structures', true);
    fireKey('r');
    expect(canUndo()).toBe(false);
  });
});
