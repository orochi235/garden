#!/usr/bin/env node

// Build packages/planner/data/frost-stations.txt: one line per NOAA station with
// its position, name, USDA hardiness zone, and median frost dates.
//
//   1. NOAA NCEI 1991-2020 Climate Normals, "by-station" annual/seasonal data:
//      the median day of the last spring frost and first fall frost (TMIN ≤ 32 °F
//      at 50% probability).
//      Source: https://www.ncei.noaa.gov/data/normals-annualseasonal/1991-2020/
//
//   2. USDA Plant Hardiness Zone Map (PHZM) 2023, prepared by the PRISM Climate
//      Group at OSU. ESRI BIL rasters at 30 arcsec (~800 m) resolution; each
//      pixel is the average annual extreme minimum temperature in °F.
//      Source: https://prism.oregonstate.edu/phzm/
//      License: free reproduction and redistribution under PRISM and USDA terms.
//      This script quantizes to half zones, so any rendered map must carry the
//      "not the official USDA Plant Hardiness Zone Map" disclaimer.
//
// Downloaded archives are cached under .cache/ at the repository root.

import { execFileSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { get } from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..', '..');
const CACHE_DIR = join(ROOT, '.cache');
const OUT_PATH = join(__dirname, '..', 'data', 'frost-stations.txt');
const READ_CONCURRENCY = 8;
const MAX_SEARCH_PIXELS = 3;

// ---------- NOAA source ----------

const NOAA_TAR_URL =
  'https://www.ncei.noaa.gov/data/normals-annualseasonal/1991-2020/archive/us-climate-normals_1991-2020_v1.0.1_annualseasonal_multivariate_by-station_c20230404.tar.gz';
const NOAA_TAR_PATH = join(CACHE_DIR, 'noaa-normals-annualseasonal.tar.gz');
const NOAA_EXTRACT_DIR = join(CACHE_DIR, 'noaa-normals-annualseasonal');

// ---------- PHZM zone source ----------

const PHZM_BASE = 'https://prism.oregonstate.edu/phzm/data/2023';
const PHZM_REGIONS = ['us', 'ak', 'hi', 'pr'];
const PHZM_DIR = join(CACHE_DIR, 'phzm');

// USDA zone N covers average annual extreme minimums from -60 + (N-1)*10 °F to
// -60 + N*10 °F. 'a' is the colder 5 °F of the band, and 'b' the warmer.
function tempFToZone(tempF) {
  const half = Math.min(25, Math.max(0, Math.floor((tempF + 60) / 5)));
  return `${Math.floor(half / 2) + 1}${half % 2 ? 'b' : 'a'}`;
}

// ---------- Generic download helper ----------

function downloadFollow(url, destPath, depth = 0) {
  if (depth > 5) throw new Error('too many redirects');
  return new Promise((resolve, reject) => {
    const req = get(url, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        downloadFollow(res.headers.location, destPath, depth + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        res.resume();
        return;
      }
      const out = createWriteStream(destPath);
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve()));
      out.on('error', reject);
    });
    req.on('error', reject);
  });
}

// ---------- NOAA ingest ----------

async function ensureNoaaTarball() {
  mkdirSync(CACHE_DIR, { recursive: true });
  if (existsSync(NOAA_TAR_PATH) && statSync(NOAA_TAR_PATH).size > 1_000_000) return;
  console.log(`[noaa] fetch ${NOAA_TAR_URL}`);
  await downloadFollow(NOAA_TAR_URL, NOAA_TAR_PATH);
  console.log(
    `[noaa] wrote ${NOAA_TAR_PATH} (${(statSync(NOAA_TAR_PATH).size / 1e6).toFixed(1)} MB)`,
  );
}

function ensureNoaaExtracted() {
  if (existsSync(NOAA_EXTRACT_DIR) && readdirSync(NOAA_EXTRACT_DIR).length > 100) return;
  mkdirSync(NOAA_EXTRACT_DIR, { recursive: true });
  console.log(`[noaa] extract ${NOAA_TAR_PATH} -> ${NOAA_EXTRACT_DIR}`);
  execFileSync('tar', ['-xzf', NOAA_TAR_PATH, '-C', NOAA_EXTRACT_DIR], { stdio: 'inherit' });
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') inQuotes = false;
      else cur += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ',') {
        out.push(cur);
        cur = '';
      } else cur += c;
    }
  }
  out.push(cur);
  return out;
}

