import type { Plan } from '@eric/planner';
import { useRef } from 'react';
import { findCultivar } from '../../model/collection';
import { planPlant } from '../../model/placedPlantSchedule';
import { entryFor, type PlantRef, plantName, plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan, usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { EntryDateFields } from '../plan/EntryDateFields';
import { sowingNames } from '../plan/jobText';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { FlagLine } from '../schedule/FlagLine';
import { NO_PLAN } from '../schedule/usePlacedSchedule';
import { FinishedDateField } from './FinishedDateField';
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
          plants.some((p) => p.stage !== 'seedling') && (
            <div className={styles.section}>
              <Planted plants={plants} />
            </div>
          )
        ))}
      <NextJobs scope={scope} name={name} />
    </>
  );
}

/** Which sowing one or more plants of one cultivar are, when it goes out, and whether they are planted. */
export function PlantPlan({ plants }: { plants: PlantRef[] }) {
  const plan = useCurrentPlan();
  const section = useRef<HTMLElement>(null);
  return (
    <section ref={section} className={styles.section} aria-label="Plan" tabIndex={-1}>
      {plan && <PlannedAs plan={plan} plants={plants} onAdded={() => section.current?.focus()} />}
      <Planted plants={plants} />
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
  const { addEntries, updateEntry } = usePlanStore.getState();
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
  const hasOthers = plantRefs(garden).some(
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
            onChange={(patch) => updateEntry(plan.id, entry.id, patch)}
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
  return <p className={styles.note}>The plantings layer is locked.</p>;
}

/** Whether some plantings are in the ground yet, and since when. Nothing, for seedlings. */
function Planted({ plants }: { plants: PlantRef[] }) {
  const plantings = useGardenStore((s) => s.garden.plantings);
  const markPlanted = useGardenStore((s) => s.markPlanted);
  const locked = usePlantsLocked(plants);
  const first = useRef<HTMLButtonElement>(null);
  const planned = plants.filter((p) => p.stage === 'planned').map((p) => p.id);
  const planted = plants.filter((p) => p.stage === 'planted').map((p) => p.id);
  const total = planned.length + planted.length;
  if (total === 0) return null;

  const dates = new Set(plantings.filter((p) => planted.includes(p.id)).map((p) => p.plantedOn));
  const date = dates.size === 1 ? [...dates][0] : undefined;
  const some = planned.length > 0 && planted.length > 0;
  const mark = () => markPlanted(planned, todayIso());
  const takeBack = () => markPlanted(planted, null);
  return (
    <>
      {planted.length > 0 && (
        <div className={styles.row}>
          <span>{some ? `${planted.length} of ${total} planted` : 'Planted'}</span>
          <FinishedDateField
            key={planted.join()}
            label="Planted date"
            value={date ?? ''}
            disabled={locked}
            onChange={(day) => markPlanted(planted, day)}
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
          onClick={planned.length > 0 ? mark : takeBack}
        >
          {planned.length > 0 ? 'Mark as planted' : 'Mark as not planted'}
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
            Mark as not planted
          </button>
        )}
      </div>
      {locked && <LockedNote />}
    </>
  );
}
