import { addOffset } from '@eric/planner';
import { useMemo } from 'react';
import type { GroundTime, Season } from '../model/groundTime';
import { changeDays, groundView, useGroundView } from '../store/groundView';
import { useCurrentPlan } from '../store/planStore';
import { useUiStore } from '../store/uiStore';
import { Segmented } from './controls/Segmented';
import styles from './DateBar.module.css';
import { todayIso } from './schedule/calendar/calendarLayout';
import { formatDate } from './schedule/scheduleViewModel';
import { FinishedDateField } from './sidebar/FinishedDateField';

const SPANS = [
  { value: 'season', label: 'Whole season' },
  { value: 'date', label: 'On a date' },
] as const;

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const daysAfter = (day: string, amount: number) => addOffset(day, { amount, unit: 'days' });

/** Today if that is in the season, or else the first day that something goes in, or its first day. */
function firstDate(times: Iterable<GroundTime>, { from, to }: Season): string {
  const isIn = (day: string) => day >= from && day < to;
  const today = todayIso();
  if (isIn(today)) return today;
  const [first] = [...times].flatMap((t) => (t.from && isIn(t.from) ? t.from : [])).sort();
  return first ?? from;
}

/** Chooses whether the garden shows the whole season, or the plants in the ground on one day of it. */
export function DateBar() {
  const plan = useCurrentPlan();
  const date = useUiStore((s) => s.gardenDate);
  const { setGardenDate } = useUiStore.getState();

  function choose(span: 'season' | 'date') {
    if (span === 'season') setGardenDate(null);
    else if (!date) setGardenDate(firstDate(groundView().times.values(), groundView().season));
  }

  return (
    <section className={styles.bar} aria-label="Days shown">
      <Segmented
        label="Plants shown"
        segments={SPANS}
        value={date ? 'date' : 'season'}
        onChange={choose}
      />
      {date && <DateControls date={date} />}
      {!plan && <p className={styles.hint}>Plan a season to see when crops come and go.</p>}
    </section>
  );
}

function DateControls({ date }: { date: string }) {
  const { times, season } = useGroundView();
  const { setGardenDate } = useUiStore.getState();
  const days = useMemo(() => changeDays(times.values()), [times]);
  const last = daysBetween(season.from, season.to) - 1;
  const year = Number(season.from.slice(0, 4));

  /** Goes to the nearest change on one side of the date, which a click may have just changed. */
  const step = (find: (date: string) => string | undefined, label: string, sign: string) => (
    <button
      type="button"
      className={styles.step}
      aria-label={label}
      title={label}
      // Not `disabled`, which would drop the focus of a gardener stepping by keyboard.
      aria-disabled={!find(date)}
      onClick={() => {
        const day = find(useUiStore.getState().gardenDate ?? date);
        if (day) setGardenDate(day);
      }}
    >
      {sign}
    </button>
  );

  return (
    <>
      <div className={styles.day}>
        {step((from) => days.findLast((day) => day < from), 'Previous change', '‹')}
        <FinishedDateField label="Date shown" value={date} onChange={setGardenDate} />
        {step((from) => days.find((day) => day > from), 'Next change', '›')}
      </div>
      <div className={styles.season}>
        <input
          type="range"
          aria-label="Day of the season"
          aria-valuetext={formatDate(date, year)}
          min={0}
          max={last}
          // Clamped here too, as the browser would do it without React knowing.
          value={Math.min(last, Math.max(0, daysBetween(season.from, date)))}
          onChange={(e) => setGardenDate(daysAfter(season.from, Number(e.target.value)))}
        />
        <Months season={season} last={last} />
      </div>
      <button type="button" className={styles.button} onClick={() => setGardenDate(todayIso())}>
        Today
      </button>
    </>
  );
}

/** Every other month's name, under its first day on the slider. */
function Months({ season, last }: { season: Season; last: number }) {
  return (
    <div className={styles.months} data-testid="months" aria-hidden="true">
      {[0, 2, 4, 6, 8, 10].map((amount) => {
        const first = addOffset(season.from, { amount, unit: 'months' });
        return (
          <span key={first} style={{ left: `${(100 * daysBetween(season.from, first)) / last}%` }}>
            {formatDate(first).split(' ')[0]}
          </span>
        );
      })}
    </div>
  );
}
