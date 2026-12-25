import { type Climate, EMPTY_CLIMATE } from '@eric/planner';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const row = (name: string, lat: number, zone: string, last: string, first: string) =>
  ['X', name, lat, -71.0106, zone, 'seasonal', last, first].join('\t');

const pad = (n: number) => String(n).padStart(2, '0');

const STATIONS = [
  'frost-stations 1',
  row('BOSTON LOGAN INTL AP, MA US', 42.3606, '', '04-04', '11-09'),
  ['X', 'MIAMI, FL US', 25.79, -80.3, '', 'frost-free', '', ''].join('\t'),
  // Zone 7: last frosts Apr 1 to 30, so there is an estimate.
  ...Array.from({ length: 30 }, (_, i) =>
    row(`SEVEN ${i}, VA US`, 37, '7a', `04-${pad(i + 1)}`, '10-25'),
  ),
  // Zone 9: half in December, half in April, so too spread out.
  ...Array.from({ length: 30 }, (_, i) =>
    row(`NINE ${i}, AZ US`, 33, '9b', i % 2 ? '12-15' : '04-15', '11-20'),
  ),
  // Zone 2: too few to go by. Zone 12: no frost.
  row('TWO, AK US', 65, '2a', '05-30', '08-20'),
  ['X', 'TWELVE, HI US', 21, -157, '12a', 'frost-free', '', ''].join('\t'),
].join('\n');

const BOSTON: Climate = {
  source: 'location',
  hemisphere: 'north',
  zone: null,
  lastFrost: '04-04',
  firstFrost: '11-09',
  frostPattern: 'seasonal',
  placeLabel: 'BOSTON LOGAN INTL AP, MA US',
};
// About two miles north of the station.
const NEAR_BOSTON = { coords: { latitude: 42.3896, longitude: -71.0106 } };

type Position = (p: typeof NEAR_BOSTON) => void;
type Refusal = (e: { code: number; PERMISSION_DENIED: number }) => void;

const getCurrentPosition = vi.fn<(ok: Position, fail: Refusal) => void>();
const fetchStations = vi.fn();
const onChange = vi.fn<(c: Climate) => void>();
let ClimateForm: typeof import('./ClimateForm').ClimateForm;

beforeEach(async () => {
  // A fresh module each time, so one test's station list isn't cached for the next.
  vi.resetModules();
  ({ ClimateForm } = await import('./ClimateForm'));
  getCurrentPosition.mockReset().mockImplementation((ok) => ok(NEAR_BOSTON));
  fetchStations.mockImplementation(async () => new Response(STATIONS));
  onChange.mockReset();
  vi.stubGlobal('fetch', fetchStations);
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Harness({ initial }: { initial: Partial<Climate> }) {
  const [climate, setClimate] = useState<Climate>({ ...EMPTY_CLIMATE, ...initial });
  return (
    <ClimateForm
      climate={climate}
      onChange={(c) => {
        onChange(c);
        setClimate(c);
      }}
    />
  );
}

function setup(initial: Partial<Climate> = {}) {
  const view = render(<Harness initial={initial} />);
  return { user: userEvent.setup(), ...view };
}

const last = () => onChange.mock.lastCall?.[0];
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const useLocation = () => screen.getByRole('button', { name: 'Use my location' });
/** Holds the station file back until the returned function is called. */
function holdStations() {
  let release = () => {};
  fetchStations.mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        release = () => resolve(new Response(STATIONS));
      }),
  );
  return () => act(async () => release());
}
const usBox = () => screen.getByRole('checkbox', { name: 'My garden is in the US' });
const zoneSelect = () => screen.getByRole('combobox', { name: 'USDA zone' });

