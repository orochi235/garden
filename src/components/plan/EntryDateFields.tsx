import { type Method, type PlanEntry, type PlannedEntry, timingFor } from '@eric/planner';
import { type ReactNode, useEffect, useRef } from 'react';
import { outdoorStep } from '../../model/placedPlantSchedule';
import styles from './EntryDateFields.module.css';

export type EntryPatch = Partial<
  Pick<PlanEntry, 'method' | 'outdoorDate' | 'outDate' | 'orderedOn'>
>;

interface Props {
  planned: PlannedEntry;
  onChange: (patch: EntryPatch) => void;
}

/** How and when a plan entry's crop goes outdoors, and comes out, to edit in a sidebar. */
export function EntryDateFields({
  planned,
  hasOut,
  onChange,
}: Props & {
  /** Whether to have the day out of the ground, which plants already planted don't take. */
  hasOut: boolean;
}) {
  return (
    <div className={styles.fields}>
      <MethodField planned={planned} onChange={onChange} className={styles.field} />
      {planned.method && (
        <div className={styles.field}>
          <OutdoorDate planned={planned} onChange={onChange} />
        </div>
      )}
      {hasOut && planned.out && (
        <div className={styles.field}>
          <OutDate planned={planned} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

/** Nothing, for a crop with one method or none. */
export function MethodField({ planned, onChange, className }: Props & { className?: string }) {
  const { entry, method } = planned;
  const crop = timingFor(entry.cropId, entry.cultivarId);
  const methods = Object.keys(crop?.methods ?? {}) as Method[];
  if (!method || methods.length < 2) return null;
  const methodLabel = (m: Method) =>
    ({
      indoors: 'Start indoors',
      direct: 'Sow outdoors',
      plant: `Plant ${crop?.methods.plant?.material ?? 'seeds'}`,
    })[m];
  return (
    <label className={className}>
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
  );
}

/** The outdoor step's name, its date, and a way back from a date set by hand, for the caller to lay out. */
export function OutdoorDate({ planned, onChange, children }: Props & { children?: ReactNode }) {
  const { entry, hasIdealDate } = planned;
  const outdoor = outdoorStep(planned);
  return (
    <>
      <span>{outdoor?.label ?? 'Planting date'}</span>
      <DateField
        label={outdoor ? `${outdoor.label} date` : 'Planting date'}
        value={outdoor?.date ?? entry.outdoorDate ?? ''}
        onChange={(outdoorDate) => onChange({ outdoorDate })}
      />
      {children}
      {entry.outdoorDate && (
        <button
          type="button"
          className={styles.reset}
          onClick={() => onChange({ outdoorDate: undefined })}
        >
          {hasIdealDate ? 'Reset to ideal date' : 'Clear date'}
        </button>
      )}
    </>
  );
}

/** "Out of the ground about", as an estimate never reads like a fact. */
export const outLabel = (isEstimate: boolean) =>
  isEstimate ? 'Out of the ground about' : 'Out of the ground';

/** The day the crop comes out of the ground, how it was counted, and a way back to the estimate. */
export function OutDate({ planned, onChange }: Props) {
  const { entry, out } = planned;
  if (!out) return null;
  return (
    <>
      <span>{outLabel(out.date !== undefined && !out.byHand)}</span>
      <DateField
        label="Out of the ground date"
        value={out.date ?? ''}
        onChange={(outDate) => onChange({ outDate })}
      />
      <span className={styles.basis}>{out.date ? out.basis : 'Stays until you say'}</span>
      {out.ignored && (
        <span className={styles.warning}>
          Your date is no later than the day it goes in, so it isn’t used.
        </span>
      )}
      {entry.outDate && (
        <button
          type="button"
          className={styles.reset}
          onClick={() => onChange({ outDate: undefined })}
        >
          {out.hasEstimate ? 'Reset to estimate' : 'Clear date'}
        </button>
      )}
    </>
  );
}

/**
 * A date input that reports whole dates, and `undefined` when cleared. A date
 * half typed reports nothing. Uncontrolled, so that typing isn't overwritten.
 */
export function DateField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (date: string | undefined) => void;
  disabled?: boolean;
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
      className={styles.date}
      aria-label={label}
      disabled={disabled}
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
