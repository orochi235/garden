import { describe, expect, it } from 'vitest';
import { createSeedling, createTray } from '../model/nursery';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { deriveKeyboardTarget, matchShortcut, resolveAction } from './dispatch';
import { allActions } from './registry';
import type { ActionDescriptor, Shortcut } from './types';

describe('matchShortcut', () => {
  it('matches a simple key', () => {
    const shortcut: Shortcut = { key: 'r' };
    const event = new KeyboardEvent('keydown', { key: 'r' });
    expect(matchShortcut(event, shortcut)).toBe(true);
  });

  it('matches meta+key', () => {
    const shortcut: Shortcut = { key: 'z', meta: true };
    const event = new KeyboardEvent('keydown', { key: 'z', metaKey: true });
    expect(matchShortcut(event, shortcut)).toBe(true);
  });

  it('rejects when modifier missing', () => {
    const shortcut: Shortcut = { key: 'z', meta: true };
    const event = new KeyboardEvent('keydown', { key: 'z' });
    expect(matchShortcut(event, shortcut)).toBe(false);
  });

  it('rejects when extra modifier present', () => {
    const shortcut: Shortcut = { key: 'z' };
    const event = new KeyboardEvent('keydown', { key: 'z', metaKey: true });
    expect(matchShortcut(event, shortcut)).toBe(false);
  });

  it('matches shift+key', () => {
    const shortcut: Shortcut = { key: 'R', shift: true };
    const event = new KeyboardEvent('keydown', { key: 'R', shiftKey: true });
    expect(matchShortcut(event, shortcut)).toBe(true);
  });

  it.each([
    ['Z', { shift: false }, false],
    ['z', { shift: true }, true],
    ['Z', { shift: true }, true],
  ])('compares %s without case, and Shift by itself', (key, { shift }, shifted) => {
    const event = new KeyboardEvent('keydown', { key, metaKey: true, shiftKey: shift });
    expect(matchShortcut(event, { key: 'z', meta: true })).toBe(!shifted);
    expect(matchShortcut(event, { key: 'Z', meta: true, shift: true })).toBe(shifted);
  });

  it('compares longer names of keys as they are', () => {
    const event = new KeyboardEvent('keydown', { key: 'tab' });
    expect(matchShortcut(event, { key: 'Tab' })).toBe(false);
  });

  it('takes Ctrl alone where the shortcut asks for it', () => {
    const matches = (init: KeyboardEventInit) =>
      matchShortcut(new KeyboardEvent('keydown', { key: 'y', ...init }), { key: 'y', ctrl: true });
    expect(matches({ ctrlKey: true })).toBe(true);
    expect(matches({ metaKey: true })).toBe(false);
    expect(matches({})).toBe(false);
  });

  it('has no two actions for one key press, in any one view', () => {
    const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray' });
    const seedling = createSeedling({ cultivarId: 'basil', trayId: tray.id, row: 0, col: 0 });
    const views = [
      { appMode: 'garden', seedlings: [seedling] },
      { appMode: 'nursery', seedlings: [seedling] },
      { appMode: 'nursery', seedlings: [] },
    ] as const;
    const ctx = {
      clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => false },
    };
    /** The most of these that a key press could mean, whatever the view. */
    const mostAtOnce = (actions: ActionDescriptor[]) =>
      Math.max(
        ...views.map(({ appMode, seedlings }) => {
          const nursery = { trays: [tray], seedlings: [...seedlings] };
          useGardenStore.getState().loadGarden({ ...blankGarden(), nursery });
          useUiStore.getState().setAppMode(appMode);
          useUiStore.getState().setCurrentTrayId(tray.id);
          useUiStore.getState().setSelection([seedling.id]);
          return actions.filter((a) => !a.canExecute || a.canExecute(ctx)).length;
        }),
      );
    const modifiers = [false, true].flatMap((shiftKey) =>
      [false, true].flatMap((altKey) =>
        [{}, { metaKey: true }, { ctrlKey: true }].map((held) => ({ shiftKey, altKey, ...held })),
      ),
    );
    const keys = allActions.flatMap((a) => [a.shortcut ?? []].flat().map((s) => s.key));
    for (const key of new Set(keys.flatMap((k) => [k, k.toLowerCase(), k.toUpperCase()]))) {
      for (const held of modifiers) {
        const event = new KeyboardEvent('keydown', { key, ...held });
        const actions = allActions.filter((a) =>
          [a.shortcut ?? []].flat().some((s) => matchShortcut(event, s)),
        );
        if (actions.length < 2) continue;
        const ids = actions.map((a) => a.id);
        expect(mostAtOnce(actions), `${JSON.stringify({ key, ...held })}: ${ids}`).toBeLessThan(2);
      }
    }
  });
});

describe('resolveAction', () => {
  const deleteAction: ActionDescriptor = {
    id: 'editing.delete',
    label: 'Delete',
    scope: 'canvas',
    targets: ['selection'],
    execute: () => {},
  };

  const undoAction: ActionDescriptor = {
    id: 'editing.undo',
    label: 'Undo',
    shortcut: { key: 'z', meta: true },
    scope: 'global',
    targets: ['none'],
    execute: () => {},
  };

  it('resolves deepest matching scope first', () => {
    const structuresDelete: ActionDescriptor = {
      ...deleteAction,
      id: 'structures.delete',
      scope: 'structures',
      shortcut: { key: 'Backspace' },
    };
    const canvasDelete: ActionDescriptor = {
      ...deleteAction,
      shortcut: { key: 'Backspace' },
    };

    const event = new KeyboardEvent('keydown', { key: 'Backspace' });
    const activePath = ['structures', 'canvas', 'global'];
    const ctx = {
      clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
    };

    const result = resolveAction(event, activePath, [structuresDelete, canvasDelete], ctx);
    expect(result?.id).toBe('structures.delete');
  });

  it('bubbles up when canExecute rejects', () => {
    const structuresDelete: ActionDescriptor = {
      ...deleteAction,
      id: 'structures.delete',
      scope: 'structures',
      shortcut: { key: 'Backspace' },
      canExecute: () => false,
    };
    const canvasDelete: ActionDescriptor = {
      ...deleteAction,
      shortcut: { key: 'Backspace' },
    };

    const event = new KeyboardEvent('keydown', { key: 'Backspace' });
    const activePath = ['structures', 'canvas', 'global'];
    const ctx = {
      clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
    };

    const result = resolveAction(event, activePath, [structuresDelete, canvasDelete], ctx);
    expect(result?.id).toBe('editing.delete');
  });

  it('returns null when no action matches', () => {
    const event = new KeyboardEvent('keydown', { key: 'q' });
    const activePath = ['canvas', 'global'];
    const ctx = {
      clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
    };

    const result = resolveAction(event, activePath, [undoAction], ctx);
    expect(result).toBeNull();
  });
});

describe('deriveKeyboardTarget', () => {
  it('returns selection target for actions accepting selection', () => {
    const action: ActionDescriptor = {
      id: 'test',
      label: 'Test',
      scope: 'canvas',
      targets: ['selection', 'objects'],
      execute: () => {},
    };
    expect(deriveKeyboardTarget(action)).toEqual({ kind: 'selection' });
  });

  it('returns none target for global-only actions', () => {
    const action: ActionDescriptor = {
      id: 'test',
      label: 'Test',
      scope: 'global',
      targets: ['none'],
      execute: () => {},
    };
    expect(deriveKeyboardTarget(action)).toEqual({ kind: 'none' });
  });
});