const LAST_FROST = 'ANN-TMIN-PRBLST-T32FP50';
const FIRST_FROST = 'ANN-TMIN-PRBFST-T32FP50';
const GROWING_SEASON = 'ANN-TMIN-PRBGSL-T32FP50';
const FROST_YEARS_PERCENT = 'ANN-TMIN-PRBOCC-LSTH032';

/** One station's CSV as a record, or null if it doesn't report both frost columns. */
function parseStation(csv) {
  const [header, row] = csv.split(/\r?\n/);
  const cols = parseCsvLine(header);
  if (!cols.includes(LAST_FROST) || !cols.includes(FIRST_FROST)) return null;
  const values = parseCsvLine(row);
  const field = (name) => (values[cols.indexOf(name)] ?? '').trim();

  const station = {
    id: field('STATION'),
    name: field('NAME'),
    lat: field('LATITUDE'),
    lon: field('LONGITUDE'),
    frostPattern: 'seasonal',
    lastFrost: '',
    firstFrost: '',
  };
  const fail = (why) => {
    const shown = [LAST_FROST, FIRST_FROST, GROWING_SEASON, FROST_YEARS_PERCENT]
      .map((name) => `${name}=${field(name)} flag=${field(`meas_flag_${name}`)}`)
      .join(', ');
    throw new Error(`${station.id} ${station.name}: ${why} (${shown})`);
  };

  const dates = [field(LAST_FROST), field(FIRST_FROST)];
  if (dates.every((date) => /^\d\d\/\d\d$/.test(date))) {
    const occurrence = field(FROST_YEARS_PERCENT);
    const percent = Number(occurrence);
    if (!occurrence || !(percent >= 0 && percent <= 100)) fail('unreadable frost occurrence');
    // The median dates cover only the years that froze, so here the median year has no frost.
    if (percent < 50) station.frostPattern = 'frost-free';
    else [station.lastFrost, station.firstFrost] = dates.map((date) => date.replace('/', '-'));
    return station;
  }
  if (!dates.every((date) => Number(date) === -9999)) fail('unreadable frost dates');
  const flags = [LAST_FROST, FIRST_FROST].map((name) => field(`meas_flag_${name}`));
  if (flags.every((flag) => flag === 'Y') && Number(field(GROWING_SEASON)) === 365) {
    station.frostPattern = 'frost-free';
  } else if (flags.every((flag) => flag === 'V')) {
    station.frostPattern = 'any-month';
  } else {
    fail('no frost dates, and neither frost-free nor any-month');
  }
  return station;
}

async function readNoaaStations() {
  const files = readdirSync(NOAA_EXTRACT_DIR, { recursive: true }).filter((f) =>
    f.endsWith('.csv'),
  );
  console.log(`[noaa] csv files: ${files.length}`);
  if (files.length === 0) throw new Error('no NOAA CSVs extracted');

  const stations = [];
  let next = 0;
  async function readFiles() {
    while (next < files.length) {
      const file = files[next++];
      const station = parseStation(await readFile(join(NOAA_EXTRACT_DIR, file), 'utf8'));
      if (station) stations.push(station);
    }
  }
  await Promise.all(Array.from({ length: READ_CONCURRENCY }, readFiles));
  console.log(`[noaa] stations with frost columns: ${stations.length}`);
  return stations;
}

// ---------- PHZM ingest ----------

async function ensurePhzmRegion(region) {
  mkdirSync(PHZM_DIR, { recursive: true });
  const zipPath = join(PHZM_DIR, `phzm_${region}_grid_2023.zip`);
  const bilPath = join(PHZM_DIR, `phzm_${region}_grid_2023.bil`);
  const hdrPath = join(PHZM_DIR, `phzm_${region}_grid_2023.hdr`);
  if (existsSync(bilPath) && existsSync(hdrPath)) return { bilPath, hdrPath };
  if (!existsSync(zipPath) || statSync(zipPath).size < 1000) {
    const url = `${PHZM_BASE}/phzm_${region}_grid_2023.zip`;
    console.log(`[phzm] fetch ${url}`);
    await downloadFollow(url, zipPath);
  }
  console.log(`[phzm] unzip ${zipPath}`);
  execFileSync('unzip', ['-o', zipPath, '-d', PHZM_DIR], { stdio: 'inherit' });
  return { bilPath, hdrPath };
}

