import type { Plan, PlanEntry } from '@eric/planner';
import { readLocal, writeLocal } from '@weasel-js/storage';
import { type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { type Collection, findCultivar } from '../../model/collection';
import { type DueJob, nextJob } from '../../model/dueJobs';
import { planPlant } from '../../model/placedPlantSchedule';
import {
  entryMethod,
  entryName,
  type Placement,
  type PlantRef,
  placementsByEntry,
  plantRefs,
  unplanned,
} from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan, usePlanStore } from '../../store/planStore';
import { type AppMode, useUiStore } from '../../store/uiStore';
import { SmallPlantIcon, useArming } from '../palette/PaletteItem';
import { type PaletteEntry, plantingEntry } from '../palette/paletteData';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { formatDate } from '../schedule/scheduleViewModel';
import { needsFrostDates } from '../schedule/usePlacedSchedule';
import styles from './PlanSection.module.css';

const COLLAPSED_KEY = 'garden-planner-plan-section';

type OnDragBegin = (entry: PaletteEntry, e: React.PointerEvent) => void;

interface Props {
  view: AppMode;
  onDragBegin: OnDragBegin;
}

/** The current season plan at the top of a palette, one row for each crop to place. */
export function PlanSection({ view, onDragBegin }: Props) {
  const bodyId = useId();
  const plan = useCurrentPlan();
  const openPlan = useUiStore((s) => s.openPlan);
  const [collapsed, setCollapsed] = useState(() => readLocal(COLLAPSED_KEY) === 'collapsed');
  const heading = useRef<HTMLButtonElement>(null);

  function toggle() {
    writeLocal(COLLAPSED_KEY, collapsed ? undefined : 'collapsed');
    setCollapsed(!collapsed);
  }

  return (
    <section className={styles.section} aria-label="Season plan">
      <div className={styles.header}>
        <button
          ref={heading}
          type="button"
          className={styles.heading}
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          onClick={toggle}
        >
          <span className={styles.name}>{plan?.name ?? 'Your plan'}</span>
          <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
        </button>
        {plan && (
          <button
            type="button"
            className={styles.button}
            aria-label={`Open ${plan.name}`}
            onClick={() => openPlan()}
          >
            Open
          </button>
        )}
      </div>
      <div id={bodyId} className={styles.panel} hidden={collapsed}>
        {collapsed ? null : plan ? (
          <PlanBody
            plan={plan}
            view={view}
            onDragBegin={onDragBegin}
            onAdded={() => heading.current?.focus()}
          />
        ) : (
          <Prompt text="Get sowing and planting dates for your crops.">
            <button type="button" className={styles.button} onClick={() => openPlan()}>
              Plan a season
            </button>
          </Prompt>
        )}
      </div>
    </section>
  );
}

function PlanBody({
  plan,
  view,
  onDragBegin,
  onAdded,
}: Props & {
  plan: Plan;
  /** Called once "Add them" has taken its own button off the screen. */
  onAdded: () => void;
}) {
  const garden = useGardenStore((s) => s.garden);
  const openPlan = useUiStore((s) => s.openPlan);
  const addEntries = usePlanStore((s) => s.addEntries);
  const { collection } = garden;
  const today = todayIso();

  const placements = useMemo(() => placementsByEntry(garden, plan), [garden, plan]);
  const missing = useMemo(() => unplanned(garden, plan), [garden, plan]);
  const jobs = useMemo(
    () => jobTexts(plan, plantRefs(garden), today, collection),
    [plan, garden, today, collection],
  );
  const entries =
    view === 'nursery' ? plan.entries.filter((e) => entryMethod(e) === 'indoors') : plan.entries;

  return (
    <>
      <div className={styles.scroll}>
        {needsFrostDates(plan.climate) ? (
          <Prompt text="Set your frost dates to see when to plant.">
            <button type="button" className={styles.button} onClick={() => openPlan('climate')}>
              Set frost dates
            </button>
          </Prompt>
        ) : (
          plan.entries.length === 0 && (
            <Prompt text="Your plan has no crops yet.">
              <button type="button" className={styles.button} onClick={() => openPlan('crops')}>
                Add crops
              </button>
            </Prompt>
          )
        )}
        {plan.entries.length > 0 && entries.length === 0 && (
          <Prompt text="No crops in this plan are started indoors." />
        )}
        {entries.length > 0 && (
          <ul className={styles.rows} aria-label={plan.name}>
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                view={view}
                placements={placements.get(entry.id) ?? []}
                job={jobs.get(entry.id) ?? ''}
                collection={collection}
                onDragBegin={onDragBegin}
              />
            ))}
          </ul>
        )}
      </div>
      {missing.length > 0 && (
        <Prompt
          text={
            missing.length === 1
              ? "1 crop here isn't in the plan"
              : `${missing.length} crops here aren't in the plan`
          }
        >
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              addEntries(plan.id, missing);
              onAdded();
            }}
          >
            {missing.length === 1 ? 'Add it' : 'Add them'}
          </button>
        </Prompt>
      )}
    </>
  );
}

