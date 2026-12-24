import { describe, expect, it } from 'vitest';
import { addOffset } from './dates';

describe('addOffset', () => {
  it('adds positive days', () => {
    expect(addOffset('2026-03-01', { amount: 7, unit: 'days' })).toBe('2026-03-08');
  });

  it('subtracts negative days', () => {
    expect(addOffset('2026-03-08', { amount: -7, unit: 'days' })).toBe('2026-03-01');
  });

  it('adds weeks (= 7 days)', () => {
    expect(addOffset('2026-03-01', { amount: 2, unit: 'weeks' })).toBe('2026-03-15');
  });

  it('adds months by calendar (DST-safe)', () => {
    expect(addOffset('2026-01-15', { amount: 1, unit: 'months' })).toBe('2026-02-15');
    expect(addOffset('2026-03-31', { amount: 1, unit: 'months' })).toBe('2026-04-30'); // clamp
    expect(addOffset('2026-12-15', { amount: 1, unit: 'months' })).toBe('2027-01-15');
  });

  it('negative months subtract calendar months', () => {
    expect(addOffset('2026-03-15', { amount: -1, unit: 'months' })).toBe('2026-02-15');
    expect(addOffset('2026-03-31', { amount: -1, unit: 'months' })).toBe('2026-02-28'); // clamp
  });
});
