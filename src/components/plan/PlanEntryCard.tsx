import {
  type EntryFlag,
  type Method,
  type PlanEntry,
  type PlannedEntry,
  type PlannedStep,
  timingFor,
} from '@eric/planner';
import { useEffect, useId, useRef } from 'react';
import { modalStyles } from '../modal/Modal';
import { formatDate } from '../schedule/scheduleViewModel';
import styles from './PlanScreen.module.css';

const OUTDOOR_STEPS = ['transplant', 'sow-outdoors', 'plant-out'];

function flagText(flag: EntryFlag, zone: string | null): string {
  return {
    'needs-date': "Set a planting date to see this crop's schedule.",
    'outside-window': 'Outside the usual window for your frost dates.',
    'after-window': 'Later than the dates our sources give.',
    'not-hardy': `Won't survive a zone ${zone} winter outdoors.`,
    'frost-any-month': 'It can freeze in any month here. Be ready to cover this.',
    'no-timing': 'No timing data for this crop.',
  }[flag];
}

interface Props {
  planned: PlannedEntry;
  name: string;
  zone: string | null;
  planYear: number;
  onChange: (patch: Partial<Pick<PlanEntry, 'method' | 'outdoorDate'>>) => void;
  onRemove: () => void;
}

export function PlanEntryCard({ planned, name, zone, planYear, onChange, onRemove }: Props) {
  const titleId = useId();
  const { entry, method, steps, flags, hasIdealDate } = planned;
  const crop = timingFor(entry.cropId, entry.cultivarId);
  const methods = Object.keys(crop?.methods ?? {}) as Method[];
  const outdoor = steps.find((s) => OUTDOOR_STEPS.includes(s.actionId));
  const methodLabel = (m: Method) =>
    ({
      indoors: 'Start indoors',
      direct: 'Sow outdoors',
      plant: `Plant ${crop?.methods.plant?.material ?? 'seeds'}`,
    })[m];

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.cardHeader}>
        <h3 id={titleId} className={styles.cardTitle}>
          {name}
        </h3>
        {method && methods.length > 1 && (
          <label className={styles.inline}>
            Method
            <select
              value={method}
              onChange={(e) => {
                const chosen = e.target.value as Method;
                onChange({ method: chosen === crop?.defaultMethod ? undefined : chosen });
              }}
            >
              {methods.map((m) => (
                <option key={m} value={m}>
                  {methodLabel(m)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className={modalStyles.button} onClick={onRemove}>
          Remove
        </button>
      </div>

      {flags.map((flag) => (
        <p key={flag} className={flag === 'after-window' ? styles.note : styles.warning}>
          {flagText(flag, zone)}
        </p>
      ))}

      {method && (
        <ul className={styles.steps}>
          {steps
            .filter((s) => s !== outdoor)
            .map((step) => (
              <Step key={step.actionId} step={step} planYear={planYear} />
            ))}
          {/* Present even with no date yet, so the field survives the first one typed. */}
          <li key="outdoor" className={stepClass(outdoor)}>
            <span>{outdoor?.label ?? 'Planting date'}</span>
            <DateField
              label={outdoor ? `${outdoor.label} date` : 'Planting date'}
              value={outdoor?.date ?? entry.outdoorDate ?? ''}
              onChange={(outdoorDate) => onChange({ outdoorDate })}
            />
            {outdoor && <Basis step={outdoor} planYear={planYear} />}
            {outdoor?.midpoint && <MidpointNote step={outdoor} />}
            {entry.outdoorDate && (
              <button
                type="button"
                className={styles.reset}
                onClick={() => onChange({ outdoorDate: undefined })}
              >
                {hasIdealDate ? 'Reset to ideal date' : 'Clear date'}
              </button>
            )}
          </li>
        </ul>
      )}
    </article>
  );
}

/** An order that can still be used isn't dimmed. */
function stepClass(step: PlannedStep | undefined): string {
  const past = step?.past && !step.overdue;
  return `${styles.step}${past ? ` ${styles.past}` : ''}`;
}

function Step({ step, planYear }: { step: PlannedStep; planYear: number }) {
  return (
    <li className={stepClass(step)}>
      <span>{step.label}</span>
      <span className={styles.date}>
        {step.overdue ? 'Order now' : formatDate(step.date, planYear)}
      </span>
      <Basis step={step} planYear={planYear} />
      {step.midpoint && <MidpointNote step={step} />}
    </li>
  );
}

/** Says a date is not one any source picked. */
function MidpointNote({ step }: { step: PlannedStep }) {
  return (
    <span className={styles.midpoint}>
      {step.actionId === 'sow'
        ? 'Our sources give a range of weeks indoors. This date uses the middle.'
        : 'Our sources give a range. This date is the middle of it.'}
    </span>
  );
}

/** How the date was counted, and the days it could be when there is more than one. */
function Basis({ step, planYear }: { step: PlannedStep; planYear: number }) {
  return (
    <span className={styles.basis}>
      {step.basis}
      {step.earliest !== step.latest &&
        ` (${formatDate(step.earliest, planYear)} to ${formatDate(step.latest, planYear)})`}
    </span>
  );
}

/**
 * A date input that reports whole dates, and `undefined` when cleared. A date
 * half typed reports nothing. Uncontrolled, so that typing isn't overwritten.
 */
function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (date: string | undefined) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.value !== value) ref.current.value = value;
  }, [value]);

  // An empty value is a cleared field, unless the browser says part of a date is in it.
  const cleared = (input: HTMLInputElement) => input.value === '' && !input.validity.badInput;

  return (
    <input
      ref={ref}
      type="date"
      className={styles.dateInput}
      aria-label={label}
      defaultValue={value}
      onChange={(e) => {
        const input = e.target;
        if (cleared(input)) {
          onChange(undefined);
          input.value = value;
        } else if (/^[1-9]\d{3}-/.test(input.value)) {
          // A year being typed passes through 0002, 0020, and 0202.
          onChange(input.value);
        }
      }}
      onBlur={(e) => {
        // Emptying the last part of a half-typed date sends no change event.
        if (cleared(e.target) && value) onChange(undefined);
        e.target.value = value;
      }}
    />
  );
}
