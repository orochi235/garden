import { type ComponentProps, useMemo } from 'react';
import { showPlants } from '../../actions/view/showPlants';
import { type Clash, clashesIn } from '../../model/bedClashes';
import type { PlantRef } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useGroundView } from '../../store/groundView';
import { useCurrentPlan } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { formatGroundTime } from '../schedule/scheduleViewModel';
import styles from './BedNotes.module.css';
import { finishPlants } from './finishPlants';
import { LockedNote } from './PlantPlan';
import f from './PropertiesPanel.module.css';

/** What a bed's panel says of its plants: which are in one place at once, and how many the garden view leaves out. */
export function BedNotes({
  parentId,
  plants,
  explainLock,
  onDone,
  onLeave,
}: {
  parentId: string;
  plants: PlantRef[];
  /** Whether to say why a button is disabled, where the panel doesn't already. */
  explainLock: boolean;
  /** Called as a click takes its own button off the screen. */
  onDone: () => void;
  /** Called as a click takes the whole panel off the screen. */
  onLeave: () => void;
}) {
  const { isInSeason } = useGroundView();
  const others = plants.filter((p) => !isInSeason(p.id)).map((p) => p.id);
  return (
    <>
      <Clashes parentId={parentId} explainLock={explainLock} onDone={onDone} onLeave={onLeave} />
      {others.length > 0 && (
        <div className={styles.note}>
          <span>
            {others.length === 1
              ? '1 plant from another season'
              : `${others.length} plants from other seasons`}
          </span>
          <button
            type="button"
            className={f.actionButton}
            aria-label="Show plants from other seasons"
            onClick={() => {
              onLeave();
              showPlants(others);
            }}
          >
            Show
          </button>
        </div>
      )}
    </>
  );
}

function Clashes({
  parentId,
  explainLock,
  onDone,
  onLeave,
}: Omit<ComponentProps<typeof BedNotes>, 'plants'>) {
  const garden = useGardenStore((s) => s.garden);
  const locked = useUiStore((s) => s.layerLocked.plantings);
  const plan = useCurrentPlan();
  const { times, season } = useGroundView();
  const today = todayIso();
  const clashes = useMemo(
    () => clashesIn(parentId, garden, times, plan, today),
    [parentId, garden, times, plan, today],
  );
  if (clashes.length === 0) return null;

  const year = Number(season.from.slice(0, 4));
  const describe = ({ names: [first, second], ...days }: Clash) => {
    const crops = first === second ? `Two sowings of ${first}` : `${first} and ${second}`;
    const when = formatGroundTime(days, year);
    return when ? `${crops}, ${when}` : crops;
  };
  return (
    <section className={styles.clashes} aria-label="In the same place at once">
      <h3 className={f.title}>In the same place at once</h3>
      <ul className={styles.list}>
        {clashes.map((clash) => (
          <li key={clash.plantIds.join()}>
            <button
              type="button"
              className={styles.line}
              title="Select these plants"
              onClick={() => {
                onLeave();
                showPlants(clash.plantIds, { refit: false });
              }}
            >
              {describe(clash)}
            </button>
            {clash.finish && (
              <button
                type="button"
                className={f.actionButton}
                disabled={locked}
                onClick={() => {
                  onDone();
                  finishPlants(clash.finish!.plantIds, clash.finish!.name);
                }}
              >
                Mark as finished: {clash.finish.name}
              </button>
            )}
          </li>
        ))}
      </ul>
      {locked && explainLock && clashes.some((c) => c.finish) && <LockedNote />}
    </section>
  );
}
