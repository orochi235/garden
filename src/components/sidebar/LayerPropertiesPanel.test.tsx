import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../../store/uiStore';
import { MenuBar } from '../MenuBar';
import { LayerPropertiesPanel } from './LayerPropertiesPanel';

afterEach(() => {
  vi.unstubAllEnvs();
  useUiStore.getState().setAppMode('garden');
});

const shown = (name: RegExp) => screen.queryByRole('button', { name }) !== null;

describe.each(['garden', 'nursery'] as const)('in the %s', (mode) => {
  it.each([
    ['shows the tools for working on the app in development', true],
    ['leaves them out of the built app, but not how labels are drawn', false],
  ])('%s', (_, dev) => {
    vi.stubEnv('DEV', dev);
    useUiStore.getState().setAppMode(mode);
    render(
      <>
        <MenuBar />
        <LayerPropertiesPanel />
      </>,
    );
    expect(shown(/^Labels and icons/)).toBe(true);
    expect(shown(/^Debug/)).toBe(dev);
    expect(shown(/^dev/)).toBe(dev);
  });
});
