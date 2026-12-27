import type { Plan } from '@eric/planner';
import { type FormEvent, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';
import { notShown, placing, sentence } from '../../actions/view/noteHidden';
import { freePositions, planOut, plantableParents } from '../../model/bedSpace';
import { findCultivar } from '../../model/collection';
import { groundTimes, timeFor } from '../../model/groundTime';
import { emptyCellCount } from '../../model/nursery';
import { placeLabels } from '../../model/placeLabels';
import { placementsByEntry } from '../../model/placements';
import { entryFor, type PlantRef, plantRefs, type Stage } from '../../model/planLinks';
import type { Garden } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useCurrentPlan } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { Modal, modalStyles } from '../modal/Modal';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { formatGroundTime } from '../schedule/scheduleViewModel';
import { usePlantsName } from '../sidebar/PlantPlan';
import { sowingNames } from './jobText';
import styles from './PlaceDialog.module.css';

interface Crop {
  cultivarId: string;
  planEntryId?: string;
}
export type PlaceRequest =
  ({ kind: 'place' | 'sow' } & Crop) | { kind: 'plant-out'; seedlingIds: string[] };

/** How many to offer when nothing says how many are wanted. */
const USUAL_COUNT = 4;

/** A bed or tray, and how many of what is asked for fit in it as it is now. */
interface Place {
  id: string;
  label: string;
  room: number;
  /** How many of those would take the places of planned plants. */
  planned: number;
}

const WORDS = {
  place: {
    verb: 'Place',
    done: 'placed',
    place: 'bed',
    full: 'no room',
    none: 'Add a bed to your garden first.',
    what: 'this crop',
  },
  sow: {
    verb: 'Sow',
    done: 'sown',
    place: 'tray',
    full: 'full',
    none: 'Add a tray first.',
    what: 'this crop',
  },
  'plant-out': {
    verb: 'Plant out',
    done: 'planted',
    place: 'bed',
    full: 'no room',
    none: 'Add a bed to your garden first.',
    what: 'these seedlings',
  },
} satisfies Record<PlaceRequest['kind'], object>;

function placesFor(request: PlaceRequest, garden: Garden, plan: Plan | null): Place[] {
  const labels = placeLabels(garden);
  const placeOf = ({ id }: { id: string }) => ({ id, label: labels.get(id) ?? '' });
  if (request.kind === 'sow') {
    return garden.nursery.trays.map((t) => ({
      ...placeOf(t),
      room: emptyCellCount(t),
      planned: 0,
    }));
  }
  const today = todayIso();
  const { plantings, collection } = garden;
  const times = groundTimes(garden, plan, today);
  return plantableParents(garden).map((parent) => {
    const place = placeOf(parent);
    if (request.kind === 'plant-out') {
      const moves = planOut(garden, request.seedlingIds, parent.id, plan, today);
      return { ...place, room: moves.length, planned: moves.filter((m) => m.replaces).length };
    }
    const free = freePositions(parent, plantings, request.cultivarId, Number.POSITIVE_INFINITY, {
      of: times,
      own: timeFor(request, plan, today, collection),
    });
    return { ...place, room: free.length, planned: 0 };
  });
}

/** Places the crop, or moves the seedlings, and returns how many. */
function carryOut(request: PlaceRequest, place: Place, count: number, plan: Plan | null): number {
  const { garden, placeMany, sowMany, plantOut } = useGardenStore.getState();
  if (request.kind !== 'plant-out') {
    const placeOrSow = request.kind === 'sow' ? sowMany : placeMany;
    return placing(() => placeOrSow(place.id, request.cultivarId, count, request.planEntryId));
  }
  // Those that have a place, which needn't be the first so many asked for.
  const moving = planOut(garden, request.seedlingIds, place.id, plan, todayIso())
    .slice(0, count)
    .map((m) => m.seedlingId);
  const plantIds = plantOut(moving, place.id, plan, todayIso());
  if (plantIds.length > 0) {
    const isHidden =
      useUiStore.getState().appMode === 'garden' && !plantIds.some(groundView().isShown);
    const planted = `${plantIds.length} planted in ${place.label}`;
    const text = isHidden ? `${planted}. ${sentence(notShown(plantIds.length))}.` : planted;
    useUiStore.getState().setNotice({ text, plantIds });
  }
  return plantIds.length;
}

/** The seedlings asked for that are still in a tray. */
function useSeedlings(request: PlaceRequest): PlantRef[] {
  const garden = useGardenStore((s) => s.garden);
  return useMemo(() => {
    const ids = new Set(request.kind === 'plant-out' ? request.seedlingIds : []);
    return plantRefs(garden, todayIso()).filter((p) => p.stage === 'seedling' && ids.has(p.id));
  }, [garden, request]);
}

