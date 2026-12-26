import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { freePositions, plantableParents } from '../../model/bedSpace';
import { findCultivar } from '../../model/collection';
import { emptyCellCount } from '../../model/nursery';
import { placementsByEntry, type Stage } from '../../model/planLinks';
import { type Garden, parentLabel } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { Modal, modalStyles } from '../modal/Modal';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { sowingNames } from './jobText';
import styles from './PlaceDialog.module.css';

export type PlaceRequest = { kind: 'place' | 'sow'; cultivarId: string; planEntryId?: string };

/** How many to offer when nothing says how many are wanted. */
const USUAL_COUNT = 4;

/** A bed or tray, and how many of the crop fit in it as it is now. */
interface Place {
  id: string;
  label: string;
  room: number;
}

const WORDS = {
  place: {
    verb: 'Place',
    done: 'placed',
    place: 'bed',
    full: 'no room',
    none: 'Add a bed to your garden first.',
  },
  sow: { verb: 'Sow', done: 'sown', place: 'tray', full: 'full', none: 'Add a tray first.' },
} satisfies Record<PlaceRequest['kind'], object>;

function placesFor({ kind, cultivarId }: PlaceRequest, garden: Garden): Place[] {
  if (kind === 'sow') {
    return garden.nursery.trays.map((t) => ({ id: t.id, label: t.label, room: emptyCellCount(t) }));
  }
  return plantableParents(garden).map((parent) => ({
    id: parent.id,
    label: parentLabel(parent),
    room: freePositions(parent, garden.plantings, cultivarId, Number.POSITIVE_INFINITY).length,
  }));
}

/** Places the crop, and returns how many. */
function carryOut({ kind, cultivarId, planEntryId }: PlaceRequest, placeId: string, count: number) {
  const { placeMany, sowMany } = useGardenStore.getState();
  const place = kind === 'sow' ? sowMany : placeMany;
  return place(placeId, cultivarId, count, planEntryId);
}

/**
 * A sowing's seedlings and its planned plants are the same plants at two stages, so where one has
 * fewer, this offers the difference.
 */
function useUsualCount({ kind, planEntryId }: PlaceRequest): number {
  const garden = useGardenStore((s) => s.garden);
  const plan = useCurrentPlan();
  return useMemo(() => {
    const placements = (plan && placementsByEntry(garden, plan).get(planEntryId ?? '')) ?? [];
    const count = (stage: Stage) =>
      placements.reduce((sum, p) => sum + (p.stage === stage ? p.plantIds.length : 0), 0);
    const extraSeedlings = count('seedling') - count('planned');
    const short = kind === 'sow' ? -extraSeedlings : extraSeedlings;
    return short > 0 ? short : USUAL_COUNT;
  }, [garden, plan, kind, planEntryId]);
}

/** The outdoor step of the sowing asked for, where its cultivar has several. */
function useSowingName({ cultivarId, planEntryId }: PlaceRequest): string | undefined {
  const collection = useGardenStore((s) => s.garden.collection);
  const plan = useCurrentPlan();
  if (!plan || !planEntryId) return undefined;
  const names = sowingNames(cultivarId, plan, todayIso(), collection);
  return names.size > 1 ? names.get(planEntryId) : undefined;
}

const fits = (room: number) => `${room} ${room === 1 ? 'fits' : 'fit'}`;

/** Asks which bed or tray, and how many, and places them there. Whoever opens it takes the focus back. */
export function PlaceDialog({ request, onClose }: { request: PlaceRequest; onClose: () => void }) {
  const garden = useGardenStore((s) => s.garden);
  const places = useMemo(() => placesFor(request, garden), [request, garden]);
  const words = WORDS[request.kind];
  const name = findCultivar(garden.collection, request.cultivarId)?.name ?? request.cultivarId;
  const sowing = useSowingName(request);
  const usual = useUsualCount(request);

  // Kept when its bed goes, so that no other bed is chosen without the gardener.
  const [placeId, setPlaceId] = useState(() => {
    const open = places.filter((p) => p.room > 0);
    // The tray on the screen, so that what is sown is seen.
    const { currentTrayId } = useUiStore.getState();
    return (open.find((p) => p.id === currentTrayId) ?? open[0])?.id;
  });
  const [typed, setTyped] = useState<string | null>(null);
  const place = places.find((p) => p.id === placeId);
  const room = place?.room ?? 0;
  const text = typed ?? String(Math.min(usual, room));
  const wanted = Number(text);
  const isWhole = Number.isInteger(wanted) && wanted > 0;
  const count = isWhole ? Math.min(wanted, room) : 0;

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
        : `No ${words.place} has room for this crop.`;
    }
    if (room === 0) return `${place.label} has no room left.`;
    if (!isWhole) return 'Enter a whole number, 1 or more.';
    return wanted > room ? `Only ${fits(room)}, so ${room} will be ${words.done}.` : '';
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (place && count > 0 && carryOut(request, place.id, count) > 0) onClose();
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
                    {p.label} ({p.room === 0 ? words.full : fits(p.room)})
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
