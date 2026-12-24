import { describe, expect, it } from 'vitest';
import { resolveFrostDates } from './frostYears';
import type { Climate } from './types';

function climate(
  hemisphere: Climate['hemisphere'],
  lastFrost: string | null,
  firstFrost: string | null,
): Climate {
  return {
    source: 'typed',
    hemisphere,
    zone: null,
    lastFrost,
    firstFrost,
    frostPattern: 'seasonal',
  };
}

describe('resolveFrostDates', () => {
  it.each([
    ['north', 2027, '04-20', '10-14', '2027-04-20', '2027-10-14'],
    ['north', 2027, '12-28', '01-02', '2026-12-28', '2028-01-02'],
    ['north', 2027, '02-29', '11-01', '2027-02-28', '2027-11-01'],
    ['south', 2027, '09-20', '05-10', '2027-09-20', '2028-05-10'],
    ['south', 2027, '01-10', '01-25', '2028-01-10', '2029-01-25'],
  ] as const)('%s %i: %s and %s', (hemisphere, year, last, first, lastDate, firstDate) => {
    expect(resolveFrostDates(climate(hemisphere, last, first), year)).toEqual({
      lastFrost: lastDate,
      firstFrost: firstDate,
    });
  });

  it('leaves out a date the climate does not have', () => {
    expect(resolveFrostDates(climate('north', null, null), 2027)).toEqual({});
  });
});
