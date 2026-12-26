import { EMPTY_CLIMATE } from '@eric/planner';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { instantiatePreset, TRAY_CATALOG } from '../model/trayCatalog';
import { useGardenStore } from '../store/gardenStore';
import { usePlanStore } from '../store/planStore';
import { useUiStore } from '../store/uiStore';
import { TraySwitcher } from './TraySwitcher';

describe('TraySwitcher', () => {
  beforeEach(() => {
    localStorage.clear();
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    usePlanStore.setState({ plans: [], currentPlanId: null });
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

  /** The tray schedule, open on a tray of basil, with frost dates set. */
  async function openSchedule() {
    const tray = instantiatePreset(TRAY_CATALOG[0].id);
    if (!tray) throw new Error('no preset');
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil');
    useUiStore.getState().setCurrentTrayId(tray.id);
    const plan = usePlanStore.getState().createPlan();
    usePlanStore.getState().updatePlan(plan.id, {
      climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
    });
    render(<TraySwitcher onOpenCustomBuilder={() => {}} />);
    const button = screen.getByRole('button', { name: 'Tray schedule' });
    fireEvent.click(button);
    return { tray, button };
  }

  it('opens the same schedule, larger, in a dialog that stays', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { tray, button } = await openSchedule();
      fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
      fireEvent.click(screen.getByRole('button', { name: 'Larger' }));
      expect(button.getAttribute('aria-expanded')).toBe('false');
      const dialog = screen.getByRole('dialog', { name: `${tray.label} schedule` });
      expect(
        within(dialog).getByRole('tab', { name: 'Calendar' }).getAttribute('aria-selected'),
      ).toBe('true');
      expect(within(dialog).queryByRole('button', { name: 'Larger' })).toBeNull();
      // The popover goes away by itself after ten seconds.
      act(() => vi.advanceTimersByTime(20_000));
      expect(dialog.isConnected).toBe(true);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(dialog.isConnected).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("dates a tray's seedlings by their own sowing, as started indoors", async () => {
    await openSchedule();
    const { id: planId, year } = usePlanStore.getState().plans[0];
    const basil = { cultivarId: 'basil', cropId: 'basil' };
    act(() => {
      const plans = usePlanStore.getState();
      plans.addEntries(planId, [basil, basil]);
      const [, second] = usePlanStore.getState().plans[0].entries;
      plans.updateEntry(planId, second.id, { method: 'direct', outdoorDate: `${year}-06-15` });
      useGardenStore.setState(({ garden }) => ({
        garden: {
          ...garden,
          nursery: {
            ...garden.nursery,
            seedlings: garden.nursery.seedlings.map((s) => ({ ...s, planEntryId: second.id })),
          },
        },
      }));
    });
    expect(screen.getByText('Jun 8').parentElement?.textContent).toContain('Harden off');
    expect(screen.getByText('Jun 15').parentElement?.textContent).toContain('Transplant outdoors');
  });

  it("closes a day's details on the first Escape, and the popover on the next", async () => {
    const { button } = await openSchedule();
    fireEvent.click(screen.getByRole('tab', { name: 'Calendar' }));
    fireEvent.click(screen.getAllByTitle(/^Basil · Order/)[0]);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Schedule details' })).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
