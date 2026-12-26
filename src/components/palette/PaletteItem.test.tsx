import { fireEvent, render } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../../store/uiStore';
import { PaletteItem, PlantingChildRow, PlantingLeafRow } from './PaletteItem';
import type { PaletteEntry } from './paletteData';

beforeAll(() => {
  // jsdom doesn't implement getContext. Stub a minimal 2D context so the
  // SmallPlantIcon paint effect doesn't blow up; we don't assert on rendering.
  const noop = () => {};
  const stub2d = {
    scale: noop,
    clearRect: noop,
    save: noop,
    restore: noop,
    translate: noop,
    fillRect: noop,
    beginPath: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    drawImage: noop,
    fillText: noop,
    measureText: () => ({ width: 0 }),
    setTransform: noop,
    transform: noop,
    rotate: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    canvas: {} as unknown as HTMLCanvasElement,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
  };
  HTMLCanvasElement.prototype.getContext = (() =>
    stub2d as unknown as CanvasRenderingContext2D) as unknown as HTMLCanvasElement['getContext'];
});

const entry: PaletteEntry = {
  id: 'tomato',
  name: 'Tomato',
  category: 'plantings',
  speciesId: 'tomato',
  speciesName: 'Tomato',
  varietyLabel: 'Tomato',
  type: 'planting',
  defaultWidth: 0,
  defaultLength: 0,
  color: '#ff0000',
};

describe('PlantingLeafRow arming', () => {
  beforeEach(() => {
    useUiStore.getState().reset();
  });

  it('does not arm when not in nursery mode', () => {
    useUiStore.getState().setAppMode('garden');
    const { container } = render(<PlantingLeafRow entry={entry} onDragBegin={() => {}} />);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(useUiStore.getState().armedCultivarId).toBeNull();
  });

  it('arms on click in nursery mode', () => {
    useUiStore.getState().setAppMode('nursery');
    const { container } = render(<PlantingLeafRow entry={entry} onDragBegin={() => {}} />);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(useUiStore.getState().armedCultivarId).toBe('tomato');
  });

  it('disarms when clicking the same armed entry again', () => {
    useUiStore.getState().setAppMode('nursery');
    useUiStore.getState().setArmedCultivarId('tomato');
    const { container } = render(<PlantingLeafRow entry={entry} onDragBegin={() => {}} />);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(useUiStore.getState().armedCultivarId).toBeNull();
  });

  it('switches arm to different cultivar', () => {
    useUiStore.getState().setAppMode('nursery');
    useUiStore.getState().setArmedCultivarId('basil');
    const { container } = render(<PlantingLeafRow entry={entry} onDragBegin={() => {}} />);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(useUiStore.getState().armedCultivarId).toBe('tomato');
  });

  it.each([
    { name: 'top-level row', Row: PlantingLeafRow },
    { name: 'row in a group', Row: PlantingChildRow },
  ])('disarms the row clicked, not another sowing of its cultivar ($name)', ({ Row }) => {
    useUiStore.getState().setAppMode('nursery');
    const rows = [entry, { ...entry, planEntryId: 'e1' }, { ...entry, planEntryId: 'e2' }];
    const { container } = render(
      rows.map((e) => <Row key={e.planEntryId ?? ''} entry={e} onDragBegin={() => {}} />),
    );
    const [plain, first, second] = container.children;
    const armed = () => {
      const ui = useUiStore.getState();
      return [ui.armedCultivarId, ui.armedPlanEntryId];
    };
    const ringed = () => [...container.children].filter((row) => /rowArmed/.test(row.className));

    fireEvent.click(first);
    expect(armed()).toEqual(['tomato', 'e1']);
    expect(ringed()).toEqual([first]);
    fireEvent.click(second);
    expect(armed()).toEqual(['tomato', 'e2']);
    fireEvent.click(plain);
    expect(armed()).toEqual(['tomato', null]);
    expect(ringed()).toEqual([plain]);
    fireEvent.click(second);
    fireEvent.click(second);
    expect(armed()).toEqual([null, null]);
    expect(ringed()).toEqual([]);
  });
});

describe('a structure in the palette', () => {
  const bed: PaletteEntry = {
    id: 'raised-bed',
    name: 'Raised Bed',
    category: 'structures',
    type: 'raised-bed',
    defaultWidth: 4,
    defaultLength: 8,
    color: '#8B6914',
  };

  it('shows that it is armed in any mode, and a second click disarms it', () => {
    useUiStore.getState().setViewMode('select');
    const { getByRole } = render(<PaletteItem entry={bed} onDragBegin={() => {}} />);
    const button = getByRole('button');
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(useUiStore.getState().plottingTool).toBeNull();
  });
});
