import { useEffect, useMemo, useRef, useState } from 'react';
import { zoomToTray } from '../actions/view/resetView';
import { instantiatePreset, TRAY_CATALOG } from '../model/trayCatalog';
import { useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { CloseButton, useEscapeLayer } from './modal/Modal';
import { ScheduleModal } from './schedule/ScheduleModal';
import type { ScheduleTab } from './schedule/ScheduleTabs';
import { ScheduleView } from './schedule/ScheduleView';
import styles from './TraySwitcher.module.css';

interface Props {
  onOpenCustomBuilder: () => void;
}

export function TraySwitcher({ onOpenCustomBuilder }: Props) {
  const trays = useGardenStore((s) => s.garden.nursery.trays);
  const addTray = useGardenStore((s) => s.addTray);
  const currentTrayId = useUiStore((s) => s.currentTrayId);
  const setCurrentTrayId = useUiStore((s) => s.setCurrentTrayId);
  const [open, setOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  /** The tab the larger schedule opened on, while it is open. */
  const [enlargedTab, setEnlargedTab] = useState<ScheduleTab | null>(null);
  const tray = trays.find((t) => t.id === currentTrayId);
  // Subscribe to the seedlings array reference (stable across unrelated
  // updates), then derive the per-tray slice + plants list with useMemo so
  // the array identity doesn't churn on every render — `useSyncExternalStore`
  // would otherwise loop "result of getSnapshot should be cached".
  const allSeedlings = useGardenStore((s) => s.garden.nursery.seedlings);
  const trayPlants = useMemo(() => {
    if (!tray) return [];
    return allSeedlings
      .filter((sd) => sd.trayId === tray.id)
      .map((sd) => ({ id: sd.id, cultivarId: sd.cultivarId }));
  }, [allSeedlings, tray]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEscapeLayer(() => setOpen(false), open);
  useEscapeLayer(() => setScheduleOpen(false), scheduleOpen);

  const current = trays.find((t) => t.id === currentTrayId);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // The popover's "frost dates" button opens the Plan screen. Left open behind
  // it, the popover would take the screen's first Escape.
  const planOpen = useUiStore((s) => s.planOpen);
  useEffect(() => {
    if (planOpen) setScheduleOpen(false);
  }, [planOpen]);

  // Auto-dismiss the schedule popover after 10s.
  useEffect(() => {
    if (!scheduleOpen) return;
    const timer = window.setTimeout(() => setScheduleOpen(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [scheduleOpen]);

  function handleNewFromPreset(presetId: string) {
    const tray = instantiatePreset(presetId);
    if (!tray) return;
    addTray(tray);
    setCurrentTrayId(tray.id);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={styles.switcher}>
      <button
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Tray: {current?.label ?? '(none)'} <span aria-hidden>▾</span>
      </button>
      {tray && (
        <button
          type="button"
          className={styles.trigger}
          onClick={() => setScheduleOpen((v) => !v)}
          aria-expanded={scheduleOpen}
        >
          Tray schedule
        </button>
      )}
      {scheduleOpen && tray && (
        <div className={styles.schedulePopover}>
          <CloseButton className={styles.scheduleClose} onClick={() => setScheduleOpen(false)} />
          <ScheduleView
            plants={trayPlants}
            onEnlarge={(tab) => {
              setScheduleOpen(false);
              setEnlargedTab(tab);
            }}
          />
        </div>
      )}
      {enlargedTab && tray && (
        <ScheduleModal
          name={tray.label}
          plants={trayPlants}
          tab={enlargedTab}
          onClose={() => setEnlargedTab(null)}
        />
      )}
      {open && (
        <div className={styles.menu} role="menu">
          {trays.length > 0 && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>Your Trays</div>
              {trays.map((t) => (
                <button
                  key={t.id}
                  role="menuitem"
                  className={styles.item}
                  onClick={() => {
                    setCurrentTrayId(t.id);
                    zoomToTray(t.id);
                    setOpen(false);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <div className={styles.section}>
            <div className={styles.sectionLabel}>New from preset</div>
            {TRAY_CATALOG.map((p) => (
              <button
                key={p.id}
                role="menuitem"
                className={styles.item}
                onClick={() => handleNewFromPreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className={styles.section}>
            <button
              role="menuitem"
              className={styles.item}
              onClick={() => {
                setOpen(false);
                onOpenCustomBuilder();
              }}
            >
              Custom tray<span aria-hidden>…</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
