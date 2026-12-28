import { asNodeId, type NodeId } from '@weasel-js/core';
import { useClipboardOps } from '@weasel-js/editing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createGardenClipboard } from '../actions/editing/gardenClipboard';
import { useKeyboardActionDispatch } from '../actions/useKeyboardActionDispatch';
import { createInsertAdapter } from '../canvas/adapters/insert';
import { GardenCanvas } from '../canvas/GardenCanvas';
import { loadFixtureFromUrl } from '../dev/fixtureLoader';
import { useActiveTheme } from '../hooks/useActiveTheme';
import { keepPlantedCustoms } from '../model/collection';
import { useGardenStore } from '../store/gardenStore';
import { type AppMode, useUiStore } from '../store/uiStore';
import { enterNursery } from '../utils/enterNursery';
import {
  autosave,
  carryStored,
  hasAutosave,
  loadPersistedCollection,
  welcomeSeen,
} from '../utils/file';
import { followOtherTabs } from '../utils/otherTabs';
import { seedFirstVisit } from '../utils/seedFirstVisit';
import { ActionNotice } from './ActionNotice';
import styles from './App.module.css';
import { KeepCollectionDialog } from './collection/KeepCollectionDialog';
import { DateBar } from './DateBar';
import { ErrorBoundary } from './ErrorBoundary';
import { LayerSelector } from './LayerSelector';
import { MenuBar } from './MenuBar';
import { ModeOnly } from './ModeOnly';
import { NurseryPalette } from './palette/NurseryPalette';
import { ObjectPalette } from './palette/ObjectPalette';
import type { PaletteEntry } from './palette/paletteData';
import { PlanScreen } from './plan/PlanScreen';
import { PlantsModal } from './plants/PlantsModal';
import { SaveNotice } from './SaveNotice';
import { StatusBar } from './StatusBar';
import { Sidebar } from './sidebar/Sidebar';
import { ViewToolbar } from './ViewToolbar';
import { WelcomeModal } from './WelcomeModal';

const MIN_PANEL = 160;
const MIN_LEFT_PANEL = 200;
const MAX_PANEL = 400;
const DEFAULT_PANEL = 240;

const INITIAL_SEARCH = typeof window === 'undefined' ? '' : window.location.search;
const INITIAL_PARAMS = new URLSearchParams(INITIAL_SEARCH);
const INITIAL_MODE_PARAM = INITIAL_PARAMS.get('mode');

