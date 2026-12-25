import {
  type Plan,
  PlanFormatError,
  type PlannedEntry,
  planEntry,
  timingFor,
  toSchedule,
} from '@eric/planner';
import { useEffect, useMemo, useState } from 'react';
import { getCultivar } from '../../model/cultivars';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan, usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { downloadPlan, openPlanFile } from '../../utils/planFile';
import { ConfirmDialog, Modal, modalStyles } from '../modal/Modal';
import { CalendarView } from '../schedule/calendar/CalendarView';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { ListView } from '../schedule/ListView';
import { formatDate } from '../schedule/scheduleViewModel';
import { ClimateForm } from './ClimateForm';
import { CropPicker } from './CropPicker';
import { PlanEntryCard } from './PlanEntryCard';
import styles from './PlanScreen.module.css';
import { stationName } from './stationName';

const TABS = ['Crops', 'By date', 'Calendar'] as const;
type Tab = (typeof TABS)[number];

/** The season plan, filling the window. There is always a plan to work on. */
export function PlanScreen() {
  const setOpen = useUiStore((s) => s.setPlanOpen);
  const plan = useCurrentPlan();
  const [tab, setTab] = useState<Tab>('Crops');

  useEffect(() => {
    // Asked of the store, so a repeated effect doesn't make a second plan.
    if (!plan && usePlanStore.getState().plans.length === 0) usePlanStore.getState().createPlan();
  }, [plan]);

  return (
    <Modal title="Season plan" onClose={() => setOpen(false)} className={styles.dialog}>
      <div className={styles.screen}>
        {plan && (
          <>
            <PlanToolbar plan={plan} />
            <PlanSettings key={plan.id} plan={plan} />
            <div className={styles.tabs} role="tablist">
              {TABS.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  className={styles.tab}
                  onClick={() => setTab(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <div role="tabpanel" aria-label={tab}>
              <PlanContents key={plan.id} plan={plan} tab={tab} />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Which plan is on the screen, and what can be done with it. */
function PlanToolbar({ plan }: { plan: Plan }) {
  const plans = usePlanStore((s) => s.plans);
  const { selectPlan, createPlan, copyToYear, deletePlan, updatePlan, addPlan } =
    usePlanStore.getState();
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...plans].sort((a, b) => a.year - b.year || a.name.localeCompare(b.name)),
    [plans],
  );

  function finishRename() {
    if (renaming?.name.trim()) updatePlan(renaming.id, { name: renaming.name.trim() });
    setRenaming(null);
  }

  // Not async before the picker: the browser only allows it straight from the click.
  function open() {
    setOpenError(null);
    openPlanFile().then(
      (opened) => {
        if (opened) addPlan(opened);
      },
      (error) => {
        setOpenError(error instanceof PlanFormatError ? error.message : "Couldn't open that file.");
      },
    );
  }

  const button = (label: string, onClick: () => void, disabled?: boolean) => (
    <button type="button" className={modalStyles.button} onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );

  return (
    <div className={styles.toolbar}>
      {renaming?.id === plan.id ? (
        <label className={styles.inline}>
          Plan name
          <input
            // biome-ignore lint/a11y/noAutofocus: the person just asked to type a name here.
            autoFocus
            className={styles.name}
            value={renaming.name}
            onChange={(e) => setRenaming({ id: plan.id, name: e.target.value })}
            onBlur={finishRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') finishRename();
              if (e.key === 'Escape') {
                e.preventDefault();
                setRenaming(null);
              }
            }}
          />
        </label>
      ) : (
        <label className={styles.inline}>
          Plan
          <select
            className={styles.name}
            value={plan.id}
            onChange={(e) => selectPlan(e.target.value)}
          >
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {button('Rename', () => setRenaming({ id: plan.id, name: plan.name }))}
      {button('New plan', () => createPlan())}
      {button(
        'Copy to a new year',
        () => copyToYear(plan.id, plan.year + 1),
        plan.year >= MAX_YEAR,
      )}
      {button('Open', open)}
      {button('Download', () => downloadPlan(plan))}
      {button('Delete', () => setDeleting(true))}
      {openError && (
        <p role="alert" className={styles.error}>
          {openError}
        </p>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete plan?"
          onClose={() => setDeleting(false)}
          actions={
            <>
              {button('Cancel', () => setDeleting(false))}
              <button
                type="button"
                className={`${modalStyles.button} ${modalStyles.primary}`}
                onClick={() => {
                  setDeleting(false);
                  deletePlan(plan.id);
                }}
              >
                Delete plan
              </button>
            </>
          }
        >
          “{plan.name}” and its crops will be deleted. This can't be undone.
        </ConfirmDialog>
      )}
    </div>
  );
}

// The years a saved plan can hold.
const MIN_YEAR = 1001;
const MAX_YEAR = 9998;

/** The plan's year, order lead, and climate. Its state is one plan's: key it by plan. */
function PlanSettings({ plan }: { plan: Plan }) {
  const { setYear, updatePlan } = usePlanStore.getState();
  const { climate } = plan;
  const [expanded, setExpanded] = useState(
    () =>
      !climate.lastFrost &&
      !climate.firstFrost &&
      !climate.zone &&
      climate.frostPattern === 'seasonal',
  );

  const summary = [
    climate.placeLabel && stationName(climate.placeLabel),
    climate.lastFrost && `Last frost ${formatDate(`${plan.year}-${climate.lastFrost}`)}`,
    climate.firstFrost && `First frost ${formatDate(`${plan.year}-${climate.firstFrost}`)}`,
    climate.frostPattern === 'frost-free' && 'Frost-free',
    climate.frostPattern === 'any-month' && 'Frost in any month',
    climate.zone && `Zone ${climate.zone}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div>
      <div className={styles.settings}>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: WholeNumber renders the input. */}
        <label className={styles.inline}>
          Year
          <WholeNumber
            value={plan.year}
            min={MIN_YEAR}
            max={MAX_YEAR}
            onChange={(year) => setYear(plan.id, year)}
          />
        </label>
        {/* biome-ignore lint/a11y/noLabelWithoutControl: WholeNumber renders the input. */}
        <label className={styles.inline}>
          Order seeds
          <WholeNumber
            value={plan.orderLeadWeeks}
            min={0}
            max={26}
            onChange={(orderLeadWeeks) => updatePlan(plan.id, { orderLeadWeeks })}
          />
          weeks ahead
        </label>
        <button
          type="button"
          className={`${modalStyles.button} ${styles.summary}`}
          aria-expanded={expanded}
          onClick={() => setExpanded((is) => !is)}
        >
          {summary || 'Set your frost dates'}
          <span aria-hidden="true"> {expanded ? '▴' : '▾'}</span>
        </button>
      </div>
      {expanded && (
        <div className={styles.climate}>
          <ClimateForm
            climate={climate}
            onChange={(next) => updatePlan(plan.id, { climate: next })}
          />
        </div>
      )}
    </div>
  );
}

/** A field that reports only whole numbers in range; anything else changes nothing. */
function WholeNumber({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [seen, setSeen] = useState(value);
  // A new value from outside replaces whatever is half-typed.
  if (value !== seen) {
    setSeen(value);
    setDraft(String(value));
  }

  return (
    <input
      className={styles.number}
      inputMode="numeric"
      size={String(max).length}
      value={draft}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const next = Number(text);
        if (!/^\d+$/.test(text) || next < min || next > max) return;
        setSeen(next);
        onChange(next);
      }}
      onBlur={() => setDraft(String(value))}
    />
  );
}

function PlanContents({ plan, tab }: { plan: Plan; tab: Tab }) {
  const collection = useGardenStore((s) => s.garden.collection);
  const { updateEntry, removeEntry } = usePlanStore.getState();
  const [adding, setAdding] = useState(false);
  const today = todayIso();

  const planned: PlannedEntry[] = useMemo(
    () =>
      plan.entries.map((entry) =>
        planEntry(entry, {
          climate: plan.climate,
          year: plan.year,
          orderLeadWeeks: plan.orderLeadWeeks,
          today,
          timingFor,
        }),
      ),
    [plan, today],
  );
  const schedule = useMemo(() => toSchedule(planned), [planned]);
  const plantsById = useMemo(() => {
    const nameOf = (id: string) =>
      (getCultivar(id) ?? collection?.find((c) => c.id === id))?.name ?? id;
    return new Map(
      plan.entries.map((e) => [
        e.id,
        { id: e.id, cultivarId: e.cultivarId, label: nameOf(e.cultivarId) },
      ]),
    );
  }, [plan.entries, collection]);

  if (tab === 'Crops') {
    return (
      <div className={styles.crops}>
        {adding ? (
          <CropPicker plan={plan} onClose={() => setAdding(false)} />
        ) : (
          <button type="button" className={modalStyles.button} onClick={() => setAdding(true)}>
            + Add crops
          </button>
        )}
        {plan.entries.length === 0 && (
          <p className={styles.empty}>No crops yet. Add some to see their dates.</p>
        )}
        <div className={styles.cards}>
          {planned.map((p) => (
            <PlanEntryCard
              key={p.entry.id}
              planned={p}
              name={plantsById.get(p.entry.id)?.label ?? p.entry.cultivarId}
              zone={plan.climate.zone}
              onChange={(patch) => updateEntry(plan.id, p.entry.id, patch)}
              onRemove={() => removeEntry(plan.id, p.entry.id)}
            />
          ))}
        </div>
      </div>
    );
  }

  if (schedule.actions.length === 0) {
    return <p className={styles.empty}>No dated steps yet.</p>;
  }
  return tab === 'By date' ? (
    <div className={styles.byDate}>
      <ListView schedule={schedule} plantsById={plantsById} mode="by-date" />
    </div>
  ) : (
    <CalendarView
      key={plan.year}
      schedule={schedule}
      plantsById={plantsById}
      className={styles.calendar}
      nameBars
    />
  );
}
