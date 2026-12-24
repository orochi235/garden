import { addOffset } from './dates';
import type { Climate } from './types';

/** Dates the climate's 'MM-DD' frost dates for the spring of plan year `year`. */
export function resolveFrostDates(
  climate: Climate,
  year: number,
): { lastFrost?: string; firstFrost?: string } {
  const south = climate.hemisphere === 'south';
  const dates: { lastFrost?: string; firstFrost?: string } = {};
  // Each frost falls in the twelve months that begin with `startMonth` of `startYear`.
  if (climate.lastFrost) {
    dates.lastFrost = south
      ? dateFrom(climate.lastFrost, 2, year)
      : dateFrom(climate.lastFrost, 8, year - 1);
  }
  if (climate.firstFrost) {
    dates.firstFrost = south
      ? dateFrom(climate.firstFrost, 2, year + 1)
      : dateFrom(climate.firstFrost, 8, year);
  }
  return dates;
}

function dateFrom(monthDay: string, startMonth: number, startYear: number): string {
  const [month, dayOfMonth] = monthDay.split('-').map(Number);
  const year = month >= startMonth ? startYear : startYear + 1;
  // Adding months clamps, so 02-29 becomes 02-28 outside a leap year.
  const january = `${year}-01-${String(dayOfMonth).padStart(2, '0')}`;
  return addOffset(january, { amount: month - 1, unit: 'months' });
}
