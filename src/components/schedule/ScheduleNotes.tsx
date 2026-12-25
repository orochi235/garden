import { useUiStore } from '../../store/uiStore';
import styles from './ScheduleView.module.css';

/** What a schedule of placed plants says about the dates it can't give. */
export function ScheduleNotes({
  needsFrostDates,
  skipped,
}: {
  needsFrostDates: boolean;
  skipped: string[];
}) {
  const setPlanOpen = useUiStore((s) => s.setPlanOpen);
  return (
    <>
      {needsFrostDates && (
        <button type="button" className={styles.frostPrompt} onClick={() => setPlanOpen(true)}>
          Set your frost dates in the season plan
        </button>
      )}
      {skipped.length > 0 && (
        <div className={styles.skipped}>No dates for: {skipped.join('; ')}</div>
      )}
    </>
  );
}
