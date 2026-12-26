import { CROP_TIMING, type CropTiming } from '@eric/planner';
import { afterEach, beforeEach } from 'vitest';

const days = (ideal: number) => ({ min: ideal, ideal, max: ideal });

/**
 * Gives some crops endings of the tests' own, so that better sources for the real ones change no
 * test: peas are done 77 days after sowing, frost kills tomatoes and basil, and kale stays.
 */
export function withKnownEndings(): void {
  const real: Record<string, CropTiming> = {};
  const give = (id: string, ending: Partial<CropTiming>) => {
    real[id] = CROP_TIMING[id];
    CROP_TIMING[id] = { ...real[id], ...ending };
  };
  beforeEach(() => {
    const { direct } = CROP_TIMING.peas.methods;
    if (!direct) throw new Error('Peas are sown outdoors.');
    give('peas', {
      ends: 'picked',
      methods: { direct: { ...direct, picking: { first: days(63), lasts: days(14) } } },
    });
    give('tomato', { ends: 'frost' });
    give('basil', { ends: 'frost' });
    give('kale', { ends: 'stays' });
  });
  afterEach(() => {
    Object.assign(CROP_TIMING, real);
  });
}
