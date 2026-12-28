import { inReadingOrder, type Seedling } from '../../model/nursery';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionDescriptor, Shortcut } from '../types';

/** The seedlings in the tray on the screen, as it is read, and in the garden view none. */
export function seedlingsHere(): Seedling[] {
  const { appMode, currentTrayId } = useUiStore.getState();
  if (appMode !== 'nursery' || !currentTrayId) return [];
  const { seedlings } = useGardenStore.getState().garden.nursery;
  return seedlings.filter((s) => s.trayId === currentTrayId).sort(inReadingOrder);
}

/** The next seedling, or the one before. */
const along = (dir: 1 | -1) => (here: Seedling[], from: Seedling) => here[here.indexOf(from) + dir];

/** The nearest seedling in the next row that has any, or in the one before. */
const across = (dir: 1 | -1) => (here: Seedling[], from: Seedling) => {
  const [rowFrom, colFrom] = [from.row ?? 0, from.col ?? 0];
  const rank = ({ row, col }: Seedling) => [
    ((row ?? 0) - rowFrom) * dir,
    Math.abs((col ?? 0) - colFrom),
  ];
  return here
    .filter((s) => rank(s)[0] > 0)
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1])[0];
};

/** Selects the seedling that `next` finds from the last one selected, or the first if none is. */
function step(next: ReturnType<typeof along>, isAdding: boolean): void {
  const here = seedlingsHere();
  const { selectedIds, setSelection } = useUiStore.getState();
  const inTray = selectedIds.filter((id) => here.some((s) => s.id === id));
  const from = here.find((s) => s.id === inTray.at(-1));
  const to = from ? (next(here, from) ?? from) : here[0];
  setSelection(isAdding ? [...inTray.filter((id) => id !== to.id), to.id] : [to.id]);
}

const stepAction = (
  id: string,
  label: string,
  key: Shortcut['key'],
  next: ReturnType<typeof along>,
): ActionDescriptor[] =>
  [false, true].map((shift) => ({
    id: `editing.${id}${shift ? 'Adding' : ''}`,
    label: shift ? `Add ${label} to selection` : `Select ${label}`,
    shortcut: { key, shift },
    scope: 'canvas',
    targets: ['none'],
    canExecute: () => seedlingsHere().length > 0,
    execute: () => step(next, shift),
  }));

/** The arrow keys in the tray view. Left and right reach every seedling in the tray. */
export const stepSeedlingActions: ActionDescriptor[] = [
  ...stepAction('nextSeedling', 'next seedling', 'ArrowRight', along(1)),
  ...stepAction('prevSeedling', 'previous seedling', 'ArrowLeft', along(-1)),
  ...stepAction('seedlingBelow', 'seedling below', 'ArrowDown', across(1)),
  ...stepAction('seedlingAbove', 'seedling above', 'ArrowUp', across(-1)),
];
