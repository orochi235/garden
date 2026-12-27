import type { Plan } from '@eric/planner';
import { pairsInOnePlace } from './bedSpace';
import { findCultivar } from './collection';
import { ALWAYS, type GroundTime, isInGround, overlaps } from './groundTime';
import { entryFor, plantingStage, plantName } from './planLinks';
import type { Garden, Planting } from './types';

/** Two sowings with plants in one place at the same time. */
export interface Clash {
  /** The first to go in comes first. */
  names: [string, string];
  plantIds: string[];
  /** The days they share, up to `to`: null where nothing dates them, or where both stay. */
  from: string | null;
  to: string | null;
  /** Whether `to` is an estimate. */
  estimated: boolean;
  /** Those of the first sowing that are still in the way of one whose day has come. */
  finish?: { name: string; plantIds: string[] };
}

type Shared = Pick<GroundTime, 'from' | 'to' | 'estimated'>;

const later = (a: string | null, b: string | null) => (!a || (b && b > a) ? b : a);

const isBefore = (a: GroundTime, b: GroundTime) => (a.from ?? '') < (b.from ?? '');

/** The days that two plants are both in the ground. */
function shared(a: GroundTime, b: GroundTime): Shared {
  const { to, estimated } = !b.to || (a.to && a.to <= b.to) ? a : b;
  return { from: later(a.from, b.from), to, estimated };
}

/** The days from the start of the first to the end of the last. */
function spanning(a: Shared, b: Shared): Shared {
  const { to, estimated } = !a.to || (b.to && b.to <= a.to) ? a : b;
  return { from: !a.from || (b.from && a.from <= b.from) ? a.from : b.from, to, estimated };
}

/** Which sowing a planting is of: its plan entry, or its variety where it has none. */
const sowingIn = (plan: Plan | null, today: string) => (p: Planting) =>
  (plan && entryFor({ ...p, stage: plantingStage(p, today) }, plan)?.id) ?? `of ${p.cultivarId}`;

/**
 * The sowings in a bed whose plants' footprints overlap while both are in the ground, soonest first,
 * without those already past.
 */
export function clashesIn(
  parentId: string,
  garden: Garden,
  times: Map<string, GroundTime>,
  plan: Plan | null,
  today: string,
): Clash[] {
  const { collection } = garden;
  const timeOf = (p: Planting) => times.get(p.id) ?? ALWAYS;
  const sowing = sowingIn(plan, today);
  const nameOf = (p: Planting) =>
    plan
      ? plantName({ ...p, stage: plantingStage(p, today) }, plan, collection)
      : (findCultivar(collection, p.cultivarId)?.name ?? p.cultivarId);

  const plants = garden.plantings.filter((p) => p.parentId === parentId);
  const pairs = new Map<string, { first: Planting; second: Planting; days: Shared }[]>();
  for (const [a, b] of pairsInOnePlace(plants)) {
    if (sowing(a) === sowing(b) || !overlaps(timeOf(a), timeOf(b))) continue;
    const days = shared(timeOf(a), timeOf(b));
    if (days.to && days.to <= today) continue;
    const [first, second] = isBefore(timeOf(b), timeOf(a)) ? [b, a] : [a, b];
    const key = JSON.stringify([sowing(a), sowing(b)].sort());
    pairs.set(key, [...(pairs.get(key) ?? []), { first, second, days }]);
  }

  const inWay = ({ first, second }: { first: Planting; second: Planting }) => {
    const { from } = timeOf(second);
    return first.plantedOn && from && first.plantedOn < from && from <= today;
  };
  return [...pairs.values()]
    .map((of): Clash => {
      const { first, second } = of.reduce((a, b) =>
        isBefore(timeOf(b.first), timeOf(a.first)) ? b : a,
      );
      const clashing = new Set(of.flatMap((pair) => [pair.first.id, pair.second.id]));
      const done = of.filter(inWay).map((pair) => pair.first);
      const toFinish = done.filter((p) => sowing(p) === sowing(done[0]));
      return {
        names: [nameOf(first), nameOf(second)],
        plantIds: plants.filter((p) => clashing.has(p.id)).map((p) => p.id),
        ...of.map(({ days }) => days).reduce(spanning),
        ...(toFinish.length > 0 && {
          finish: {
            name: nameOf(toFinish[0]),
            plantIds: [...new Set(toFinish.map((p) => p.id))],
          },
        }),
      };
    })
    .sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
}

/**
 * The planned plants in a bed whose turn it is to go in, by id. Where several follow each other in
 * one place, that is the one whose time it is, or else the next. None goes where another planted
 * crop still stands.
 */
export function readyToPlant(
  parentId: string,
  garden: Garden,
  times: Map<string, GroundTime>,
  plan: Plan | null,
  today: string,
): string[] {
  const timeOf = (p: Planting) => times.get(p.id) ?? ALWAYS;
  const isOver = (p: Planting) => {
    const { to } = timeOf(p);
    return to !== null && to <= today;
  };
  /** Whether `a` has its turn before `b`, which isn't in the ground with it. */
  const goesFirst = (a: Planting, b: Planting) => {
    if (isInGround(timeOf(a), today)) return true;
    if (isInGround(timeOf(b), today)) return false;
    // One whose time is over has missed its turn.
    if (isOver(a) !== isOver(b)) return isOver(b);
    return isBefore(timeOf(a), timeOf(b)) !== isOver(a);
  };
  const sowing = sowingIn(plan, today);

  const plants = garden.plantings.filter((p) => p.parentId === parentId);
  const waiting = new Set<Planting>();
  for (const [a, b] of pairsInOnePlace(plants)) {
    if (a.plantedOn && b.plantedOn) continue;
    if (a.plantedOn || b.plantedOn) {
      const [standing, planned] = a.plantedOn ? [a, b] : [b, a];
      if (!isOver(standing) && sowing(standing) !== sowing(planned)) waiting.add(planned);
    } else if (!overlaps(timeOf(a), timeOf(b))) {
      waiting.add(goesFirst(a, b) ? b : a);
    }
  }
  return plants.filter((p) => !p.plantedOn && !waiting.has(p)).map((p) => p.id);
}
