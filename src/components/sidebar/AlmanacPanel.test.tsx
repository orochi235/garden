// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../../store/uiStore';
import { AlmanacPanel } from './AlmanacPanel';

afterEach(() => {
  cleanup();
  useUiStore.getState().reset();
});

describe('AlmanacPanel', () => {
  it('filters by cell size, season, and zone', () => {
    render(<AlmanacPanel />);
    for (const name of ['S', 'M', 'L', 'Cool', 'Warm']) {
      expect(screen.getByRole('checkbox', { name })).toBeDefined();
    }
    expect(screen.getByRole('spinbutton')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeDefined();
  });

  it('leaves location and frost dates to the Plan screen', () => {
    render(<AlmanacPanel />);
    expect(screen.queryByText('Last frost')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull();
  });
});
