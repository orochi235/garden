import {
  type Climate,
  climateFromStation,
  nearestStation,
  parseStations,
  type Station,
} from '@eric/planner';
import stationsUrl from '@eric/planner/frost-stations.txt?url';
import { useCallback, useEffect, useRef, useState } from 'react';

export const STATIONS_FAILED =
  "Couldn't load the weather station list. Type your frost dates instead.";
const NO_LOCATION = "Couldn't get your location. Type your frost dates instead.";
const NO_STATION = 'No US weather station near you. Type your frost dates instead.';

let stations: Promise<Station[]> | null = null;

/** The NOAA station list, fetched once. A failed fetch is tried again on the next call. */
export function loadStations(): Promise<Station[]> {
  stations ??= fetch(stationsUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Station file: HTTP ${response.status}`);
      return parseStations(await response.text());
    })
    .catch((error) => {
      stations = null;
      throw error;
    });
  return stations;
}

interface State {
  status: 'idle' | 'loading' | 'ready' | 'error';
  message: string | null;
  place: { name: string; miles: number } | null;
}

/** The browser's coordinates, or null if it won't say. */
function position(): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (found) => resolve(found.coords),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  });
}

/**
 * The climate of the weather station nearest the browser's location. `run` resolves to null when
 * there is none to report: the lookup failed, or the component has unmounted. The coordinates are
 * used for that one search and then dropped.
 */
export function useStationClimate(): State & {
  run(): Promise<Climate | null>;
  /** Drops the message a failed lookup left. */
  dismiss(): void;
} {
  const [state, setState] = useState<State>({ status: 'idle', message: null, place: null });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (): Promise<Climate | null> => {
    const fail = (message: string) => {
      if (mounted.current) setState({ status: 'error', message, place: null });
      return null;
    };
    setState({ status: 'loading', message: null, place: null });
    const coords = await position();
    if (!coords) return fail(NO_LOCATION);
    let list: Station[];
    try {
      list = await loadStations();
    } catch {
      return fail(STATIONS_FAILED);
    }
    const nearest = nearestStation(list, coords.latitude, coords.longitude);
    if (!nearest) return fail(NO_STATION);
    if (!mounted.current) return null;
    const place = { name: nearest.station.name, miles: nearest.miles };
    setState({ status: 'ready', message: null, place });
    return climateFromStation(nearest.station);
  }, []);

  const dismiss = useCallback(() => {
    setState((was) =>
      was.status === 'error' ? { status: 'idle', message: null, place: null } : was,
    );
  }, []);

  return { ...state, run, dismiss };
}
