import { describe, expect, it } from 'vitest';
import {
  climateFromStation,
  estimateFromZone,
  nearestStation,
  parseStations,
  type Station,
} from './climate';

function station(overrides: Partial<Station> = {}): Station {
  return {
    name: 'ANYWHERE, ZZ US',
    lat: 40,
    lon: -100,
    zone: '8a',
    frostPattern: 'seasonal',
    lastFrost: '04-01',
    firstFrost: '11-01',
    ...overrides,
  };
}

const many = (count: number, overrides: Partial<Station> = {}) =>
  Array.from({ length: count }, () => station(overrides));

const frostFree = { frostPattern: 'frost-free', lastFrost: null, firstFrost: null } as const;

describe('parseStations', () => {
  it('reads one tab-separated station per line, with empty fields as null', () => {
    const text = [
      'frost-stations 1',
      'A1\tBOSTON, MA US\t42.3606\t-71.0097\t7a\tseasonal\t04-04\t11-09',
      'A2\tOFFSHORE\t18.4\t-66.1\t\tfrost-free\t\t',
      '',
    ].join('\n');
    expect(parseStations(text)).toEqual([
      {
        name: 'BOSTON, MA US',
        lat: 42.3606,
        lon: -71.0097,
        zone: '7a',
        frostPattern: 'seasonal',
        lastFrost: '04-04',
        firstFrost: '11-09',
      },
      { name: 'OFFSHORE', lat: 18.4, lon: -66.1, zone: null, ...frostFree },
    ]);
  });

  it('throws on a bad header', () => {
    expect(() => parseStations('frost-stations 2\n')).toThrow(/header/);
    expect(() => parseStations('<!doctype html>')).toThrow(/header/);
  });
});

describe('parseStations on a damaged file', () => {
  const good = 'A1\tBOSTON, MA US\t42.3606\t-71.0097\t7a\tseasonal\t04-04\t11-09';
  const parse = (line: string) => () =>
    parseStations(['frost-stations 1', good, line, good].join('\n'));

  it.each([
    ['cut short', 'A2\tSALEM, MA US\t42.5'],
    ['with too many fields', `${good}\textra`],
    ['with no name', good.replace('BOSTON, MA US', '')],
    ['with no latitude', good.replace('42.3606', '')],
    ['with a latitude past the pole', good.replace('42.3606', '142.3606')],
    ['with a longitude in words', good.replace('-71.0097', 'west')],
    ['with an unknown zone', good.replace('7a', '7c')],
    ['with an unknown frost pattern', good.replace('seasonal', 'mild')],
    ['with an impossible date', good.replace('04-04', '02-30')],
    ['that is seasonal without its dates', good.replace('04-04', '')],
    ['that is frost-free with dates', good.replace('seasonal', 'frost-free')],
  ])('names a line %s', (_, line) => {
    expect(parse(line)).toThrow(`Bad station on line 3: "${line}"`);
  });
});

describe('nearestStation', () => {
  // A degree of latitude is 69.09 miles.
  const north = (miles: number, name: string) => station({ name, lat: 40 + miles / 69.09 });

  it('takes the nearest station and gives its distance', () => {
    const found = nearestStation([north(30, 'FAR'), north(10, 'NEAR')], 40, -100);
    expect(found?.station.name).toBe('NEAR');
    expect(found?.miles).toBeCloseTo(10, 1);
  });

  it('returns null past 50 miles unless given a wider limit', () => {
    expect(nearestStation([north(49, 'A')], 40, -100)).not.toBeNull();
    expect(nearestStation([north(51, 'A')], 40, -100)).toBeNull();
    expect(nearestStation([north(51, 'A')], 40, -100, 60)?.station.name).toBe('A');
    expect(nearestStation([], 40, -100)).toBeNull();
  });
});

