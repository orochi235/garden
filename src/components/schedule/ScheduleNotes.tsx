import type { EntryFlag } from '@eric/planner';
import { useUiStore } from '../../store/uiStore';
import { FlagLine } from './FlagLine';
import styles from './ScheduleView.module.css';

export interface PlacedNotes {
  needsFrostDates: boolean;
  /** The plan's warnings, each with the names of the plants it covers. */
  flagged: { flag: EntryFlag; names: string[] }[];
  zone: string | null;
  /** The names of plants with no dates. */
  skipped: string[];
}

/** What a schedule of placed plants warns of, and says about the dates it can't give. */
export function ScheduleNotes({ needsFrostDates, flagged, zone, skipped }: PlacedNotes) {
  const setPlanOpen = useUiStore((s) => s.setPlanOpen);
  return (
    <>
      {needsFrostDates && (
        <button type="button" className={styles.frostPrompt} onClick={() => setPlanOpen(true)}>
          Set your frost dates in the season plan
        </button>
      )}
      {flagged.map(({ flag, names }) => (
        <FlagLine key={flag} flag={flag} zone={zone} names={names} />
      ))}
      {skipped.length > 0 && (
        <div className={styles.skipped}>No dates for: {skipped.join('; ')}</div>
      )}
    </>
  );
}