/** Something the plan is missing, and the button that sees to it. */
function Prompt({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className={styles.prompt}>
      <span className={styles.promptText}>{text}</span>
      {children}
    </div>
  );
}

interface EntryRowProps {
  entry: PlanEntry;
  view: AppMode;
  placements: Placement[];
  job: string;
  collection: Collection;
  onDragBegin: OnDragBegin;
}

function EntryRow({ entry, view, placements, job, collection, onDragBegin }: EntryRowProps) {
  const cultivar = findCultivar(collection, entry.cultivarId);
  const text = (
    <span className={styles.text}>
      <span className={styles.crop}>{entryName(entry, collection)}</span>
      {(cultivar || placements.length > 0) && (
        <span className={styles.detail}>{describePlacements(placements)}</span>
      )}
      {!cultivar && <span className={styles.detail}>Not in this garden's collection</span>}
      {job && <span className={styles.detail}>{job}</span>}
    </span>
  );
  if (!cultivar) {
    return (
      <li className={styles.row}>
        <div className={`${styles.main} ${styles.unplaceable}`}>{text}</div>
      </li>
    );
  }

  const item: PaletteEntry = { ...plantingEntry(cultivar), planEntryId: entry.id };
  const content = (
    <>
      <SmallPlantIcon cultivarId={item.id} color={item.color} />
      {text}
    </>
  );
  return view === 'nursery' ? (
    <SowRow item={item} onDragBegin={onDragBegin}>
      {content}
    </SowRow>
  ) : (
    <li className={styles.row}>
      <div className={styles.main} onPointerDown={dragFrom(item, onDragBegin)}>
        {content}
      </div>
      <div className={styles.actions} />
    </li>
  );
}

/** A row of the tray view, which can be armed as well as dragged. */
function SowRow({
  item,
  onDragBegin,
  children,
}: {
  item: PaletteEntry;
  onDragBegin: OnDragBegin;
  children: ReactNode;
}) {
  const { armed, toggleArmed } = useArming(item);
  return (
    <li className={`${styles.row} ${armed ? styles.armed : ''}`}>
      <button
        type="button"
        className={styles.main}
        aria-pressed={armed}
        onPointerDown={dragFrom(item, onDragBegin)}
        onClick={toggleArmed}
      >
        {children}
      </button>
      <div className={styles.actions} />
    </li>
  );
}

const dragFrom = (item: PaletteEntry, onDragBegin: OnDragBegin) => (e: React.PointerEvent) => {
  if (e.button === 0) onDragBegin(item, e);
};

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

/** "Transplant outdoors May 4", "Transplant outdoors by May 18", or "Order now". */
function jobText({ label, when }: DueJob, planYear: number): string {
  switch (when.kind) {
    case 'on':
      return `${label} ${formatDate(when.date, planYear)}`;
    case 'by':
      return `${label} by ${formatDate(when.date, planYear)}`;
    case 'before-transplant':
      return `${label} before transplanting`;
    case 'order-now':
      return 'Order now';
  }
}

/**
 * Each entry's next job in words, by entry id. Where a cultivar has several entries, a job with no
 * date, or the same words as another's, gets the entry's outdoor date where that differs, and a number
 * where nothing does.
 */
function jobTexts(
  plan: Plan,
  plants: PlantRef[],
  today: string,
  collection: Collection,
): Map<string, string> {
  const all = plan.entries.map((entry) => {
    const { id, cultivarId } = entry;
    const job = nextJob(entry, plants, plan, today, collection);
    const planned = planPlant({ id, cultivarId, stage: 'planned' }, entry, plan, today, collection);
    return {
      id,
      cultivarId,
      dated: job?.when.kind === 'on' || job?.when.kind === 'by',
      text: job ? jobText(job, plan.year) : '',
      // The outdoor step is the last one.
      outdoors: planned?.steps.at(-1)?.date,
    };
  });
  return new Map(
    all.map((sowing) => {
      const { id, dated, text, outdoors } = sowing;
      const sowings = all.filter((s) => s.cultivarId === sowing.cultivarId);
      const alike = sowings.filter((s) => s.text === text);
      const addDate = (dated ? alike : sowings).some((s) => s.outdoors !== outdoors);
      const addNumber = alike.filter((s) => s.outdoors === outdoors).length > 1;
      const parts = [
        text,
        addDate && outdoors && `outdoors ${formatDate(outdoors, plan.year)}`,
        addNumber && `sowing ${sowings.indexOf(sowing) + 1} of ${sowings.length}`,
      ];
      return [id, parts.filter(Boolean).join(' · ')];
    }),
  );
}