/** The one crop and sowing a request is for, if it is for one. */
function cropOf(request: PlaceRequest, seedlings: PlantRef[], plan: Plan | null): Crop | undefined {
  if (request.kind !== 'plant-out') return request;
  const entries = new Set(seedlings.map((s) => plan && entryFor(s, plan)));
  const [entry] = entries;
  return entries.size === 1 && entry
    ? { cultivarId: entry.cultivarId, planEntryId: entry.id }
    : undefined;
}

/**
 * A sowing's seedlings and its planned plants are the same plants at two stages, so where one has
 * fewer, this offers the difference.
 */
function useUsualCount(kind: PlaceRequest['kind'], planEntryId: string | undefined): number {
  const garden = useGardenStore((s) => s.garden);
  const plan = useCurrentPlan();
  return useMemo(() => {
    const placements =
      (plan && placementsByEntry(garden, plan, todayIso()).get(planEntryId ?? '')) ?? [];
    const count = (stage: Stage) =>
      placements.reduce((sum, p) => sum + (p.stage === stage ? p.plantIds.length : 0), 0);
    const extraSeedlings = count('seedling') - count('planned');
    const short = kind === 'sow' ? -extraSeedlings : extraSeedlings;
    return short > 0 ? short : USUAL_COUNT;
  }, [garden, plan, kind, planEntryId]);
}

/** The outdoor step of the sowing asked for, where its cultivar has several. */
function useSowingName(crop: Crop | undefined): string | undefined {
  const collection = useGardenStore((s) => s.garden.collection);
  const plan = useCurrentPlan();
  if (!plan || !crop?.planEntryId) return undefined;
  const names = sowingNames(crop.cultivarId, plan, todayIso(), collection);
  return names.size > 1 ? names.get(crop.planEntryId) : undefined;
}

const fits = (room: number) => `${room} ${room === 1 ? 'fits' : 'fit'}`;

/** How many of these seedlings fit: "8 of 12 fit", or "all 12 fit". */
function fitsOf(room: number, total: number): string {
  if (total === 1) return fits(room);
  return room === total ? `all ${total} fit` : `${room} of ${total} ${room === 1 ? 'fits' : 'fit'}`;
}

/** What becomes of the seedlings that aren't moved. */
function stayingText(count: number, trays: number): string {
  if (count === 1) return 'The other one stays in its tray.';
  return `The other ${count} stay in ${trays === 1 ? 'the tray' : 'their trays'}.`;
}

