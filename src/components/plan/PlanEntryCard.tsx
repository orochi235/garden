import type { PlannedEntry, PlannedStep } from '@eric/planner';
import { useId } from 'react';
import type { Placement } from '../../model/planLinks';
import { modalStyles } from '../modal/Modal';
import { FlagLine } from '../schedule/FlagLine';
import { formatDate } from '../schedule/scheduleViewModel';
import { type EntryPatch, MethodField, OutdoorDate, outdoorStep } from './EntryDateFields';
import styles from './PlanScreen.module.css';
import { describePlacements } from './PlanSection';

interface Props {
  planned: PlannedEntry;
  name: string;
  /** Which of its cultivar's sowings this is, where there are several. */
  sowing?: string;
  placements: Placement[];
  zone: string | null;
  planYear: number;
  onChange: (patch: EntryPatch) => void;
  onRemove: () => void;
  onShow: () => void;
}

export function PlanEntryCard({
  planned,
  name,
  sowing,
  placements,
  zone,
  planYear,
  onChange,
  onRemove,
  onShow,
}: Props) {
  const titleId = useId();
  const { method, steps, flags } = planned;
  const outdoor = outdoorStep(planned);

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.cardHeader}>
        <h3 id={titleId} className={styles.cardTitle}>
          {name}
        </h3>
        <MethodField planned={planned} onChange={onChange} className={styles.inline} />
        <button type="button" className={modalStyles.button} onClick={onRemove}>
          Remove
        </button>
      </div>

      <div className={styles.placement}>
        <p>{describePlacements(placements)}</p>
        {placements.length > 0 && (
          <button
            type="button"
            className={modalStyles.button}
            aria-label={`Show ${sowing ? `${name}, ${sowing}` : name}`}
            onClick={onShow}
          >
            Show
          </button>
        )}
      </div>

      {flags.map((flag) => (
        <FlagLine key={flag} flag={flag} zone={zone} />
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
            <OutdoorDate planned={planned} onChange={onChange}>
              {outdoor && <Basis step={outdoor} planYear={planYear} />}
              {outdoor?.midpoint && <MidpointNote step={outdoor} />}
            </OutdoorDate>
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
