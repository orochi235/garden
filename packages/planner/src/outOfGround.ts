import { addOffset, relative } from './dates';
import { resolveFrostDates } from './frostYears';
import type { Climate, CropTiming, Method } from './types';

/** When a crop comes out of the ground. It isn't there on that day. */
export interface OutOfGround {
  date?: string; // absent for a crop that stays, or that nothing says the end of
  basis?: string; // how the date was counted
  byHand: boolean;
  hasEstimate: boolean; // false leaves nothing to return to without a date by hand
  ignored?: true; // the entry has a date by hand, but no later than the day the crop goes in
}

const DOING = { indoors: 'transplanting', direct: 'sowing', plant: 'planting' };

/** Whether a perennial wouldn't survive the winter here. */
export function isTooCold({ minZone }: CropTiming, { zone }: Climate): boolean {
  return minZone !== undefined && zone !== null && Number.parseInt(zone, 10) < minZone;
}

/** The first first-frost date after a day, or none where the climate has none. */
function firstFrostAfter(day: string, climate: Climate): string | undefined {
  const year = Number(day.slice(0, 4));
  // The fall of a plan year can be in the calendar year after it, or in the south two after.
  return [year - 2, year - 1, year, year + 1]
    .flatMap((y) => resolveFrostDates(climate, y).firstFrost ?? [])
    .find((frost) => frost > day);
}

/** When a crop that goes in on `from` is expected to be done, if anything says. */
export function estimateOut(
  crop: CropTiming | undefined,
  method: Method,
  from: string,
  climate: Climate,
): { date: string; basis: string } | undefined {
  if (!crop) return undefined;
  const isKilled = crop.ends === 'frost' || crop.frostTender || isTooCold(crop, climate);
  const frost = isKilled ? firstFrostAfter(from, climate) : undefined;
  const atFrost = frost ? { date: frost, basis: 'on first frost' } : undefined;

  const picking = crop.ends === 'picked' ? crop.methods[method]?.picking : undefined;
  if (!picking) return crop.ends === 'picked' ? undefined : atFrost;
  const days = Math.round(picking.first.ideal + picking.lasts.ideal);
  const date = addOffset(from, { amount: days, unit: 'days' });
  return atFrost && atFrost.date < date ? atFrost : { date, basis: relative(days, DOING[method]) };
}

/** When a planned crop comes out: on the date set by hand if it can, and otherwise the estimate. */
export function outOfGround(
  crop: CropTiming,
  method: Method,
  from: string,
  climate: Climate,
  outDate: string | undefined,
): OutOfGround {
  const estimate = estimateOut(crop, method, from, climate);
  const hasEstimate = estimate !== undefined;
  if (outDate !== undefined && outDate > from) {
    return { date: outDate, basis: 'your date', byHand: true, hasEstimate };
  }
  const out = { ...estimate, byHand: false, hasEstimate };
  return outDate === undefined ? out : { ...out, ignored: true };
}
