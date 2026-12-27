import type { Plan } from '@eric/planner';
import type { Collection } from '../../model/collection';
import { type DueJob, nextJob } from '../../model/dueJobs';
import { planPlant } from '../../model/placedPlantSchedule';
import type { Placement } from '../../model/placements';
import type { PlantRef } from '../../model/planLinks';
import { formatDate } from '../schedule/scheduleViewModel';

/** "May 4", "by May 18", "before transplanting", or "now", with dates as `date` writes them. */
export function whenText(when: DueJob['when'], date: (iso: string) => string): string {
  switch (when.kind) {
    case 'on':
      return date(when.date);
    case 'by':
      return `by ${date(when.date)}`;
    case 'before-transplant':
      return 'before transplanting';
    case 'order-now':
      return 'now';
  }
}

/** A job and when to do it, apart. "Order now" says both. */
export function jobParts(
  { label, when }: DueJob,
  planYear: number,
): { what: string; when: string } {
  if (when.kind === 'order-now') return { what: 'Order now', when: '' };
  return { what: label, when: whenText(when, (iso) => formatDate(iso, planYear)) };
}

/** "Transplant outdoors May 4", "Transplant outdoors by May 18", or "Order now". */
export function jobText(job: DueJob, planYear: number): string {
  return joined(Object.values(jobParts(job, planYear)), ' ');
}

const isDated = ({ when }: DueJob) => when.kind === 'on' || when.kind === 'by';

const joined = (parts: (string | false | undefined)[], separator: string) =>
  parts.filter(Boolean).join(separator);

interface Sowing {
  entryId: string;
  cultivarId: string;
  /** Its outdoor step, once it has dates. */
  outdoors?: { label: string; date: string };
}

const sowingsOf = (plan: Plan, today: string, collection?: Collection): Sowing[] =>
  plan.entries.map((entry) => {
    const { id, cultivarId } = entry;
    const planned = planPlant({ id, cultivarId, stage: 'planned' }, entry, plan, today, collection);
    // The outdoor step is the last one.
    return { entryId: id, cultivarId, outdoors: planned?.steps.at(-1) };
  });

/** "1 of 2" */
const placeAmong = (sowing: Sowing, sowings: Sowing[]) =>
  `${sowings.indexOf(sowing) + 1} of ${sowings.length}`;

/** Some words about an entry, and whether they give a date. */
interface EntryText {
  key: string;
  /** Null for plants in no entry. */
  entryId: string | null;
  text: string;
  dated: boolean;
}

/**
 * What to add to each text, by key, to tell its sowing from the cultivar's others. A text with no
 * date, or the same as another sowing's, gets the entry's outdoor date where that differs, and a
 * number where nothing does. With no text to add to, the date is put as a name, "Jun 15 sowing", since
 * "outdoors Jun 15" by itself reads as a job.
 */
function sowingNotes(
  texts: EntryText[],
  plan: Plan,
  today: string,
  collection?: Collection,
): Map<string, string> {
  const all = sowingsOf(plan, today, collection);
  return new Map(
    texts.map(({ key, entryId, text, dated }) => {
      const sowing = all.find((s) => s.entryId === entryId);
      if (!sowing) return [key, ''];
      const date = sowing.outdoors?.date;
      const sowings = all.filter((s) => s.cultivarId === sowing.cultivarId);
      const alike = sowings.filter((s) =>
        texts.some((other) => other.entryId === s.entryId && other.text === text),
      );
      const addDate = (dated ? alike : sowings).some((s) => s.outdoors?.date !== date);
      const addNumber = alike.filter((s) => s.outdoors?.date === date).length > 1;
      const day = addDate && date && formatDate(date, plan.year);
      const number = addNumber && `sowing ${placeAmong(sowing, sowings)}`;
      if (day && !text) return [key, number ? `${day} · ${number}` : `${day} sowing`];
      return [key, joined([day && `outdoors ${day}`, number], ' · ')];
    }),
  );
}

/** What to add to each job in a list, by its key, to tell two sowings of one cultivar apart. */
export function jobNotes(
  jobs: DueJob[],
  plan: Plan,
  today: string,
  collection?: Collection,
): Map<string, string> {
  const texts = jobs.map((job) => ({
    key: job.key,
    entryId: job.entryId,
    text: jobText(job, plan.year),
    dated: isDated(job),
  }));
  return sowingNotes(texts, plan, today, collection);
}

/** Each entry's next job in words, by entry id, telling two sowings of one cultivar apart. */
export function jobTexts(
  plan: Plan,
  plants: PlantRef[],
  today: string,
  collection?: Collection,
): Map<string, string> {
  const texts = plan.entries.map((entry): EntryText => {
    const job = nextJob(entry, plants, plan, today, collection);
    return {
      key: entry.id,
      entryId: entry.id,
      text: job ? jobText(job, plan.year) : '',
      dated: job !== undefined && isDated(job),
    };
  });
  const notes = sowingNotes(texts, plan, today, collection);
  return new Map(texts.map(({ key, text }) => [key, joined([text, notes.get(key)], ' · ')]));
}

/** The sowings of one cultivar by entry id, each called by its outdoor step: "Transplant outdoors May 4". */
export function sowingNames(
  cultivarId: string,
  plan: Plan,
  today: string,
  collection?: Collection,
): Map<string, string> {
  const sowings = sowingsOf(plan, today, collection).filter((s) => s.cultivarId === cultivarId);
  const nameOf = ({ outdoors }: Sowing) =>
    outdoors ? `${outdoors.label} ${formatDate(outdoors.date, plan.year)}` : 'No date';
  return new Map(
    sowings.map((sowing) => {
      const name = nameOf(sowing);
      const addNumber = sowings.filter((s) => nameOf(s) === name).length > 1;
      // The number comes first, as a narrow menu cuts off the end.
      const number = addNumber && `Sowing ${placeAmong(sowing, sowings)}`;
      return [sowing.entryId, joined([number, name], ' · ')];
    }),
  );
}

/** "12 in Tray 1 · 4 planned in Raised Bed 2 · 2 planted in Pot", or "not placed". */
export function describePlacements(placements: Placement[]): string {
  if (placements.length === 0) return 'not placed';
  const inTrays = placements.filter((p) => p.stage === 'seedling');
  const inBeds = placements.filter((p) => p.stage !== 'seedling');
  return [...inTrays, ...inBeds]
    .map(({ stage, label, plantIds }) =>
      stage === 'seedling'
        ? `${plantIds.length} in ${label}`
        : `${plantIds.length} ${stage} in ${label}`,
    )
    .join(' · ');
}