function parsePhzmHeader(hdrPath) {
  const txt = readFileSync(hdrPath, 'utf8');
  const fields = {};
  for (const line of txt.split(/\r?\n/)) {
    const m = /^(\w+)\s+(\S.*?)\s*$/.exec(line);
    if (m) fields[m[1].toUpperCase()] = m[2];
  }
  if (fields.LAYOUT !== 'BIL') throw new Error(`unsupported layout: ${fields.LAYOUT}`);
  if (fields.PIXELTYPE !== 'FLOAT' || fields.NBITS !== '32') {
    throw new Error(`unsupported pixel: ${fields.PIXELTYPE}/${fields.NBITS}`);
  }
  if (fields.BYTEORDER !== 'I') throw new Error(`unsupported byteorder: ${fields.BYTEORDER}`);
  return {
    nrows: parseInt(fields.NROWS, 10),
    ncols: parseInt(fields.NCOLS, 10),
    ulx: parseFloat(fields.ULXMAP), // longitude of center of upper-left pixel
    uly: parseFloat(fields.ULYMAP), // latitude of center of upper-left pixel
    xdim: parseFloat(fields.XDIM),
    ydim: parseFloat(fields.YDIM),
    nodata: parseFloat(fields.NODATA),
  };
}

async function loadPhzmRegion(region) {
  const { bilPath, hdrPath } = await ensurePhzmRegion(region);
  const hdr = parsePhzmHeader(hdrPath);
  const buf = readFileSync(bilPath);
  if (buf.length < hdr.nrows * hdr.ncols * 4) {
    throw new Error(`bil truncated: ${bilPath}`);
  }
  return { hdr, view: new DataView(buf.buffer, buf.byteOffset, buf.byteLength) };
}

/** The pixel's temperature, or null off the raster or over ocean and other land. */
function readPixel({ hdr, view }, r, c) {
  if (r < 0 || r >= hdr.nrows || c < 0 || c >= hdr.ncols) return null;
  const v = view.getFloat32((r * hdr.ncols + c) * 4, true);
  return !Number.isFinite(v) || v === hdr.nodata || v < -200 ? null : v;
}

/**
 * The zone at the station's pixel. Coastal stations can sit on a pixel with no
 * data, so the search widens one ring at a time, always reading the raster itself.
 */
function zoneAt(regions, lat, lon) {
  // The Alaska raster runs past 180° W, where the Aleutians have east longitudes.
  const lons = lon > 0 ? [lon, lon - 360] : [lon];
  for (let ring = 0; ring <= MAX_SEARCH_PIXELS; ring++) {
    let best = null;
    for (const region of regions) {
      const { hdr } = region;
      for (const x of lons) {
        const row = Math.round((hdr.uly - lat) / hdr.ydim);
        const col = Math.round((x - hdr.ulx) / hdr.xdim);
        for (let dr = -ring; dr <= ring; dr++) {
          for (let dc = -ring; dc <= ring; dc++) {
            if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
            const tempF = readPixel(region, row + dr, col + dc);
            const distance = dr * dr + dc * dc;
            if (tempF !== null && (!best || distance < best.distance)) best = { tempF, distance };
          }
        }
      }
    }
    if (best) return tempFToZone(best.tempF);
  }
  return '';
}

// ---------- Write ----------

async function main() {
  await ensureNoaaTarball();
  ensureNoaaExtracted();
  const stations = await readNoaaStations();
  const regions = [];
  for (const region of PHZM_REGIONS) regions.push(await loadPhzmRegion(region));

  stations.sort((a, b) => (a.id < b.id ? -1 : 1));
  const counts = { seasonal: 0, 'frost-free': 0, 'any-month': 0, 'no zone': 0 };
  const lines = stations.map((s) => {
    const zone = zoneAt(regions, Number(s.lat), Number(s.lon));
    counts[s.frostPattern]++;
    if (!zone) counts['no zone']++;
    return [s.id, s.name, s.lat, s.lon, zone, s.frostPattern, s.lastFrost, s.firstFrost].join('\t');
  });

  const text = `${['frost-stations 1', ...lines].join('\n')}\n`;
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, text);
  console.log(
    `[done] ${Object.entries(counts)
      .map(([name, count]) => `${name}: ${count}`)
      .join(', ')}`,
  );
  console.log(`[done] ${OUT_PATH}: ${lines.length} stations, ${Buffer.byteLength(text)} bytes`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
