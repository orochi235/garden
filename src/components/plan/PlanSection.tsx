import type { Plan, PlanEntry } from '@eric/planner';
import { readLocal, writeLocal } from '@weasel-js/storage';
import { type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { type Collection, findCultivar } from '../../model/collection';
import {
  entryMethod,
  entryName,
  type Placement,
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
import { needsFrostDates } from '../schedule/usePlacedSchedule';
import { LockedNote } from '../sidebar/PlantPlan';
import { jobTexts } from './jobText';
import { PlaceDialog, type PlaceRequest } from './PlaceDialog';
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
  const locked = useUiStore((s) => s.layerLocked.plantings) && view === 'garden';
  const lockedNoteId = useId();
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
      {locked && entries.length > 0 && (
        <div id={lockedNoteId} className={styles.locked}>
          <LockedNote />
        </div>
      )}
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
                lockedNoteId={locked ? lockedNoteId : undefined}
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
  /** What says that nothing can be placed, while nothing can. */
  lockedNoteId: string | undefined;
  onDragBegin: OnDragBegin;
}

function EntryRow({
  entry,
  view,
  placements,
  job,
  collection,
  lockedNoteId,
  onDragBegin,
}: EntryRowProps) {
  const jobId = useId();
  const cultivar = findCultivar(collection, entry.cultivarId);
  const text = (
    <span className={styles.text}>
      <span className={styles.crop}>{entryName(entry, collection)}</span>
      {(cultivar || placements.length > 0) && (
        <span className={styles.detail}>{describePlacements(placements)}</span>
      )}
      {!cultivar && <span className={styles.detail}>Not in this garden's collection</span>}
      {job && (
        <span id={jobId} className={styles.detail}>
          {job}
        </span>
      )}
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
  const actions = (
    <div className={styles.actions}>
      <PlaceButton
        request={{
          kind: view === 'nursery' ? 'sow' : 'place',
          cultivarId: cultivar.id,
          planEntryId: entry.id,
        }}
        name={cultivar.name}
        // The job is what tells two sowings of one crop apart.
        describedBy={lockedNoteId ?? jobId}
        disabled={lockedNoteId !== undefined}
      />
    </div>
  );
  return view === 'nursery' ? (
    <SowRow item={item} actions={actions} onDragBegin={onDragBegin}>
      {content}
    </SowRow>
  ) : (
    <li className={styles.row}>
      <div className={styles.main} onPointerDown={dragFrom(item, onDragBegin)}>
        {content}
      </div>
      {actions}
    </li>
  );
}

/** Opens the dialog that places a row's crop, and takes the focus back when it closes. */
function PlaceButton({
  request,
  name,
  describedBy,
  disabled,
}: {
  request: PlaceRequest;
  name: string;
  describedBy: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-label={`Place ${name}…`}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        Place…
      </button>
      {open && (
        <PlaceDialog
          request={request}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** A row of the tray view, which can be armed as well as dragged. */
function SowRow({
  item,
  actions,
  onDragBegin,
  children,
}: {
  item: PaletteEntry;
  actions: ReactNode;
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
      {actions}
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
