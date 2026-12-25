import type { Plan } from '@eric/planner';
import { useId, useMemo, useState } from 'react';
import { getAllCultivars } from '../../model/cultivars';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { modalStyles, useEscapeLayer } from '../modal/Modal';
import styles from './PlanScreen.module.css';

/** Searches the built-in cultivars and the garden's collection, and stays open as crops are added. */
export function CropPicker({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const id = useId();
  const collection = useGardenStore((s) => s.garden.collection);
  const addEntries = usePlanStore((s) => s.addEntries);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  useEscapeLayer(onClose);

  const all = useMemo(() => {
    // Built-in last, to win over a collection's own copy, as everywhere else.
    const byId = new Map([...(collection ?? []), ...getAllCultivars()].map((c) => [c.id, c]));
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [collection]);
  const wanted = query.trim().toLowerCase();
  const matches = all.filter((c) => c.name.toLowerCase().includes(wanted));
  const active = matches[highlight];

  const inPlan = new Map<string, number>();
  for (const e of plan.entries) inPlan.set(e.cultivarId, (inPlan.get(e.cultivarId) ?? 0) + 1);

  function add(cultivar: (typeof all)[number]) {
    addEntries(plan.id, [{ cultivarId: cultivar.id, cropId: cultivar.speciesId }]);
  }

  return (
    <div className={styles.picker}>
      <div className={styles.pickerHeader}>
        <input
          // biome-ignore lint/a11y/noAutofocus: opening the search is asking to type in it.
          autoFocus
          className={styles.search}
          role="combobox"
          aria-label="Search crops"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={active ? `${id}-${active.id}` : undefined}
          placeholder="Search crops…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlight(0);
          }}
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step) {
              e.preventDefault();
              setHighlight(Math.min(matches.length - 1, Math.max(0, highlight + step)));
            } else if (e.key === 'Enter' && active) {
              e.preventDefault();
              add(active);
            }
          }}
        />
        <button type="button" className={modalStyles.button} onClick={onClose}>
          Done
        </button>
      </div>
      <div className={styles.results} id={`${id}-list`} role="listbox" aria-label="Crops">
        {matches.map((c, i) => {
          const count = inPlan.get(c.id);
          return (
            <button
              key={c.id}
              id={`${id}-${c.id}`}
              type="button"
              role="option"
              aria-selected={i === highlight}
              tabIndex={-1}
              className={styles.result}
              ref={i === highlight ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined}
              // Keeps the focus in the search box.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(c)}
            >
              {c.name}
              {count && (
                <span className={styles.added}>
                  {count === 1 ? 'In plan' : `In plan ×${count}`}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {matches.length === 0 && <p className={styles.empty}>No crops match.</p>}
    </div>
  );
}
