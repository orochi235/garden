import { EMPTY_CLIMATE, type Plan } from '@eric/planner';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPlanting, createStructure, type Planting } from '../model/types';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { usePlanStore } from '../store/planStore';
import { useUiStore } from '../store/uiStore';
import { withKnownEndings } from '../testing/knownEndings';
import { DateBar } from './DateBar';

/** Peas go in on Mar 23 and out on Jun 8, and tomatoes on May 4 and Oct 14. */
const PLAN: Plan = {
  id: 'p',
  version: 1,
  name: '2027 plan',
  year: 2027,
  orderLeadWeeks: 3,
  climate: {
    ...EMPTY_CLIMATE,
    source: 'typed',
    zone: '6b',
    lastFrost: '04-20',
    firstFrost: '10-14',
    frostPattern: 'seasonal',
  },
  entries: [
    { id: 'e-peas', cultivarId: 'peas', cropId: 'peas' },
    { id: 'e-tomato', cultivarId: 'tomato', cropId: 'tomato' },
  ],
};

const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
const plant = (cultivarId: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: bed.id, cultivarId, x: 2, y: 2 }),
  ...fields,
});

const date = () => useUiStore.getState().gardenDate;
const setDate = (day: string | null) => act(() => useUiStore.getState().setGardenDate(day));
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Day of the season' });
const field = () => screen.getByLabelText<HTMLInputElement>('Date shown');

function open(plantings: Planting[] = [plant('peas'), plant('tomato')], plan: Plan | null = PLAN) {
  useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], plantings });
  usePlanStore.setState({ plans: plan ? [plan] : [], currentPlanId: plan?.id ?? null });
  render(<DateBar />);
}

withKnownEndings();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 6, 10), toFake: ['Date'] });
  useUiStore.getState().reset();
});
afterEach(() => {
  vi.useRealTimers();
  useUiStore.getState().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
});

it('starts at the whole season, and goes to today and back', () => {
  open();
  expect(button('Whole season').getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('slider')).toBeNull();
  press('On a date');
  expect(date()).toBe('2027-07-10');
  expect(field().value).toBe('2027-07-10');
  setDate('2027-08-01');
  press('On a date');
  expect(date()).toBe('2027-08-01');
  press('Whole season');
  expect(date()).toBeNull();
});

it('starts at the first day something goes in when today is out of season', () => {
  vi.setSystemTime(new Date(2026, 10, 1));
  open([plant('tomato'), plant('peas'), plant('peas', { plantedOn: '2026-03-01' })]);
  press('On a date');
  expect(date()).toBe('2027-03-23');
});

it('starts at the first day of the season when nothing goes in', () => {
  vi.setSystemTime(new Date(2026, 10, 1));
  open([]);
  press('On a date');
  expect(date()).toBe('2027-01-01');
});

it('steps through the days that something goes in or comes out', () => {
  open();
  press('On a date');
  press('Previous change');
  expect(date()).toBe('2027-06-08');
  press('Previous change');
  expect(date()).toBe('2027-05-04');
  press('Previous change');
  expect(date()).toBe('2027-03-23');
  expect(button('Previous change').getAttribute('aria-disabled')).toBe('true');
  press('Previous change');
  expect(date()).toBe('2027-03-23');
  setDate('2027-09-01');
  press('Next change');
  expect(date()).toBe('2027-10-14');
  expect(button('Next change').getAttribute('aria-disabled')).toBe('true');
});

it('has a slider for the days of the season', () => {
  open();
  press('On a date');
  expect([slider().min, slider().max, slider().value]).toEqual(['0', '364', '190']);
  expect(slider().getAttribute('aria-valuetext')).toBe('Jul 10');
  fireEvent.change(slider(), { target: { value: '191' } });
  expect(date()).toBe('2027-07-11');
  fireEvent.change(slider(), { target: { value: '364' } });
  expect(date()).toBe('2027-12-31');
});

it('covers a southern season from July', () => {
  open([], { ...PLAN, climate: { ...PLAN.climate, hemisphere: 'south' } });
  press('On a date');
  expect(slider().value).toBe('9');
  expect(slider().max).toBe('365');
  expect(screen.getByTestId('months').textContent).toBe('JulSepNovJanMarMay');
});

it('goes to today, out of season too', () => {
  vi.setSystemTime(new Date(2026, 10, 1));
  open();
  press('On a date');
  press('Today');
  expect(date()).toBe('2026-11-01');
  expect(slider().getAttribute('aria-valuetext')).toBe('Nov 1, 2026');
});

it('takes a typed date once it is finished, and changes nothing for part of one', () => {
  open();
  press('On a date');
  const type = (value: string) => fireEvent.input(field(), { target: { value } });
  fireEvent.keyDown(field(), { key: '1' });
  type('2027-01-10');
  expect(date()).toBe('2027-07-10');
  type('2027-12-10');
  fireEvent.keyDown(field(), { key: 'Enter' });
  expect(date()).toBe('2027-12-10');

  type('0002-12-10');
  fireEvent.blur(field());
  expect(date()).toBe('2027-12-10');
  type('');
  fireEvent.blur(field());
  expect(date()).toBe('2027-12-10');
  expect(field().value).toBe('2027-12-10');
});

it('says what a plan is for when there is none, and still works', () => {
  open([plant('peas', { plantedOn: '2027-03-20', outOn: '2027-06-01' })], null);
  expect(screen.getByText('Plan a season to see when crops come and go.')).toBeTruthy();
  press('On a date');
  press('Previous change');
  expect(date()).toBe('2027-06-01');
});