/** Asks which bed or tray, and how many, and places them there. Whoever opens it takes the focus back. */
export function PlaceDialog({ request, onClose }: { request: PlaceRequest; onClose: () => void }) {
  const garden = useGardenStore((s) => s.garden);
  const plan = useCurrentPlan();
  const places = useMemo(() => placesFor(request, garden, plan), [request, garden, plan]);
  const words = WORDS[request.kind];
  const seedlings = useSeedlings(request);
  const seedlingsName = usePlantsName(seedlings);
  const crop = cropOf(request, seedlings, plan);
  const sowing = useSowingName(crop);
  const inGround =
    request.kind === 'place' &&
    formatGroundTime(timeFor(request, plan, todayIso(), garden.collection), plan?.year);
  const usualCount = useUsualCount(request.kind, crop?.planEntryId);
  const isMove = request.kind === 'plant-out';
  const total = seedlings.length;
  const usual = isMove ? total : usualCount;
  const name = isMove
    ? seedlingsName
    : (findCultivar(garden.collection, request.cultivarId)?.name ?? request.cultivarId);

  // Kept when its bed goes, so that no other bed is chosen without the gardener.
  const [placeId, setPlaceId] = useState(() => {
    const open = places.filter((p) => p.room > 0);
    // The tray on the screen, so that what is sown is seen.
    const { currentTrayId, selectedIds } = useUiStore.getState();
    const current = open.find((p) => p.id === currentTrayId);
    // A selected bed, or else the first with the most places planned for these seedlings, if any has.
    const isSelected = (p: Place) => Number(selectedIds.includes(p.id));
    const [likely] = open.toSorted(
      (a, b) => isSelected(b) - isSelected(a) || b.planned - a.planned,
    );
    return (current ?? likely)?.id;
  });
  const [typed, setTyped] = useState<string | null>(null);
  const place = places.find((p) => p.id === placeId);
  const room = place?.room ?? 0;
  const text = typed ?? String(Math.min(usual, room));
  const wanted = Number(text);
  const isWhole = Number.isInteger(wanted) && wanted > 0;
  const count = isWhole ? Math.min(wanted, room) : 0;

  const isGone = isMove && (total === 0 || (placeId !== undefined && !place));
  useEffect(() => {
    if (isGone) onClose();
  }, [isGone, onClose]);

  const formId = useId();
  const noteId = useId();
  const select = useRef<HTMLSelectElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const hasPlaces = places.length > 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list of beds comes and goes with them.
  useEffect(() => {
    (select.current ?? cancel.current)?.focus();
  }, [hasPlaces]);

  function note(): string {
    if (!place) {
      return places.some((p) => p.room > 0)
        ? `Choose a ${words.place}.`
        : `No ${words.place} has room for ${words.what}.`;
    }
    if (room === 0) return `${place.label} has no room left.`;
    if (!isWhole) return 'Enter a whole number, 1 or more.';
    const staying = isMove ? total - count : 0;
    const said: string[] = [];
    if (wanted > room) {
      const areAll = isMove && room === total;
      const most = areAll
        ? `There ${total === 1 ? 'is' : 'are'} only ${total}`
        : `Only ${fits(room)}`;
      said.push(`${most}, so ${room} will be ${words.done}.`);
    } else if (staying > 0 && count === room) {
      said.push(`${fitsOf(room, total)}.`);
    }
    if (staying > 0) {
      said.push(stayingText(staying, new Set(seedlings.map((s) => s.parentId)).size));
    }
    return said.join(' ');
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (place && count > 0 && carryOut(request, place, count, plan) > 0) onClose();
  }

  return (
    <Modal
      title={`${words.verb} ${name}`}
      onClose={onClose}
      className={styles.dialog}
      actions={
        <>
          <button ref={cancel} type="button" className={modalStyles.button} onClick={onClose}>
            {hasPlaces ? 'Cancel' : 'Close'}
          </button>
          {hasPlaces && (
            <button
              type="submit"
              form={formId}
              className={`${modalStyles.button} ${modalStyles.primary}`}
              disabled={count === 0}
            >
              {count > 0 ? `${words.verb} ${count}` : words.verb}
            </button>
          )}
        </>
      }
    >
      <form id={formId} className={styles.form} noValidate onSubmit={submit}>
        {sowing && <p className={styles.sowing}>{sowing}</p>}
        {inGround && <p className={styles.sowing}>In the ground {inGround}</p>}
        {hasPlaces ? (
          <>
            <label className={styles.field}>
              <span>{request.kind === 'sow' ? 'Tray' : 'Bed'}</span>
              <select
                ref={select}
                value={place?.id ?? ''}
                aria-describedby={noteId}
                onChange={(e) => setPlaceId(e.target.value)}
              >
                {!place && (
                  <option value="" disabled>
                    {places.some((p) => p.room > 0) ? `Choose a ${words.place}` : 'No room'}
                  </option>
                )}
                {places.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.room === 0}>
                    {p.label} (
                    {p.room === 0 ? words.full : isMove ? fitsOf(p.room, total) : fits(p.room)})
                  </option>
                ))}
              </select>
            </label>
            {room > 0 && (
              <label className={styles.field}>
                <span>How many</span>
                <input
                  type="number"
                  min={1}
                  max={room}
                  value={text}
                  aria-invalid={!isWhole}
                  aria-describedby={noteId}
                  onChange={(e) => setTyped(e.target.value)}
                />
              </label>
            )}
            <p id={noteId} className={styles.note} role="status">
              {note()}
            </p>
          </>
        ) : (
          <p>{words.none}</p>
        )}
      </form>
    </Modal>
  );
}

/**
 * Opens the dialog, and takes the focus back when it closes. With no request there is no button, and
 * if that is what the dialog's own work led to, `fallback` gets the focus.
 */
export function PlaceButton({
  request,
  text,
  name = text,
  describedBy,
  disabled,
  className,
  buttonRef,
  fallback,
}: {
  request: PlaceRequest | null;
  text: string;
  name?: string;
  describedBy?: string;
  disabled: boolean;
  className: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  fallback?: RefObject<HTMLElement | null>;
}) {
  // As it was when opened: what the dialog does changes what the button is for.
  const [opened, setOpened] = useState<PlaceRequest | null>(null);
  const ownRef = useRef<HTMLButtonElement>(null);
  const button = buttonRef ?? ownRef;
  const wasOpen = useRef(false);
  const isOpen = opened !== null;
  useEffect(() => {
    if (wasOpen.current && !isOpen) (button.current ?? fallback?.current)?.focus();
    wasOpen.current = isOpen;
  }, [isOpen, button, fallback]);

  return (
    <>
      {request && (
        <button
          ref={button}
          type="button"
          className={className}
          aria-label={name}
          aria-describedby={describedBy}
          disabled={disabled}
          onClick={() => setOpened(request)}
        >
          {text}
        </button>
      )}
      {opened && <PlaceDialog request={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
