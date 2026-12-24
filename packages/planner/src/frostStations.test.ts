import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nearestStation, parseStations } from './climate';

const stations = parseStations(
  readFileSync(new URL('../data/frost-stations.txt', import.meta.url), 'utf8'),
);

function at(lat: number, lon: number) {
  const found = nearestStation(stations, lat, lon);
  if (!found) throw new Error(`no station near ${lat}, ${lon}`);
  return found.station;
}

describe('the built station file', () => {
  it.each([
    ['Los Angeles', 34.05, -118.25],
    ['Miami', 25.8, -80.3],
    ['San Juan', 18.4, -66.1],
  ])('finds %s frost-free', (_, lat, lon) => {
    expect(at(lat, lon)).toMatchObject({
      frostPattern: 'frost-free',
      lastFrost: null,
      firstFrost: null,
    });
  });

  it('gives Seattle its frost dates', () => {
    expect(at(47.6, -122.3)).toMatchObject({ lastFrost: '03-13', firstFrost: '11-17' });
  });

  it('gives Boston its frost dates', () => {
    expect(at(42.36, -71.06)).toMatchObject({ lastFrost: '04-04', firstFrost: '11-09' });
  });

  it('gives Denver its frost dates', () => {
    const denver = at(39.74, -104.99);
    expect(denver.name).toContain('DENVER WATER DEPT');
    expect(denver).toMatchObject({ lastFrost: '04-30', firstFrost: '10-12' });
  });

  it('keeps Jackson, WY as any-month', () => {
    const jackson = stations.find((s) => s.name.startsWith('JACKSON, WY'));
    expect(jackson).toMatchObject({
      frostPattern: 'any-month',
      lastFrost: null,
      firstFrost: null,
    });
  });

  const named = (name: string) => stations.find((s) => s.name === name);

  it.each(['SAN FRANCISCO INTL AP, CA US', 'PHOENIX SKY HARBOR INTL AP, AZ US'])(
    'counts %s, which freezes in under half of years, as frost-free',
    (name) => {
      expect(named(name)).toMatchObject({
        frostPattern: 'frost-free',
        lastFrost: null,
        firstFrost: null,
      });
    },
  );

  it('keeps JACKSONVILLE NAS, which freezes in most years, seasonal', () => {
    expect(named('JACKSONVILLE NAS, FL US')).toMatchObject({ frostPattern: 'seasonal' });
  });

  it('has nothing near London', () => {
    expect(nearestStation(stations, 51.5, -0.1)).toBeNull();
  });

  it('holds every station that reports both frost columns', () => {
    const count = (pattern: string) => stations.filter((s) => s.frostPattern === pattern).length;
    expect(stations).toHaveLength(7305);
    expect(count('frost-free')).toBe(267);
    expect(count('any-month')).toBe(180);
  });

  it('gives dates to seasonal stations only', () => {
    for (const s of stations) {
      const dated = s.frostPattern === 'seasonal' ? expect.stringMatching(/^\d\d-\d\d$/) : null;
      expect([s.lastFrost, s.firstFrost]).toEqual([dated, dated]);
    }
  });

  it('reads no open ocean as a warm zone', () => {
    const warm = stations.filter((s) => s.lat > 35 && Number.parseInt(s.zone ?? '0', 10) >= 11);
    expect(warm).toEqual([]);
  });

  it('takes zones from the USDA map', () => {
    expect(at(25.8, -80.3).zone).toMatch(/^11[ab]$/);
    expect(at(44.98, -93.27).zone).toMatch(/^[45][ab]$/);
  });
});
