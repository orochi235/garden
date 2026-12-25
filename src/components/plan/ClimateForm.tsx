import { type Climate, estimateFromZone, type NoEstimate, type ZoneEstimate } from '@eric/planner';
import { useEffect, useId, useRef, useState } from 'react';
import { loadStations, STATIONS_FAILED, useStationClimate } from '../../hooks/useStationClimate';
import styles from './ClimateForm.module.css';
import { stationName } from './stationName';

interface Props {
  climate: Climate;
  onChange: (climate: Climate) => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// February has 29, because a frost date has no year.
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ZONES = Array.from({ length: 13 }, (_, i) => [`${i + 1}`, `${i + 1}a`, `${i + 1}b`]).flat();
const FROST_NOTES: Record<Climate['frostPattern'], string | null> = {
  seasonal: null,
  'frost-free': "It rarely freezes here, so set each crop's date yourself.",
  'any-month': "It can freeze in any month here, so set each crop's date yourself.",
};

const NO_ESTIMATE: Record<NoEstimate, (zone: string) => string> = {
  'too-varied': (zone) => `Frost dates vary too much in zone ${zone} to estimate. Type yours.`,
  'too-few-stations': (zone) =>
    `There are too few weather stations with frost dates in zone ${zone} to estimate them. Type yours.`,
  'not-seasonal': (zone) =>
    `Too many weather stations in zone ${zone} rarely freeze, or can freeze in any month, to estimate frost dates. Type yours.`,
};

function distance(miles: number): string {
  const whole = Math.round(miles);
  if (whole === 0) return 'less than 1 mile away';
  return `${whole} ${whole === 1 ? 'mile' : 'miles'} away`;
}

function shortDate(date: string): string {
  const [month, day] = date.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

/** Where a garden is, for its frost dates. Its state is one plan's: key it by plan. */
export function ClimateForm({ climate, onChange }: Props) {
  const id = useId();
  const [usChecked, setUsChecked] = useState(climate.hemisphere !== 'south');
  const inUS = usChecked && climate.hemisphere !== 'south';
  const location = useStationClimate();
  const [lookup, setLookup] = useState<{
    zone: string;
    estimate: ZoneEstimate | NoEstimate;
  } | null>(null);
  const [zoneError, setZoneError] = useState<string | null>(null);

  // What a lookup finds is applied to the climate as it is by then. A zone's estimate is dropped
  // if anything was entered while it ran, and a location only if a frost date, a hemisphere, or
  // "US" was. These count entries, including ones too partial to report.
  const latest = useRef(climate);
  latest.current = climate;
  const edits = useRef(0);
  const overLocation = useRef(0);
  // Counts locations applied. Each starts the date fields afresh, half-typed dates and all.
  const [located, setLocated] = useState(0);
  // Whether a date field holds something that isn't yet a date the climate can store.
  const partly = useRef({ lastFrost: false, firstFrost: false });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Something was entered: a running zone lookup is stale, and so is an old error. */
  function edited() {
    edits.current++;
    setZoneError(null);
    location.dismiss();
  }

  function emit(next: Climate) {
    latest.current = next;
    onChange(next);
  }

  // A saved estimate needs its range looked up again.
  const savedZone = inUS && climate.source === 'zone' ? climate.zone : null;
  useEffect(() => {
    if (!savedZone) return;
    let current = true;
    loadStations().then(
      (stations) => {
        if (current) {
          setLookup({ zone: savedZone, estimate: estimateFromZone(stations, savedZone) });
        }
      },
      () => {
        if (current) setZoneError(STATIONS_FAILED);
      },
    );
    return () => {
      current = false;
    };
  }, [savedZone]);

  function hasDatesToKeep(): boolean {
    const { lastFrost, firstFrost, source, frostPattern } = latest.current;
    return Boolean(
      lastFrost ||
        firstFrost ||
        partly.current.lastFrost ||
        partly.current.firstFrost ||
        // A station's "no frost dates" is a looked-up answer too.
        (source === 'location' && frostPattern !== 'seasonal'),
    );
  }

  /** Fills the frost dates from the zone, if there are none to lose. */
  async function fillFromZone(zone: string) {
    if (hasDatesToKeep()) return;
    const asked = edits.current;
    let estimate: ZoneEstimate | NoEstimate;
    try {
      estimate = estimateFromZone(await loadStations(), zone);
    } catch {
      if (mounted.current && asked === edits.current) setZoneError(STATIONS_FAILED);
      return;
    }
    if (!mounted.current || asked !== edits.current) return;
    setLookup({ zone, estimate });
    // A location found in the meantime keeps its dates.
    if (typeof estimate === 'string' || hasDatesToKeep()) return;
    const { placeLabel: _, ...rest } = latest.current;
    emit({
      ...rest,
      source: 'zone',
      lastFrost: estimate.lastFrost,
      firstFrost: estimate.firstFrost,
      frostPattern: 'seasonal',
    });
  }

  /** The climate without any dates that came from a zone estimate. */
  function withoutEstimate(from: Climate): Climate {
    if (from.source !== 'zone') return from;
    return { ...from, source: 'typed', lastFrost: null, firstFrost: null };
  }

  function chooseZone(zone: string | null) {
    edited();
    emit({ ...withoutEstimate(latest.current), zone });
    if (zone && inUS) void fillFromZone(zone);
  }

  function chooseUS(checked: boolean) {
    overLocation.current++;
    edited();
    setUsChecked(checked);
    if (!checked) {
      if (latest.current.source === 'zone') emit(withoutEstimate(latest.current));
      return;
    }
    if (latest.current.hemisphere === 'south') emit({ ...latest.current, hemisphere: 'north' });
    if (latest.current.zone) void fillFromZone(latest.current.zone);
  }

  function typeDate(field: 'lastFrost' | 'firstFrost', date: string | null) {
    if (date === latest.current[field]) return;
    const { placeLabel: _, ...rest } = latest.current;
    emit({
      ...rest,
      source: 'typed',
      [field]: date,
      frostPattern: date ? 'seasonal' : rest.frostPattern,
    });
  }

  async function findLocation() {
    const asked = overLocation.current;
    const found = await location.run();
    if (!found || asked !== overLocation.current) return;
    setUsChecked(true);
    setLocated((n) => n + 1);
    setZoneError(null);
    emit({ ...found, zone: found.zone ?? latest.current.zone });
  }

  const { placeLabel } = climate;
  const miles = location.place?.name === placeLabel ? location.place?.miles : undefined;
  const estimate = lookup && lookup.zone === climate.zone ? lookup.estimate : null;
  const range = typeof estimate === 'string' ? null : estimate;
  const noEstimate = typeof estimate === 'string' ? NO_ESTIMATE[estimate] : null;
  const noDates = !climate.lastFrost && !climate.firstFrost;
  const frostNote = FROST_NOTES[climate.frostPattern];

  return (
    <div className={styles.form}>
      <button
        type="button"
        className={styles.button}
        disabled={location.status === 'loading'}
        onClick={findLocation}
      >
        Use my location
      </button>
      <div role="status">
        {location.status === 'loading' && <p>Looking for a weather station…</p>}
        {location.message && <p>{location.message}</p>}
        {climate.source === 'location' && placeLabel && (
          <p>
            {stationName(placeLabel)}
            {miles !== undefined && `, ${distance(miles)}`}
          </p>
        )}
      </div>

      <label className={styles.check}>
        <input type="checkbox" checked={inUS} onChange={(e) => chooseUS(e.target.checked)} />
        My garden is in the US
      </label>

      <div className={styles.row}>
        {!inUS && (
          <label className={styles.field}>
            Hemisphere
            <select
              value={climate.hemisphere}
              onChange={(e) => {
                overLocation.current++;
                edited();
                emit({ ...latest.current, hemisphere: e.target.value as Climate['hemisphere'] });
              }}
            >
              <option value="north">Northern</option>
              <option value="south">Southern</option>
            </select>
          </label>
        )}
        <label className={styles.field}>
          USDA zone
          <select value={climate.zone ?? ''} onChange={(e) => chooseZone(e.target.value || null)}>
            <option value="">Not set</option>
            {ZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="status">
        {inUS && zoneError && <p>{zoneError}</p>}
        {inUS && climate.source === 'zone' && range && (
          <p>
            Estimate for zone {climate.zone}: last frost is usually between{' '}
            {shortDate(range.lastRange[0])} and {shortDate(range.lastRange[1])}, and first frost
            between {shortDate(range.firstRange[0])} and {shortDate(range.firstRange[1])}.
          </p>
        )}
        {inUS && noDates && climate.frostPattern === 'seasonal' && climate.zone && noEstimate && (
          <p>{noEstimate(climate.zone)}</p>
        )}
        {frostNote && <p>{frostNote}</p>}
      </div>

      <div className={styles.row}>
        {(['lastFrost', 'firstFrost'] as const).map((field) => (
          <FrostDate
            key={`${field}-${located}`}
            id={`${id}-${field}`}
            label={field === 'lastFrost' ? 'Last frost' : 'First frost'}
            value={climate[field]}
            onEdit={() => {
              overLocation.current++;
              edited();
            }}
            onPartly={(is) => {
              partly.current[field] = is;
            }}
            onChange={(date) => typeDate(field, date)}
          />
        ))}
      </div>
    </div>
  );
}

function parts(date: string | null): { month: string; day: string } {
  if (!date) return { month: '', day: '' };
  const [month, day] = date.split('-');
  return { month, day: String(Number(day)) };
}

interface FrostDateProps {
  id: string;
  label: string;
  value: string | null;
  onEdit: () => void;
  /** Called on each render: whether something is entered that isn't a date. */
  onPartly: (partly: boolean) => void;
  /** A whole, possible 'MM-DD', or null. */
  onChange: (date: string | null) => void;
}

function FrostDate({ id, label, value, onEdit, onPartly, onChange }: FrostDateProps) {
  const [draft, setDraft] = useState(() => parts(value));
  const [seen, setSeen] = useState(value);
  // A new value from outside replaces whatever is half-typed.
  if (value !== seen) {
    setSeen(value);
    setDraft(parts(value));
  }

  const month = Number(draft.month);
  const day = Number(draft.day);
  const impossible = month > 0 && day > MONTH_DAYS[month - 1];
  const whole = month > 0 && day > 0 && !impossible;
  onPartly(!whole && Boolean(draft.month || draft.day));

  function edit(next: { month: string; day: string }) {
    onEdit();
    setDraft(next);
    const m = Number(next.month);
    const d = Number(next.day);
    const date =
      m && d && d <= MONTH_DAYS[m - 1] ? `${next.month}-${String(d).padStart(2, '0')}` : null;
    setSeen(date);
    onChange(date);
  }

  return (
    <fieldset className={styles.date}>
      <legend>{label}</legend>
      <div className={styles.row}>
        <label className={styles.field}>
          Month
          <select
            aria-label={`${label} month`}
            value={draft.month}
            onChange={(e) => edit({ ...draft, month: e.target.value })}
          >
            <option value="">—</option>
            {MONTHS.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Day
          <input
            aria-label={`${label} day`}
            aria-invalid={impossible}
            aria-describedby={impossible ? id : undefined}
            className={styles.day}
            inputMode="numeric"
            value={draft.day}
            onChange={(e) => edit({ ...draft, day: e.target.value.replace(/\D/g, '').slice(0, 2) })}
          />
        </label>
      </div>
      {impossible && (
        <p id={id} className={styles.error}>
          {MONTHS[month - 1]} has no day {day}.
        </p>
      )}
    </fieldset>
  );
}