export function App() {
  const garden = useGardenStore((s) => s.garden);
  const setCollection = useGardenStore((s) => s.setCollection);
  const appMode = useUiStore((s) => s.appMode);
  const setAppMode = useUiStore((s) => s.setAppMode);
  const planOpen = useUiStore((s) => s.planOpen);
  const plantsModalOpen = useUiStore((s) => s.plantsModalOpen);
  const collectionEditorOpen = useUiStore((s) => s.collectionEditorOpen);
  const [showWelcome, setShowWelcome] = useState(false);
  const { theme, prevTheme, layerFlip, transitionDuration } = useActiveTheme();
  const [leftWidth, setLeftWidth] = useState(DEFAULT_PANEL);
  const [rightWidths, setRightWidths] = useState<Record<AppMode, number>>({
    garden: DEFAULT_PANEL,
    nursery: DEFAULT_PANEL,
  });
  const rightWidth = rightWidths[appMode];
  const sidebar = useRef<HTMLDivElement>(null);
  const dragging = useRef<'left' | 'right' | null>(null);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);

  // In production there is no fixture loader, so we're always ready.
  // In dev, hold first render until the fixture check resolves — this
  // prevents the autosave garden from flashing before the fixture hydrates.
  const [fixtureReady, setFixtureReady] = useState<boolean>(import.meta.env.PROD);
  const fixtureLoadedRef = useRef(false);
  useEffect(() => {
    if (import.meta.env.PROD) return;
    loadFixtureFromUrl()
      .then((loaded) => {
        fixtureLoadedRef.current = loaded;
      })
      .finally(() => setFixtureReady(true));
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (appMode === 'nursery') {
      url.searchParams.set('mode', 'nursery');
    } else {
      url.searchParams.delete('mode');
    }
    const next = url.pathname + (url.search ? url.search : '') + url.hash;
    if (next !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.replaceState(null, '', next);
    }
  }, [appMode]);

  // Esc exits nursery mode unless something closer consumed it: popovers and
  // the armed cultivar listen on `document` (which fires first) and call
  // preventDefault.
  useEffect(() => {
    if (appMode !== 'nursery') return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (planOpen || plantsModalOpen || collectionEditorOpen) return;
      setAppMode('garden');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appMode, planOpen, plantsModalOpen, collectionEditorOpen, setAppMode]);

  useEffect(() => {
    // Skip the autosave/seed restore when a fixture was loaded — the fixture
    // already hydrated the store and we don't want the autosave to overwrite it.
    if (!fixtureReady) return;
    if (fixtureLoadedRef.current) {
      // Still wire up mode param and collection for fixture runs.
      if (INITIAL_MODE_PARAM === 'nursery') enterNursery();
      return;
    }

    // Before anything is saved, so that what another tab saved while this one was starting is open.
    const stopFollowing = followOtherTabs();

    // The garden store hydrates synchronously from localStorage during
    // its `create()` call (see initialGarden()), so first render already
    // shows the user's persisted garden — no flash. We only need the
    // network seed for first-time visitors with no autosave.
    const firstVisit = !hasAutosave();
    // Before the seed, which may take long enough for the gardener to start
    // work on a collection, or to open a garden with another.
    const persisted = loadPersistedCollection();
    if (persisted && persisted.length > 0) {
      const { garden } = useGardenStore.getState();
      setCollection(keepPlantedCustoms(persisted, garden));
      carryStored(garden, useGardenStore.getState().garden);
    }
    const seedPromise = firstVisit ? seedFirstVisit().catch(() => {}) : Promise.resolve();

    seedPromise.finally(() => {
      if (INITIAL_MODE_PARAM === 'nursery') enterNursery();
      if (
        (useGardenStore.getState().garden.collection ?? []).length === 0 &&
        INITIAL_PARAMS.toString() === '' &&
        !welcomeSeen()
      ) {
        setShowWelcome(true);
      }
    });
    return stopFollowing;
  }, [fixtureReady, setCollection]);

  useEffect(() => {
    // On the first run, `garden` is from before the effect above, which may have replaced it.
    if (garden && fixtureReady) autosave(useGardenStore.getState().garden);
  }, [garden, fixtureReady]);

  const insertAdapter = useMemo(() => createInsertAdapter(), []);
  const clipboardOps = useClipboardOps(insertAdapter, {
    getSelection: () => useUiStore.getState().selectedIds.map(asNodeId),
    onPaste: (newIds: NodeId[]) => insertAdapter.setSelection(newIds),
  });
  const clipboard = useMemo(() => createGardenClipboard(clipboardOps), [clipboardOps]);
  const actionCtx = useMemo(() => ({ clipboard }), [clipboard]);
  useKeyboardActionDispatch(actionCtx);

  // Garden palette drag: hand the gesture off to the canvas via a transient
  // ui slot. The garden canvas's `useGardenPaletteDropTool` watches
  // `palettePointerPayload`, owns ghost + threshold drag + commit, and reads
  // the canvas-owned local view (via `viewRef`) for screen→world math. App
  // doesn't read view here.
  const handlePaletteDragBegin = useCallback((entry: PaletteEntry, e: React.PointerEvent) => {
    useUiStore.getState().setPalettePointerPayload({
      entry,
      pointerEvent: e.nativeEvent,
    });
  }, []);

  // Seed-starting palette drag: hand the gesture off to the canvas via a
  // transient ui slot. The canvas's `usePaletteDropTool` watches
  // `palettePointerPayload`, owns ghost + threshold drag + commit, and reads
  // its own local view to compute world coordinates. App doesn't read the
  // canvas's view here.
  const handleSeedDragBegin = useCallback((entry: PaletteEntry, e: React.PointerEvent) => {
    if (entry.category !== 'plantings') return;
    useUiStore.getState().setPalettePointerPayload({
      entry,
      pointerEvent: e.nativeEvent,
    });
  }, []);

  const handleResizeStart = useCallback(
    (side: 'left' | 'right', e: React.MouseEvent) => {
      e.preventDefault();
      dragging.current = side;
      dragStartX.current = e.clientX;
      dragStartWidth.current = side === 'left' ? leftWidth : rightWidth;
    },
    [leftWidth, rightWidth],
  );

  useEffect(() => {
    function handleMouseMove(e: MouseEvent) {
      if (!dragging.current) return;
      const dx = e.clientX - dragStartX.current;
      const raw =
        dragging.current === 'left' ? dragStartWidth.current + dx : dragStartWidth.current - dx;
      if (dragging.current === 'left') {
        setLeftWidth(Math.min(MAX_PANEL, Math.max(MIN_LEFT_PANEL, raw)));
      } else {
        // Right sidebar can collapse fully: snap to 0 below MIN_PANEL/2.
        // Cap at DEFAULT_PANEL — the right panel can't grow past its initial size.
        const snapped = raw < MIN_PANEL / 2 ? 0 : Math.min(DEFAULT_PANEL, Math.max(MIN_PANEL, raw));
        const { appMode } = useUiStore.getState();
        setRightWidths((widths) => ({ ...widths, [appMode]: snapped }));
      }
    }

    function handleMouseUp() {
      dragging.current = null;
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  if (!fixtureReady) return null;

  const layerATheme = layerFlip ? theme : (prevTheme ?? theme);
  const layerBTheme = layerFlip ? (prevTheme ?? theme) : theme;
  const layerAOpacity = layerFlip ? 1 : 0;
  const layerBOpacity = layerFlip ? 0 : 1;

  return (
    <div
      className={styles.layout}
      style={{
        gridTemplateColumns: `${leftWidth}px 6px 1fr 6px ${rightWidth}px`,
        ['--left-panel-width' as string]: `${leftWidth + 6}px`,
        ['--theme-menu-text' as string]: theme.menuBarText,
        ['--theme-menu-title' as string]: theme.menuBarTitle,
        ['--theme-list-hover' as string]: theme.listHover,
        ['--theme-transition' as string]: `${transitionDuration} ease`,
      }}
    >
      <div
        className={styles.gradientLayer}
        style={{
          background: layerATheme.paletteBackground,
          opacity: layerAOpacity,
          transition: `opacity ${transitionDuration} ease`,
        }}
      />
      <div
        className={styles.gradientLayer}
        style={{
          background: layerBTheme.paletteBackground,
          opacity: layerBOpacity,
          transition: `opacity ${transitionDuration} ease`,
        }}
      />
      <div className={styles.menu}>
        <MenuBar />
      </div>
      <div className={styles.palette}>
        <ErrorBoundary label="Palette">
          {appMode === 'nursery' ? (
            <NurseryPalette onDragBegin={handleSeedDragBegin} />
          ) : (
            <ObjectPalette onDragBegin={handlePaletteDragBegin} />
          )}
        </ErrorBoundary>
      </div>
      <div
        className={`${styles.resizeHandle} ${styles.leftHandle}`}
        onMouseDown={(e) => handleResizeStart('left', e)}
      />
      <div className={styles.canvas}>
        {/* Separate boundaries: a crash in the layer widget's animation must
            not blank the canvas, and a canvas crash must leave the toolbar
            usable. */}
        <div className={styles.stage}>
          <ErrorBoundary label="Canvas">
            <GardenCanvas />
          </ErrorBoundary>
          <ViewToolbar />
          <ErrorBoundary label="Layer selector">
            <LayerSelector />
          </ErrorBoundary>
        </div>
        <ModeOnly mode="garden">
          <DateBar />
        </ModeOnly>
      </div>
      <div
        className={`${styles.resizeHandle} ${styles.rightHandle}`}
        onMouseDown={(e) => handleResizeStart('right', e)}
      />
      <div ref={sidebar} className={styles.sidebar} tabIndex={-1}>
        <ErrorBoundary label="Sidebar">
          <Sidebar />
        </ErrorBoundary>
      </div>
      <div className={styles.status}>
        <StatusBar>
          <ActionNotice returnFocus={sidebar} />
        </StatusBar>
      </div>
      {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}
      {planOpen && <PlanScreen returnFocus={sidebar} />}
      {plantsModalOpen && <PlantsModal />}
      <KeepCollectionDialog />
      <SaveNotice />
    </div>
  );
}
