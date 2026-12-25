import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { instantiatePreset, TRAY_CATALOG } from '../model/trayCatalog';
import { useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { TraySwitcher } from './TraySwitcher';

describe('TraySwitcher', () => {
  beforeEach(() => {
    localStorage.clear();
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
  });

  // The popover answers Escape itself, so left open it would take the Plan screen's first one.
  it('closes the tray schedule when the Plan screen opens', async () => {
    const tray = instantiatePreset(TRAY_CATALOG[0].id);
    if (!tray) throw new Error('no preset');
    useGardenStore.getState().addTray(tray);
    useUiStore.getState().setCurrentTrayId(tray.id);
    render(<TraySwitcher onOpenCustomBuilder={() => {}} />);
    const button = screen.getByRole('button', { name: 'Tray schedule' });
    await userEvent.setup().click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    act(() => useUiStore.getState().setPlanOpen(true));
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
