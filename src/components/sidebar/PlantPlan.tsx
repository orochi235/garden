import type { Plan } from '@eric/planner';
import { useRef } from 'react';
import { findCultivar } from '../../model/collection';
import { ALWAYS, groundTimes } from '../../model/groundTime';
import { planPlant } from '../../model/placedPlantSchedule';
import { entryFor, isToPlant, type PlantRef, plantName, plantRefs } from '../../model/planLinks';
import type { Planting } from '../../model/types';
import { editSowing } from '../../store/editSowing';
import { useGardenStore } from '../../store/gardenStore';
import { useGroundView } from '../../store/groundView';
import { useCurrentPlan, usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { EntryDateFields, outLabel } from '../plan/EntryDateFields';
import { sowingNames } from '../plan/jobText';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { FlagLine } from '../schedule/FlagLine';
import { NO_PLAN } from '../schedule/usePlacedSchedule';
import { FinishedDateField } from './FinishedDateField';
import { finishPlants, isIn } from './finishPlants';
import { NextJobs } from './NextJobs';
import styles from './PlantPlan.module.css';
import f from './PropertiesPanel.module.css';

const ofOneCultivar = (plants: PlantRef[]) =>
  plants.every((p) => p.cultivarId === plants[0].cultivarId);

/** What some selected plants are called together: "Tomato, Roma (4)", or "4 plants". */
export function usePlantsName(plants: PlantRef[]): string {
  const plan = useCurrentPlan() ?? NO_PLAN;
  const collection = useGardenStore((s) => s.garden.collection);
  const count = plants.length;
  if (count === 0) return '';
  if (ofOneCultivar(plants)) {
    const name = plantName(plants[0], plan, collection);
    return count > 1 ? `${name} (${count})` : name;
  }
  return `${count} ${plants.every((p) => p.stage === 'seedling') ? 'seedlings' : 'plants'}`;
}

/** The selected plants' place in the plan, where they share a cultivar, and what is due for them. */
export function SelectedPlants({
  plants,
  scope = plants,
}: {
  plants: PlantRef[];
  scope?: PlantRef[];
}) {
  const name = usePlantsName(scope);
  return (
    <>
      {plants.length > 0 &&
        (ofOneCultivar(plants) ? (
          <PlantPlan plants={plants} />
        ) : (
          <div className={styles.section}>
            <Planted plants={plants} />
            <Out plants={plants} />
            <Hardening plants={plants} />
          </div>
        ))}
      <NextJobs scope={scope} name={name} />
    </>
  );
}

/** Which sowing one or more plants of one cultivar are, when it goes out, and how far along they are. */
export function PlantPlan({ plants }: { plants: PlantRef[] }) {
  const plan = useCurrentPlan();
  const section = useRef<HTMLElement>(null);
  return (
    <section ref={section} className={styles.section} aria-label="Plan" tabIndex={-1}>
      {plan && <PlannedAs plan={plan} plants={plants} onAdded={() => section.current?.focus()} />}
      <Planted plants={plants} />
      <Out plants={plants} />
      <Hardening plants={plants} />
    </section>
  );
}

function PlannedAs({
  plan,
  plants,
  onAdded,
}: {
  plan: Plan;
  plants: PlantRef[];
  /** Called once "Add to plan" has taken its own button off the screen. */
  onAdded: () => void;
}) {
  const garden = useGardenStore((s) => s.garden);
  const linkPlants = useGardenStore((s) => s.linkPlants);
  const { addEntries } = usePlanStore.getState();
  const locked = usePlantsLocked(plants);
  const { collection } = garden;
  const today = todayIso();
  const { cultivarId } = plants[0];
  const ids = plants.map((p) => p.id);

  const sowings = [...sowingNames(cultivarId, plan, today, collection)];
  if (sowings.length === 0) {
    const cultivar = findCultivar(collection, cultivarId);
    return (
      <div className={styles.row}>
        <span>Not in your plan</span>
        {cultivar && (
          <button
            type="button"
            className={f.actionButton}
            onClick={() => {
              addEntries(plan.id, [{ cultivarId, cropId: cultivar.speciesId }]);
              const { plans } = usePlanStore.getState();
              const added = plans.find((p) => p.id === plan.id)?.entries.at(-1);
              if (added) linkPlants(ids, added.id);
              onAdded();
            }}
          >
            Add to plan
          </button>
        )}
      </div>
    );
  }

  const entries = new Set(plants.map((p) => entryFor(p, plan)));
  const entry = entries.size === 1 ? [...entries][0] : undefined;
  const planned =
    entry &&
    planPlant({ id: entry.id, cultivarId, stage: 'planned' }, entry, plan, today, collection);
  const hasOthers = plantRefs(garden, today).some(
    (p) => p.cultivarId === cultivarId && !ids.includes(p.id) && entryFor(p, plan) === entry,
  );
  return (
    <>
      {sowings.length > 1 && (
        <label className={styles.row}>
          <span>Planned as</span>
          <select
            value={entry?.id ?? ''}
            disabled={locked}
            onChange={(e) => linkPlants(ids, e.target.value)}
          >
            {!entry && (
              <option value="" disabled>
                Several sowings
              </option>
            )}
            {sowings.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {entry && planned && (
        <>
          <EntryDateFields
            key={entry.id}
            planned={planned}
            hasOut={plants.some(isToPlant)}
            onChange={(patch) => editSowing(plan, entry, patch)}
          />
          {hasOthers && planned.method && <p className={styles.note}>Changes the whole sowing</p>}
          {planned.flags.map((flag) => (
            <FlagLine key={flag} flag={flag} zone={plan.climate.zone} />
          ))}
        </>
      )}
    </>
  );
}

/** Whether plantings are among some plants, and their layer is locked. */
function usePlantsLocked(plants: PlantRef[]): boolean {
  const locked = useUiStore((s) => s.layerLocked.plantings);
  return locked && plants.some((p) => p.stage !== 'seedling');
}

export function LockedNote() {
  return <p className={styles.note}>The plants layer is locked.</p>;
}

/** Whether some plantings are in the ground yet, and since when. Nothing, for seedlings. */
function Planted({ plants }: { plants: PlantRef[] }) {
  const plantings = useGardenStore((s) => s.garden.plantings);
  const markPlanted = useGardenStore((s) => s.markPlanted);
  const locked = usePlantsLocked(plants);
  const ids = new Set(plants.map((p) => p.id));
  return (
    <DatedMark
      plants={plantings.filter((p) => ids.has(p.id)).map((p) => ({ id: p.id, date: p.plantedOn }))}
      state="planted"
      title="Planted"
      dateLabel="Planted date"
      locked={locked}
      onMark={markPlanted}
    />
  );
}

/**
 * When some planted plants come out of the ground, by their own dates or the estimate, with a button
 * to say that they have. Nothing, for plants not planted.
 */
function Out({ plants }: { plants: PlantRef[] }) {
  // Without a count, as the message has its own.
  const name = usePlantsName(plants.slice(0, 1));
  const garden = useGardenStore((s) => s.garden);
  const markOut = useGardenStore((s) => s.markOut);
  const plan = useCurrentPlan();
  const { times } = useGroundView();
  const locked = usePlantsLocked(plants);
  const button = useRef<HTMLButtonElement>(null);
  const today = todayIso();
  const wanted = new Set(plants.map((p) => p.id));
  const planted = garden.plantings.filter((p) => wanted.has(p.id) && p.plantedOn);
  if (planted.length === 0) return null;

  const ids = planted.map((p) => p.id);
  const outs = planted.map((p) => {
    const { to, estimated, basis } = times.get(p.id) ?? ALWAYS;
    return { date: p.outOn ?? to ?? '', estimated, basis };
  });
  const [first] = outs;
  const isSame = outs.every((o) => o.date === first.date && o.estimated === first.estimated);
  const isFinished = (p: Planting) => p.outOn !== undefined && p.outOn <= today;
  const growing = planted.filter((p) => !isFinished(p)).map((p) => p.id);
  const canFinish = planted.some((p) => !isFinished(p) && isIn(p, today));
  const finished = planted.filter(isFinished).map((p) => p.id);
  const canReset = planted.some((p) => p.outOn);
  const undated = planted.map((p) => ({ ...p, outOn: undefined }));
  const estimates = groundTimes({ ...garden, plantings: undated }, plan, today);
  const hasEstimate = [...estimates.values()].every((time) => time.to);
  const some = growing.length > 0 && finished.length > 0;

  return (
    <>
      <div className={styles.row}>
        <span>
          {some
            ? `${finished.length} of ${planted.length} finished`
            : outLabel(isSame && first.estimated)}
        </span>
        <FinishedDateField
          key={ids.join()}
          label="Day these come out of the ground"
          value={isSame ? first.date : ''}
          disabled={locked}
          onChange={(day) => markOut(ids, day)}
        />
      </div>
      {isSame && !canReset && (
        <p className={styles.note}>{first.date ? first.basis : 'Stays until you say'}</p>
      )}
      <div className={styles.actions}>
        {/* One button for both, so that the focus stays on it as it changes. */}
        <button
          ref={button}
          type="button"
          className={f.actionButton}
          disabled={locked || (growing.length > 0 && !canFinish)}
          onClick={() => {
            if (growing.length === 0) markOut(ids, null);
            else finishPlants(growing, ofOneCultivar(plants) ? name : undefined);
          }}
        >
          {growing.length > 0 ? 'Mark as finished' : 'Mark as not finished'}
        </button>
        {canReset && growing.length > 0 && (
          <button
            type="button"
            className={f.actionButton}
            disabled={locked}
            onClick={() => {
              button.current?.focus();
              markOut(some ? finished : ids, null);
            }}
          >
            {some ? 'Mark as not finished' : hasEstimate ? 'Reset to estimate' : 'Clear date'}
          </button>
        )}
      </div>
    </>
  );
}

/** Whether some seedlings are hardening off yet, and since when. Nothing, for plantings. */
function Hardening({ plants }: { plants: PlantRef[] }) {
  const markHardening = useGardenStore((s) => s.markHardening);
  const seedlings = plants.filter((p) => p.stage === 'seedling');
  return (
    <DatedMark
      plants={seedlings.map((p) => ({ id: p.id, date: p.hardeningSince }))}
      state="hardening off"
      title="Hardening off since"
      dateLabel="Hardening off since"
      onMark={markHardening}
    />
  );
}

/** The date some plants reached a state, with a button to say that they have, or that they haven't. */
function DatedMark({
  plants,
  state,
  title,
  dateLabel,
  locked = false,
  onMark,
}: {
  plants: { id: string; date: string | undefined }[];
  /** As in "Mark as planted". */
  state: string;
  title: string;
  dateLabel: string;
  locked?: boolean;
  onMark: (ids: string[], date: string | null) => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  if (plants.length === 0) return null;

  const marked = plants.filter((p) => p.date).map((p) => p.id);
  const unmarked = plants.filter((p) => !p.date).map((p) => p.id);
  const dates = new Set(plants.flatMap((p) => p.date ?? []));
  const date = dates.size === 1 ? [...dates][0] : '';
  const some = marked.length > 0 && unmarked.length > 0;
  const mark = () => onMark(unmarked, todayIso());
  const takeBack = () => onMark(marked, null);
  return (
    <>
      {marked.length > 0 && (
        <div className={styles.row}>
          <span>{some ? `${marked.length} of ${plants.length} ${state}` : title}</span>
          <FinishedDateField
            key={marked.join()}
            label={dateLabel}
            value={date}
            disabled={locked}
            onChange={(day) => onMark(marked, day)}
          />
        </div>
      )}
      <div className={styles.actions}>
        {/* One button for both, so that the focus stays on it as it changes. */}
        <button
          ref={first}
          type="button"
          className={f.actionButton}
          disabled={locked}
          onClick={unmarked.length > 0 ? mark : takeBack}
        >
          {unmarked.length > 0 ? `Mark as ${state}` : `Mark as not ${state}`}
        </button>
        {some && (
          <button
            type="button"
            className={f.actionButton}
            disabled={locked}
            onClick={() => {
              first.current?.focus();
              takeBack();
            }}
          >
            Mark as not {state}
          </button>
        )}
      </div>
      {locked && <LockedNote />}
    </>
  );
}
