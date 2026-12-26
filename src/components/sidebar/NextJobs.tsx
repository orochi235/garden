import type { Plan } from '@eric/planner';
import { useId, useMemo, useState } from 'react';
import type { Collection } from '../../model/collection';
import { dueJobs } from '../../model/dueJobs';
import { schedulePlacedPlants } from '../../model/placedPlantSchedule';
import { type PlantRef, plantName, plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan } from '../../store/planStore';
import { jobNotes, jobParts } from '../plan/jobText';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { ScheduleModal } from '../schedule/ScheduleModal';
import { FrostDatesLink } from '../schedule/ScheduleNotes';
import { groupAlikePlants } from '../schedule/scheduleViewModel';
import { NO_PLAN, needsFrostDates } from '../schedule/usePlacedSchedule';
import styles from './NextJobs.module.css';
import f from './PropertiesPanel.module.css';

const MOST_SHOWN = 5;

interface Props {
  /** The plants to list jobs for. */
  scope: PlantRef[];
  /** What the full schedule is called: the bed's name, the tray's, or the plant's. */
  name: string;
}

/** What is due next for some plants, and the way to their full schedule. */
export function NextJobs({ scope, name }: Props) {
  const headingId = useId();
  const garden = useGardenStore((s) => s.garden);
  const plan = useCurrentPlan() ?? NO_PLAN;
  const today = todayIso();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const { collection } = garden;

  const { jobs, noIndoorTiming } = useMemo(
    () => dueJobs(scope, plantRefs(garden), plan, today, collection),
    [scope, garden, plan, today, collection],
  );
  const notes = useMemo(
    () => jobNotes(jobs, plan, today, collection),
    [jobs, plan, today, collection],
  );
  const waiting = scope.filter((p) => p.stage !== 'planted');
  const needsFrosts = waiting.length > 0 && needsFrostDates(plan.climate);
  const undated = undatedCrops(waiting, noIndoorTiming, plan, today, collection);
  const nameOf = (cultivarId: string, planEntryId?: string) =>
    plantName({ cultivarId, stage: 'planned', planEntryId }, plan, collection);
  const nothingToSay =
    jobs.length === 0 && !needsFrosts && undated.length === 0 && noIndoorTiming.length === 0;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={f.title}>
        Next
      </h3>
      {jobs.length > 0 && (
        <ul className={styles.jobs}>
          {jobs.slice(0, MOST_SHOWN).map((job) => {
            const { what, when } = jobParts(job, plan.year);
            const crop = nameOf(job.cultivarId, job.entryId ?? undefined);
            const note = notes.get(job.key);
            return (
              <li key={job.key} className={styles.job}>
                <span>{what}</span>
                {when && <span className={styles.when}>{when}</span>}
                <span className={styles.crop}>
                  {job.count > 1 ? `${crop} (${job.count})` : crop}
                  {note && ` · ${note}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {nothingToSay && <p className={styles.note}>Nothing due.</p>}
      {needsFrosts && <FrostDatesLink />}
      {noIndoorTiming.length > 0 && (
        <p className={styles.note}>
          {new Set(waiting.map((p) => p.cultivarId)).size === 1
            ? 'No indoor timing for this crop'
            : `No indoor timing for: ${noIndoorTiming.map((id) => nameOf(id)).join('; ')}`}
        </p>
      )}
      {undated.length > 0 && <p className={styles.note}>No dates for: {undated.join('; ')}</p>}
      {scope.length > 0 && (
        <button type="button" className={f.actionButton} onClick={() => setScheduleOpen(true)}>
          Full schedule
        </button>
      )}
      {scheduleOpen && (
        <ScheduleModal
          name={name}
          plants={scope}
          tab="list"
          onClose={() => setScheduleOpen(false)}
        />
      )}
    </section>
  );
}

/**
 * The crops that have no dates for a reason nothing else here gives: neither missing frost dates, nor
 * seedlings of a crop with no indoor timing.
 */
function undatedCrops(
  plants: PlantRef[],
  noIndoorTiming: string[],
  plan: Plan,
  today: string,
  collection: Collection,
): string[] {
  const kinds = groupAlikePlants(plants.map((p) => ({ ...p, label: undefined })));
  const { needsDate, noTiming } = schedulePlacedPlants(kinds, plan, today, collection);
  const undated = new Set(needsFrostDates(plan.climate) ? noTiming : [...needsDate, ...noTiming]);
  const names = kinds
    .filter((p) => undated.has(p.id))
    .filter((p) => p.stage !== 'seedling' || !noIndoorTiming.includes(p.cultivarId))
    .map((p) => plantName(p, plan, collection));
  return [...new Set(names)];
}
