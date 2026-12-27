import { render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../store/uiStore';
import { GardenCanvas } from './GardenCanvas';

const drawTrays = vi.hoisted(() => vi.fn(() => null));
vi.mock('./NurseryCanvas', () => ({ NurseryCanvas: drawTrays }));

beforeAll(() => {
  // jsdom lacks ResizeObserver; useCanvasSize needs it. Stub minimally.
  if (typeof ResizeObserver === 'undefined') {
    (globalThis as { ResizeObserver: unknown }).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe('GardenCanvas', () => {
  it('mounts without console errors', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<GardenCanvas />);
    unmount();
    expect(errSpy).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("doesn't draw again when only the app around it renders, as when a dialog opens", () => {
    useUiStore.getState().setAppMode('nursery');
    const { rerender } = render(<GardenCanvas />);
    drawTrays.mockClear();
    rerender(<GardenCanvas />);
    expect(drawTrays).not.toHaveBeenCalled();
    useUiStore.getState().reset();
  });
});