describe('location', () => {
  it("fills the nearest station's climate and names it", async () => {
    const { user } = setup({ zone: '6b' });
    await user.click(useLocation());
    expect(await screen.findByText('Boston Logan Intl AP, 2 miles away')).toBeTruthy();
    // The station has no zone, so the one already chosen stays.
    expect(last()).toEqual({ ...BOSTON, zone: '6b' });
    expect(field('Last frost month').value).toBe('04');
    expect(field('Last frost day').value).toBe('4');
  });

  it.each([
    ["O'NEILL, NE US", "O'Neill"],
    ["MUND'S PARK, AZ US", "Mund's Park"],
    ['MCCLOUD 4SE, CA US', 'McCloud 4SE'],
    ['POMONA/FAIRPLEX AFB, CA US', 'Pomona/Fairplex AFB'],
  ])('writes the station name %s as %s', (placeLabel, name) => {
    setup({ ...BOSTON, placeLabel });
    expect(screen.getByText(name)).toBeTruthy();
  });

  it('says so when permission is refused, and keeps the dates', async () => {
    getCurrentPosition.mockImplementation((_, fail) => fail({ code: 1, PERMISSION_DENIED: 1 }));
    const { user } = setup({ lastFrost: '05-01' });
    await user.click(useLocation());
    expect(
      await screen.findByText("Couldn't get your location. Type your frost dates instead."),
    ).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(field('Last frost day').value).toBe('1');
  });

  it('says when there is no station within 50 miles', async () => {
    getCurrentPosition.mockImplementation((ok) => ok({ coords: { latitude: 0, longitude: 0 } }));
    const { user } = setup();
    await user.click(useLocation());
    expect(
      await screen.findByText('No US weather station near you. Type your frost dates instead.'),
    ).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says when the station list fails to load, and tries again next time', async () => {
    fetchStations.mockRejectedValueOnce(new Error('offline'));
    const { user } = setup();
    await user.click(useLocation());
    expect(
      await screen.findByText(
        "Couldn't load the weather station list. Type your frost dates instead.",
      ),
    ).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    await user.click(useLocation());
    expect(await screen.findByText('Boston Logan Intl AP, 2 miles away')).toBeTruthy();
  });

  it('drops the result if something was typed while it was running', async () => {
    let answer: Position = () => {};
    getCurrentPosition.mockImplementation((ok) => {
      answer = ok;
    });
    const { user } = setup();
    await user.click(useLocation());
    await user.selectOptions(field('Last frost month'), '05');
    await act(async () => answer(NEAR_BOSTON));
    expect(onChange).not.toHaveBeenCalled();
    expect(field('Last frost month').value).toBe('05');
    expect((useLocation() as HTMLButtonElement).disabled).toBe(false);
  });

  it('wins over a zone picked while it was running', async () => {
    let answer: Position = () => {};
    getCurrentPosition.mockImplementation((ok) => {
      answer = ok;
    });
    const { user } = setup();
    await user.click(useLocation());
    await user.selectOptions(zoneSelect(), '7');
    await act(async () => {});
    expect(last()).toMatchObject({ source: 'zone', lastFrost: '04-16' });
    await act(async () => answer(NEAR_BOSTON));
    expect(last()).toEqual({ ...BOSTON, zone: '7' });
    expect(screen.getByText('Boston Logan Intl AP, 2 miles away')).toBeTruthy();
  });

  it.each<[string, (user: ReturnType<typeof userEvent.setup>) => Promise<void>, object]>([
    ['leaving the US', async (user) => user.click(usBox()), { usChecked: false }],
    [
      'a hemisphere picked',
      async (user) => {
        await user.click(usBox());
        await user.selectOptions(screen.getByLabelText('Hemisphere'), 'south');
      },
      { usChecked: false, hemisphere: 'south' },
    ],
  ])('gives way to %s while it was running', async (_, choose, expected) => {
    let answer: Position = () => {};
    getCurrentPosition.mockImplementation((ok) => {
      answer = ok;
    });
    const { user } = setup();
    await user.click(useLocation());
    await choose(user);
    onChange.mockReset();
    await act(async () => answer(NEAR_BOSTON));
    expect(onChange).not.toHaveBeenCalled();
    const hemisphere = screen.getByLabelText<HTMLSelectElement>('Hemisphere').value;
    expect({ hemisphere: 'north', ...expected }).toEqual({
      usChecked: (usBox() as HTMLInputElement).checked,
      hemisphere,
    });
  });

  it.each([
    ['a month alone', '05', ''],
    ['an impossible date', '02', '30'],
  ])('clears %s when the station has no frost dates', async (_, month, day) => {
    getCurrentPosition.mockImplementation((ok) =>
      ok({ coords: { latitude: 25.79, longitude: -80.3 } }),
    );
    const { user } = setup();
    await user.selectOptions(field('Last frost month'), month);
    if (day) await user.type(field('Last frost day'), day);
    await user.click(useLocation());
    await screen.findByText("It rarely freezes here, so set each crop's date yourself.");
    expect(field('Last frost month').value).toBe('');
    expect(field('Last frost day').value).toBe('');
    // Nothing is left over to keep a zone's estimate out either.
    expect(last()).toMatchObject({ frostPattern: 'frost-free', lastFrost: null });
  });

  it('gives up on a browser that never answers, and ignores a late answer', async () => {
    vi.useFakeTimers();
    let answer: Position = () => {};
    getCurrentPosition.mockImplementation((ok) => {
      answer = ok;
    });
    setup();
    const button = useLocation() as HTMLButtonElement;
    fireEvent.click(button);
    await act(() => vi.advanceTimersByTimeAsync(59_000));
    expect(button.disabled).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(button.disabled).toBe(false);
    const gaveUp =
      "Your browser didn't share your location in time. Try again, or type your frost dates.";
    expect(screen.getByText(gaveUp)).toBeTruthy();
    await act(async () => answer(NEAR_BOSTON));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports nothing after the form unmounts', async () => {
    let answer: Position = () => {};
    getCurrentPosition.mockImplementation((ok) => {
      answer = ok;
    });
    const { user, unmount } = setup();
    await user.click(useLocation());
    unmount();
    await act(async () => answer(NEAR_BOSTON));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('typed frost dates', () => {
  it('turns a looked-up climate into a typed one', async () => {
    const { user } = setup(BOSTON);
    await user.selectOptions(field('Last frost month'), '05');
    expect(last()).toEqual({
      source: 'typed',
      hemisphere: 'north',
      zone: null,
      lastFrost: '05-04',
      firstFrost: '11-09',
      frostPattern: 'seasonal',
    });
    expect(last()).not.toHaveProperty('placeLabel');
    expect(screen.queryByText(/Boston/)).toBeNull();
  });

  it('reports nothing for a half-typed date', async () => {
    const { user } = setup();
    await user.selectOptions(field('Last frost month'), '05');
    await user.selectOptions(field('Last frost month'), '');
    await user.type(field('First frost day'), '12');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('never reports an impossible date', async () => {
    const { user } = setup();
    await user.selectOptions(field('Last frost month'), '02');
    await user.type(field('Last frost day'), '30');
    expect(last()?.lastFrost).toBeNull();
    expect(onChange.mock.calls.map(([c]) => c.lastFrost)).not.toContain('02-30');
    expect(screen.getByText('Feb has no day 30.')).toBeTruthy();
    expect(field('Last frost day').value).toBe('30');
  });

  it('allows Feb 29, and gives null for a cleared date', async () => {
    const { user } = setup();
    await user.selectOptions(field('Last frost month'), '02');
    await user.type(field('Last frost day'), '29');
    expect(last()?.lastFrost).toBe('02-29');
    await user.clear(field('Last frost day'));
    expect(last()?.lastFrost).toBeNull();
    expect(field('Last frost month').value).toBe('02');
  });

  it.each([
    ['frost-free', "It rarely freezes here, so set each crop's date yourself."],
    ['any-month', "It can freeze in any month here, so set each crop's date yourself."],
  ] as const)('switches %s back to seasonal', async (frostPattern, note) => {
    const { user } = setup({ frostPattern });
    expect(screen.getByText(note)).toBeTruthy();
    await user.selectOptions(field('Last frost month'), '03');
    await user.type(field('Last frost day'), '8');
    expect(last()).toMatchObject({ lastFrost: '03-08', frostPattern: 'seasonal' });
    expect(screen.queryByText(note)).toBeNull();
  });
});

describe('an old lookup error', () => {
  const FAILED = "Couldn't load the weather station list. Type your frost dates instead.";
  const REFUSED = "Couldn't get your location. Type your frost dates instead.";

  it('goes once a date is typed after a failed location', async () => {
    getCurrentPosition.mockImplementation((_, fail) => fail({ code: 1, PERMISSION_DENIED: 1 }));
    const { user } = setup();
    await user.click(useLocation());
    expect(await screen.findByText(REFUSED)).toBeTruthy();
    await user.selectOptions(field('Last frost month'), '05');
    expect(screen.queryByText(REFUSED)).toBeNull();
  });

  it('goes once a date is typed after a failed zone estimate', async () => {
    fetchStations.mockRejectedValueOnce(new Error('offline'));
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    expect(await screen.findByText(FAILED)).toBeTruthy();
    await user.type(field('First frost day'), '1');
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});

describe('zone', () => {
  const ESTIMATE =
    'Estimate for zone 7: last frost is usually between Apr 2 and Apr 29, ' +
    'and first frost between Oct 25 and Oct 25.';

  it('fills an estimate for a US garden with no dates', async () => {
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    expect(await screen.findByText(ESTIMATE)).toBeTruthy();
    expect(last()).toMatchObject({
      source: 'zone',
      zone: '7',
      lastFrost: '04-16',
      firstFrost: '10-25',
      frostPattern: 'seasonal',
    });
  });

  it('shows the range again for a saved estimate', async () => {
    setup({ source: 'zone', zone: '7', lastFrost: '04-16', firstFrost: '10-25' });
    expect(await screen.findByText(ESTIMATE)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ['typed', { lastFrost: '05-01' }],
    ['looked-up', BOSTON],
    ['frost-free location', { source: 'location', frostPattern: 'frost-free' }],
  ] as const)('leaves %s dates alone', async (_, initial) => {
    const { user } = setup(initial);
    await user.selectOptions(zoneSelect(), '7');
    await act(async () => {});
    expect(onChange.mock.calls).toEqual([[{ ...EMPTY_CLIMATE, ...initial, zone: '7' }]]);
  });

  it("says when a zone's dates vary too much, and drops the last zone's estimate", async () => {
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    await screen.findByText(ESTIMATE);
    await user.selectOptions(zoneSelect(), '9');
    expect(
      await screen.findByText('Frost dates vary too much in zone 9 to estimate. Type yours.'),
    ).toBeTruthy();
    expect(last()).toMatchObject({ zone: '9', lastFrost: null, firstFrost: null, source: 'typed' });
  });

  it.each([
    [
      '2a',
      'There are too few weather stations with frost dates in zone 2a to estimate them. Type yours.',
    ],
    [
      '12',
      'Too many weather stations in zone 12 rarely freeze, or can freeze in any month, to estimate frost dates. Type yours.',
    ],
  ])('says why zone %s has no estimate', async (zone, why) => {
    const { user } = setup();
    await user.selectOptions(zoneSelect(), zone);
    expect(await screen.findByText(why)).toBeTruthy();
    expect(last()).toMatchObject({ zone, lastFrost: null, firstFrost: null });
  });

  it('keeps the zone when the station list fails to load', async () => {
    fetchStations.mockRejectedValueOnce(new Error('offline'));
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    expect(
      await screen.findByText(
        "Couldn't load the weather station list. Type your frost dates instead.",
      ),
    ).toBeTruthy();
    expect(last()).toMatchObject({ zone: '7', lastFrost: null });
  });

  it('never fills dates outside the US, and asks for the hemisphere', async () => {
    const { user } = setup();
    expect(screen.queryByRole('combobox', { name: 'Hemisphere' })).toBeNull();
    await user.click(usBox());
    await user.selectOptions(screen.getByRole('combobox', { name: 'Hemisphere' }), 'south');
    await user.selectOptions(zoneSelect(), '7');
    await act(async () => {});
    expect(last()).toEqual({ ...EMPTY_CLIMATE, hemisphere: 'south', zone: '7' });
    await user.click(usBox());
    expect(last()?.hemisphere).toBe('north');
  });

  it('starts outside the US in the south', () => {
    setup({ hemisphere: 'south' });
    expect((usBox() as HTMLInputElement).checked).toBe(false);
  });

  it('clears an estimate, but not typed dates, when the garden leaves the US', async () => {
    const { user } = setup({ source: 'zone', zone: '7', lastFrost: '04-16', firstFrost: '10-25' });
    await user.click(usBox());
    expect(last()).toMatchObject({ source: 'typed', lastFrost: null, firstFrost: null });
    expect(field('Last frost month').value).toBe('');
    await user.selectOptions(field('Last frost month'), '05');
    await user.type(field('Last frost day'), '1');
    await user.click(usBox());
    await user.click(usBox());
    expect(last()?.lastFrost).toBe('05-01');
  });

  it('gives way to a location asked for while the estimate was loading', async () => {
    const release = holdStations();
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    await user.click(useLocation());
    await release();
    expect(last()).toEqual({ ...BOSTON, zone: '7' });
    expect(screen.getByText('Boston Logan Intl AP, 2 miles away')).toBeTruthy();
  });

  const partlyEntered = [
    ['only a month', '05', ''],
    ['an impossible date', '02', '30'],
  ] as const;

  async function enterLastFrost(user: ReturnType<typeof userEvent.setup>, m: string, d: string) {
    await user.selectOptions(field('Last frost month'), m);
    if (d) await user.type(field('Last frost day'), d);
  }

  it.each(partlyEntered)('leaves %s entered before the zone', async (_, month, day) => {
    const { user } = setup();
    await enterLastFrost(user, month, day);
    await user.selectOptions(zoneSelect(), '7');
    await act(async () => {});
    expect(last()).toEqual({ ...EMPTY_CLIMATE, zone: '7' });
    expect(field('Last frost month').value).toBe(month);
    expect(field('Last frost day').value).toBe(day);
  });

  it.each(partlyEntered)('leaves %s entered while loading', async (_, month, day) => {
    const release = holdStations();
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '7');
    await enterLastFrost(user, month, day);
    await release();
    expect(last()).toEqual({ ...EMPTY_CLIMATE, zone: '7' });
    expect(field('Last frost month').value).toBe(month);
    expect(field('Last frost day').value).toBe(day);
  });

  it('fills again once a partly entered date is emptied', async () => {
    const { user } = setup();
    await user.selectOptions(field('Last frost month'), '05');
    await user.selectOptions(field('Last frost month'), '');
    await user.selectOptions(zoneSelect(), '7');
    expect(await screen.findByText(ESTIMATE)).toBeTruthy();
  });

  it('drops "vary too much" for a station with no frost dates', async () => {
    const tooVaried = 'Frost dates vary too much in zone 9 to estimate. Type yours.';
    getCurrentPosition.mockImplementation((ok) =>
      ok({ coords: { latitude: 25.79, longitude: -80.3 } }),
    );
    const { user } = setup();
    await user.selectOptions(zoneSelect(), '9');
    expect(await screen.findByText(tooVaried)).toBeTruthy();
    await user.click(useLocation());
    expect(
      await screen.findByText("It rarely freezes here, so set each crop's date yourself."),
    ).toBeTruthy();
    expect(last()).toMatchObject({ source: 'location', frostPattern: 'frost-free', zone: '9' });
    expect(screen.queryByText(tooVaried)).toBeNull();
  });
});
