import { addOffset, isMonthDay } from './dates';
import type { Climate } from './types';

export interface Station {
  name: string;
  lat: number;
  lon: number;
  zone: string | null;
  frostPattern: Climate['frostPattern'];
  lastFrost: string | null;
  firstFrost: string | null;
}

export interface ZoneEstimate {
  lastFrost: string;
  firstFrost: string;
  lastRange: [string, string]; // 5th to 95th percentile
  firstRange: [string, string];
}

/** Why a zone has no estimate. */
export type NoEstimate =
  | 'too-varied' // its frost dates are too spread out
  | 'too-few-stations' // with frost dates
  | 'not-seasonal'; // too many stations are frost-free or can freeze in any month

const HEADER = 'frost-stations 1';
const EARTH_RADIUS_MILES = 3958.8;
const MIN_STATIONS = 30;
const MAX_NOT_SEASONAL_SHARE = 0.1;
const MAX_SPREAD_DAYS = 84;
// Dates are counted from here, so that midwinter doesn't fall between two years.
const SEASON_START = '2026-08-01';

export function parseStations(text: string): Station[] {
  const [header, ...lines] = text.split(/\r?\n/);
  if (header !== HEADER) throw new Error(`Bad station file header: expected "${HEADER}".`);
  return lines.flatMap((line, i) => {
    if (!line) return [];
    const station = parseStation(line);
    if (!station) throw new Error(`Bad station on line ${i + 2}: "${line}"`);
    return station;
  });
}

function parseStation(line: string): Station | null {
  const fields = line.split('\t');
  // The first field is the NOAA station id, which only orders the file.
  const [, name, lat, lon, zone, frostPattern, lastFrost, firstFrost] = fields;
  if (fields.length !== 8 || !name) return null;
  if (!isDegrees(lat, 90) || !isDegrees(lon, 180)) return null;
  if (zone && !isZone(zone)) return null;
  if (frostPattern === 'seasonal') {
    if (!isMonthDay(lastFrost) || !isMonthDay(firstFrost)) return null;
  } else if (frostPattern === 'frost-free' || frostPattern === 'any-month') {
    if (lastFrost || firstFrost) return null;
  } else {
    return null;
  }
  return {
    name,
    lat: Number(lat),
    lon: Number(lon),
    zone: zone || null,
    frostPattern,
    lastFrost: lastFrost || null,
    firstFrost: firstFrost || null,
  };
}

function isDegrees(text: string, max: number): boolean {
  return /^-?\d+(\.\d+)?$/.test(text) && Math.abs(Number(text)) <= max;
}

/** Whether `text` is a USDA zone, '1' to '13', with or without its half. */
export function isZone(text: string): boolean {
  return /^([1-9]|1[0-3])[ab]?$/.test(text);
}

function milesBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a));
}

export function nearestStation(
  stations: Station[],
  lat: number,
  lon: number,
  maxMiles = 50,
): { station: Station; miles: number } | null {
  let nearest: { station: Station; miles: number } | null = null;
  for (const station of stations) {
    const miles = milesBetween(lat, lon, station.lat, station.lon);
    if (miles <= maxMiles && (!nearest || miles < nearest.miles)) nearest = { station, miles };
  }
  return nearest;
}

export function climateFromStation(station: Station): Climate {
  return {
    source: 'location',
    hemisphere: station.lat < 0 ? 'south' : 'north',
    zone: station.zone,
    lastFrost: station.lastFrost,
    firstFrost: station.firstFrost,
    frostPattern: station.frostPattern,
    placeLabel: station.name,
  };
}

/** The zone's usual frost dates, or why it has none. A whole zone like '8' takes both its halves. */
export function estimateFromZone(stations: Station[], zone: string): ZoneEstimate | NoEstimate {
  const inZone = stations.filter((s) => s.zone === zone || s.zone?.replace(/[ab]$/, '') === zone);
  const seasonal = inZone.filter((s) => s.frostPattern === 'seasonal');
  const others = inZone.length - seasonal.length;
  // Where most stations have no frost dates, that is the reason, however few there are.
  if (others > seasonal.length) return 'not-seasonal';
  if (seasonal.length < MIN_STATIONS) return 'too-few-stations';
  if (others > inZone.length * MAX_NOT_SEASONAL_SHARE) return 'not-seasonal';

  const last = summarize(seasonal.map((s) => s.lastFrost as string));
  const first = summarize(seasonal.map((s) => s.firstFrost as string));
  if (!last || !first) return 'too-varied';
  return {
    lastFrost: last.median,
    firstFrost: first.median,
    lastRange: last.range,
    firstRange: first.range,
  };
}

/** The median and 5th to 95th percentile of some 'MM-DD' dates, or null if too spread out. */
function summarize(dates: string[]): { median: string; range: [string, string] } | null {
  const days = dates.map(seasonDay).sort((a, b) => a - b);
  // Interpolates between the two nearest ranks, then rounds to a whole day.
  const percentile = (p: number) => {
    const rank = (days.length - 1) * p;
    const below = days[Math.floor(rank)];
    const above = days[Math.ceil(rank)];
    return Math.round(below + (above - below) * (rank - Math.floor(rank)));
  };
  const low = percentile(0.05);
  const high = percentile(0.95);
  if (high - low > MAX_SPREAD_DAYS) return null;
  return { median: monthDay(percentile(0.5)), range: [monthDay(low), monthDay(high)] };
}

function seasonDay(date: string): number {
  const [month, day] = date.split('-').map(Number);
  // Neither year is a leap year, so 02-29 counts as 03-01.
  const year = month >= 8 ? 2026 : 2027;
  return (Date.UTC(year, month - 1, day) - Date.parse(SEASON_START)) / 86_400_000;
}

function monthDay(seasonDay: number): string {
  return addOffset(SEASON_START, { amount: seasonDay, unit: 'days' }).slice(5);
}