describe('climateFromStation', () => {
  it('names the station and holds no coordinates', () => {
    expect(climateFromStation(station({ name: 'BOSTON, MA US' }))).toEqual({
      source: 'location',
      hemisphere: 'north',
      zone: '8a',
      lastFrost: '04-01',
      firstFrost: '11-01',
      frostPattern: 'seasonal',
      placeLabel: 'BOSTON, MA US',
    });
  });
});

describe('climateFromStation south of the equator', () => {
  it('is southern', () => {
    const pagoPago = station({ name: 'PAGO PAGO WSO AP, AS AQ', lat: -14.3306, ...frostFree });
    expect(climateFromStation(pagoPago).hemisphere).toBe('south');
  });
});

describe('estimateFromZone', () => {
  const estimated = (stations: Station[], zone = '8') =>
    typeof estimateFromZone(stations, zone) === 'object';

  it('pools both halves for a whole zone and only one for a half', () => {
    const stations = [...many(20, { zone: '8a' }), ...many(20, { zone: '8b' })];
    expect(estimated(stations, '8')).toBe(true);
    expect(estimateFromZone(stations, '8a')).toBe('too-few-stations');
    expect(estimated([...stations, ...many(10, { zone: '8a' })], '8a')).toBe(true);
  });

  it('does not count zone 11 as part of zone 1, or the reverse', () => {
    expect(estimateFromZone(many(30, { zone: '11a' }), '1')).toBe('too-few-stations');
    expect(estimateFromZone(many(30, { zone: '1a' }), '11')).toBe('too-few-stations');
  });

  it('gives the median and the 5th to 95th percentile', () => {
    // Each of the 1st to the 21st twice over, so the percentiles fall on whole days.
    const stations = Array.from({ length: 42 }, (_, i) => {
      const day = String((i % 21) + 1).padStart(2, '0');
      return station({ lastFrost: `04-${day}`, firstFrost: `10-${day}` });
    });
    expect(estimateFromZone(stations, '8')).toEqual({
      lastFrost: '04-11',
      firstFrost: '10-11',
      lastRange: ['04-02', '04-20'],
      firstRange: ['10-02', '10-20'],
    });
  });

  it('needs 30 seasonal stations', () => {
    expect(estimateFromZone(many(29), '8')).toBe('too-few-stations');
    expect(estimated(many(30), '8')).toBe(true);
  });

  it.each([
    ['lastFrost', '02-01', '04-26', '04-27'],
    ['firstFrost', '09-01', '11-24', '11-25'],
  ] as const)('gives up when %s spreads over 84 days', (key, early, at84, at85) => {
    const zone = (late: string) => [...many(27, { [key]: early }), ...many(3, { [key]: late })];
    expect(estimated(zone(at84), '8')).toBe(true);
    expect(estimateFromZone(zone(at85), '8')).toBe('too-varied');
  });

  it('gives up when over 10% of the zone is frost-free or any-month', () => {
    expect(estimated([...many(36), ...many(4, frostFree)], '8')).toBe(true);
    expect(estimateFromZone([...many(35), ...many(4, frostFree)], '8')).toBe('not-seasonal');
    const anyMonth = { ...frostFree, frostPattern: 'any-month' } as const;
    expect(estimateFromZone([...many(35), ...many(4, anyMonth)], '8')).toBe('not-seasonal');
  });

  it('blames the pattern, not the count, when most of a small zone has no frost dates', () => {
    expect(estimateFromZone(many(4, frostFree), '8')).toBe('not-seasonal');
    expect(estimateFromZone([...many(4), ...many(3, frostFree)], '8')).toBe('too-few-stations');
  });

  it('counts days from August, so dates either side of New Year average sensibly', () => {
    const stations = [
      ...many(15, { lastFrost: '12-28', firstFrost: '12-28' }),
      ...many(15, { lastFrost: '01-04', firstFrost: '01-04' }),
    ];
    expect(estimateFromZone(stations, '8')).toEqual({
      lastFrost: '01-01',
      firstFrost: '01-01',
      lastRange: ['12-28', '01-04'],
      firstRange: ['12-28', '01-04'],
    });
  });
});
