import { createPlan } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const PREFIX = 'garden-planner-plans/';
const CURRENT = 'garden-planner-current-plan';
const NEWER = '{"version":2,"id":"future","beds":["kept as written"]}';

let mod: typeof import('./planStore');
let status: typeof import('./saveStatusStore').useSaveStatusStore;
let PlanFormatError: typeof import('@eric/planner').PlanFormatError;

/** Imports the store afresh, as a reloaded page would. */
async function load() {
  vi.resetModules();
  mod = await import('./planStore');
  status = (await import('./saveStatusStore')).useSaveStatusStore;
  // The reset reloads the package too, so its error class is a new one.
  ({ PlanFormatError } = await import('@eric/planner'));
}

const state = () => mod.usePlanStore.getState();
const names = () => state().plans.map((p) => p.name);
const stored = (id: string) => localStorage.getItem(PREFIX + id);
const plan = (id: string, name = id) => createPlan({ id, name, year: 2027 });
const seed = (id: string, raw = JSON.stringify(plan(id))) => localStorage.setItem(PREFIX + id, raw);
const planKeys = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));

/** What another tab does: writes storage, then this tab hears of it. */
function otherTab(id: string, value: string | null) {
  const key = PREFIX + id;
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(
    new StorageEvent('storage', { key, newValue: value, storageArea: localStorage }),
  );
}

beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 15));
  await load();
});

afterEach(async () => {
  await mod.flushPlans();
  vi.useRealTimers();
});

describe('creating and choosing plans', () => {
  it('names a new plan for the year being planned and makes it current', () => {
    const made = state().createPlan();
    expect(made).toMatchObject({ name: '2027 plan', year: 2027, entries: [] });
    expect(state().currentPlanId).toBe(made.id);
  });

  it('plans next year from July on', () => {
    vi.setSystemTime(new Date(2027, 6, 1));
    expect(state().createPlan().year).toBe(2028);
  });

  it('keeps plans and the current choice across a reload', async () => {
    const first = state().createPlan();
    const second = state().createPlan();
    state().selectPlan(first.id);
    expect(await mod.flushPlans()).toBe(true);
    await load();
    expect(
      state()
        .plans.map((p) => p.id)
        .sort(),
    ).toEqual([first.id, second.id].sort());
    expect(state().currentPlanId).toBe(first.id);
  });

  it('ignores selecting a plan that is not there', () => {
    const made = state().createPlan();
    state().selectPlan('nothing');
    expect(state().currentPlanId).toBe(made.id);
  });
});

describe('adding and copying', () => {
  it('adds an opened plan and makes it current', () => {
    state().createPlan();
    state().addPlan(plan('opened'));
    expect(state().currentPlanId).toBe('opened');
    expect(state().plans).toHaveLength(2);
  });

  it('gives a clashing plan a new id', () => {
    state().addPlan(plan('a', 'mine'));
    state().addPlan(plan('a', 'from file'));
    expect(names()).toEqual(['mine', 'from file']);
    expect(state().plans[1].id).not.toBe('a');
    expect(state().currentPlanId).toBe(state().plans[1].id);
  });

  it('copies a plan to another year and makes the copy current', () => {
    state().addPlan(plan('a', '2027 plan'));
    const copy = state().copyToYear('a', 2028);
    expect(copy).toMatchObject({ name: '2028 plan', year: 2028 });
    expect(copy.id).not.toBe('a');
    expect(state().currentPlanId).toBe(copy.id);
    expect(state().plans).toHaveLength(2);
  });
});

describe('editing', () => {
  const tomato = { cultivarId: 'tomato.roma', cropId: 'tomato' };
  const current = () => state().plans[0];

  beforeEach(() => {
    state().addPlan(plan('a'));
  });

  it('adds the same cultivar twice as two entries, and removes one', () => {
    state().addEntries('a', [tomato, tomato]);
    const [first, second] = current().entries;
    expect(first.id).not.toBe(second.id);
    state().removeEntry('a', first.id);
    expect(current().entries).toEqual([second]);
  });

  it('removes a key that is patched to undefined', () => {
    state().addEntries('a', [tomato]);
    const entryId = current().entries[0].id;
    state().updateEntry('a', entryId, { method: 'direct', outdoorDate: '2027-05-01' });
    expect(current().entries[0]).toMatchObject({ method: 'direct', outdoorDate: '2027-05-01' });
    state().updateEntry('a', entryId, { method: undefined, outdoorDate: undefined });
    expect(Object.keys(current().entries[0]).sort()).toEqual(['cropId', 'cultivarId', 'id']);
  });

  it('keeps the day an order was placed over a reload', async () => {
    state().addEntries('a', [tomato]);
    state().updateEntry('a', current().entries[0].id, { orderedOn: '2027-02-03' });
    await mod.flushPlans();
    await load();
    expect(current().entries[0].orderedOn).toBe('2027-02-03');
  });

  it('refuses a change that could not be loaded again', async () => {
    state().addEntries('a', [tomato]);
    const before = current();
    const entryId = before.entries[0].id;
    expect(() => state().updatePlan('a', { orderLeadWeeks: 27 })).toThrow(PlanFormatError);
    expect(() => state().updateEntry('a', entryId, { outdoorDate: '2027-02-30' })).toThrow(
      PlanFormatError,
    );
    expect(() => state().addEntries('a', [{ cultivarId: '', cropId: 'x' }])).toThrow(
      PlanFormatError,
    );
    expect(current()).toBe(before);
    await mod.flushPlans();
    expect(JSON.parse(stored('a') as string)).toEqual(before);
  });

  it.each([1000, 9999, 2027.5, Number.NaN])('refuses the year %s', (year) => {
    const before = current();
    expect(() => state().setYear('a', year)).toThrow();
    expect(() => state().copyToYear('a', year)).toThrow();
    expect(state().plans).toEqual([before]);
  });

  it('moves a plan to another year, date overrides and all', () => {
    state().addEntries('a', [tomato]);
    state().updateEntry('a', current().entries[0].id, { outdoorDate: '2027-05-01' });
    state().setYear('a', 2029);
    expect(current().year).toBe(2029);
    expect(current().entries[0].outdoorDate).toBe('2029-05-01');
  });
});

describe('deleting', () => {
  it('selects another plan, then none, and removes the records', async () => {
    state().addPlan(plan('a'));
    state().addPlan(plan('b'));
    state().deletePlan('b');
    expect(state().currentPlanId).toBe('a');
    state().deletePlan('a');
    expect(state().currentPlanId).toBeNull();
    await mod.flushPlans();
    expect(planKeys()).toEqual([]);
    await load();
    expect(state().plans).toEqual([]);
    expect(state().currentPlanId).toBeNull();
  });
});

describe('records that cannot be loaded', () => {
  it.each([
    ['from a newer version', NEWER],
    ['that is not JSON', 'half a pl{'],
    ['filed under another id', JSON.stringify(plan('elsewhere'))],
  ])('leaves a record %s as it is', async (_, raw) => {
    seed('future', raw);
    seed('good');
    await load();
    expect(names()).toEqual(['good']);
    state().updatePlan('good', { name: 'edited' });
    state().deletePlan('future');
    expect(await mod.flushPlans()).toBe(true);
    expect(stored('future')).toBe(raw);
    expect(JSON.parse(stored('good') as string).name).toBe('edited');
  });

  it('does not reuse the id of one for an opened plan', async () => {
    seed('future', NEWER);
    await load();
    state().addPlan(plan('future'));
    await mod.flushPlans();
    expect(state().plans[0].id).not.toBe('future');
    expect(stored('future')).toBe(NEWER);
  });

  it('does not reuse an id another tab has taken but not yet announced', async () => {
    seed('future', NEWER);
    state().addPlan(plan('future'));
    await mod.flushPlans();
    expect(state().plans[0].id).not.toBe('future');
    expect(stored('future')).toBe(NEWER);
  });

  it('does not reuse the id of one for a new plan or a copy', async () => {
    seed('taken', NEWER);
    await load();
    state().addPlan(plan('a'));
    const taken = 'taken' as ReturnType<Crypto['randomUUID']>;
    const uuid = vi.spyOn(crypto, 'randomUUID');
    uuid.mockReturnValueOnce(taken);
    const made = state().createPlan();
    uuid.mockReturnValueOnce(taken);
    const copy = state().copyToYear('a', 2028);
    uuid.mockRestore();
    await mod.flushPlans();
    expect([made.id, copy.id]).not.toContain('taken');
    expect(stored('taken')).toBe(NEWER);
  });
});

describe('plans saved before there were rules against them', () => {
  it('still loads one with repeated entry ids, or a frost-free climate with a frost date', async () => {
    const tomato = { id: 'e', cultivarId: 'tomato.roma', cropId: 'tomato' };
    const old = plan('old');
    const climate = { ...old.climate, frostPattern: 'frost-free', lastFrost: '04-20' };
    seed('old', JSON.stringify({ ...old, climate, entries: [tomato, tomato] }));
    await load();
    expect(state().plans[0].entries.map((e) => e.id)).toEqual(['e', 'e-2']);
    expect(state().plans[0].climate).toMatchObject({
      frostPattern: 'seasonal',
      lastFrost: '04-20',
    });
    expect(status.getState().unreadable).toEqual([]);
  });
});

describe('what the gardener is told about saving', () => {
  const unsaved = () => status.getState().unsaved;
  const unreadable = () => status.getState().unreadable.flatMap((u) => [u.key, u.state]);

  /** Refuses writes of these plans, as a full store does. */
  function refuse(...ids: string[]) {
    const setItem = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (ids.some((id) => key === PREFIX + id)) throw new DOMException('', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
  }

  beforeEach(() => {
    // The records cache says once on the console that a write failed.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('reports a plan the browser refuses until every plan is saved', async () => {
    const full = refuse('a', 'b');
    state().addPlan(plan('a'));
    state().addPlan(plan('b'));
    state().addPlan(plan('c'));
    expect(await mod.flushPlans()).toBe(false);
    expect(unsaved()).toEqual({ plan: { why: 'refused', dismissed: false } });
    full.mockRestore();
    const one = refuse('b');
    await mod.flushPlans();
    expect(stored('a')).not.toBeNull();
    expect(unsaved()).toEqual({ plan: { why: 'refused', dismissed: false } });
    one.mockRestore();
    expect(await mod.flushPlans()).toBe(true);
    expect(unsaved()).toEqual({});
  });

  it('says which plans, and speaks up again when there is one more', async () => {
    refuse('a', 'b');
    state().addPlan(plan('a'));
    await mod.flushPlans();
    status.getState().dismissUnsaved('refused');
    await mod.flushPlans();
    expect(status.getState().unsavedPlans).toEqual(['a']);
    expect(unsaved().plan?.dismissed).toBe(true);
    state().addPlan(plan('b'));
    await mod.flushPlans();
    expect(status.getState().unsavedPlans).toEqual(['a', 'b']);
    expect(unsaved().plan?.dismissed).toBe(false);
  });

  it('stops reporting a plan that is deleted', async () => {
    refuse('a');
    state().addPlan(plan('a'));
    await mod.flushPlans();
    state().deletePlan('a');
    await mod.flushPlans();
    expect(unsaved()).toEqual({});
  });

  it('reports a plan made where the browser allows no storage at all', async () => {
    const blocked = () => {
      throw new DOMException('', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'key').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'length', 'get').mockImplementation(blocked);
    await load();
    state().createPlan();
    expect(unsaved()).toEqual({ plan: { why: 'refused', dismissed: false } });
  });

  it('reports a stored plan that cannot be read, on loading and from another tab', async () => {
    seed('future', NEWER);
    await load();
    expect(unreadable()).toEqual([`${PREFIX}future`, 'newer']);
    localStorage.clear();
    await load();
    expect(status.getState().unreadable).toEqual([]);
    otherTab('future', NEWER);
    expect(unreadable()).toEqual([`${PREFIX}future`, 'newer']);
    otherTab('future', JSON.stringify(plan('future')));
    expect(unreadable()).toEqual([]);
  });

  it('says nothing about a plan another tab deletes', () => {
    state().addPlan(plan('a'));
    otherTab('a', null);
    expect(status.getState().unreadable).toEqual([]);
  });

  it('reports a change refused because the record can no longer be read', async () => {
    state().addPlan(plan('future'));
    await mod.flushPlans();
    localStorage.setItem(`${PREFIX}future`, NEWER);
    state().updatePlan('future', { name: 'mine' });
    await mod.flushPlans();
    expect(unreadable()).toEqual([`${PREFIX}future`, 'newer']);
    expect(unsaved()).toEqual({});
  });
});

describe('another tab', () => {
  it('brings in the plans it adds, edits, and deletes', () => {
    otherTab('a', JSON.stringify(plan('a')));
    expect(names()).toEqual(['a']);
    expect(state().currentPlanId).toBe('a');
    otherTab('a', JSON.stringify(plan('a', 'renamed')));
    expect(names()).toEqual(['renamed']);
    otherTab('a', null);
    expect(state().plans).toEqual([]);
    expect(state().currentPlanId).toBeNull();
  });

  it('leaves this tab on its own plan when it adds another', () => {
    state().addPlan(plan('a'));
    otherTab('b', JSON.stringify(plan('b')));
    expect(state().currentPlanId).toBe('a');
    expect(localStorage.getItem(CURRENT)).toBe('"a"');
  });

  it('drops a plan it saves as a newer version, and never writes over it', async () => {
    state().addPlan(plan('b'));
    state().addPlan(plan('future'));
    await mod.flushPlans();
    otherTab('future', NEWER);
    // A record written moments ago is read back before the change is reported.
    await vi.waitFor(() => expect(names()).toEqual(['b']));
    expect(state().currentPlanId).toBe('b');
    state().updatePlan('future', { name: 'mine' });
    state().deletePlan('future');
    await mod.flushPlans();
    expect(stored('future')).toBe(NEWER);
  });

  it.each([
    ['an edit', () => state().updatePlan('future', { name: 'mine' })],
    ['a delete', () => state().deletePlan('future')],
  ])('keeps its newer record when %s here is still waiting to be written', async (_, act) => {
    state().addPlan(plan('future'));
    await mod.flushPlans();
    act();
    otherTab('future', NEWER);
    expect(await mod.flushPlans()).toBe(false);
    expect(stored('future')).toBe(NEWER);
    expect(state().plans).toEqual([]);
    expect(state().currentPlanId).toBeNull();
  });

  it('keeps its newer record when an edit comes before the news of it', async () => {
    state().addPlan(plan('future'));
    await mod.flushPlans();
    localStorage.setItem(`${PREFIX}future`, NEWER);
    state().updatePlan('future', { name: 'mine' });
    expect(await mod.flushPlans()).toBe(false);
    expect(stored('future')).toBe(NEWER);
    expect(state().plans).toEqual([]);
  });

  it('reports a write refused before the flush, once', async () => {
    state().addPlan(plan('future'));
    await mod.flushPlans();
    localStorage.setItem(`${PREFIX}future`, NEWER);
    state().updatePlan('future', { name: 'mine' });
    // The debounce writes on its own, and the refusal takes the plan away.
    await vi.waitFor(() => expect(state().plans).toEqual([]));
    expect(await mod.flushPlans()).toBe(false);
    expect(await mod.flushPlans()).toBe(true);
  });

  it('reports a refusal to every flush under way at the time', async () => {
    state().addPlan(plan('future'));
    await mod.flushPlans();
    localStorage.setItem(`${PREFIX}future`, NEWER);
    state().updatePlan('future', { name: 'mine' });
    expect(await Promise.all([mod.flushPlans(), mod.flushPlans()])).toEqual([false, false]);
    expect(await mod.flushPlans()).toBe(true);
  });

  it('shows a refused plan again once its record can be read, even as this tab had it', async () => {
    state().addPlan(plan('a'));
    await mod.flushPlans();
    localStorage.setItem(`${PREFIX}a`, NEWER);
    state().updatePlan('a', { name: 'mine' });
    const mine = JSON.stringify(state().plans[0]);
    expect(await mod.flushPlans()).toBe(false);
    expect(state().plans).toEqual([]);
    otherTab('a', mine);
    await vi.waitFor(() => expect(names()).toEqual(['mine']));
  });

  it('keeps a plan it deletes while an edit here is still waiting to be written', async () => {
    state().addPlan(plan('a'));
    await mod.flushPlans();
    state().updatePlan('a', { name: 'mine' });
    otherTab('a', null);
    expect(await mod.flushPlans()).toBe(true);
    expect(names()).toEqual(['mine']);
    expect(state().currentPlanId).toBe('a');
    expect(JSON.parse(stored('a') as string).name).toBe('mine');
  });
});

describe('the year and the generated name', () => {
  const current = () => state().plans[0];
  const hemisphere = (value: 'north' | 'south') =>
    state().updatePlan(current().id, { climate: { ...current().climate, hemisphere: value } });

  beforeEach(() => vi.setSystemTime(new Date(2026, 7, 1)));

  it('follows a change of hemisphere, and follows it back', () => {
    state().createPlan();
    hemisphere('south');
    expect(current()).toMatchObject({ year: 2026, name: '2026 plan' });
    hemisphere('north');
    expect(current()).toMatchObject({ year: 2027, name: '2027 plan' });
  });

  it('leaves a year the gardener typed, there and back', () => {
    const { id } = state().createPlan();
    state().setYear(id, 2026);
    hemisphere('south');
    expect(current()).toMatchObject({ year: 2026, yearChosen: true });
    hemisphere('north');
    expect(current()).toMatchObject({ year: 2026, name: '2026 plan' });
  });

  it('leaves the year of a plan saved before years were marked as chosen, there and back', async () => {
    seed('old', JSON.stringify({ ...plan('old', '2026 plan'), year: 2026 }));
    await load();
    expect(current()).not.toHaveProperty('yearChosen');
    hemisphere('south');
    expect(current().year).toBe(2026);
    hemisphere('north');
    expect(current()).toMatchObject({ year: 2026, name: '2026 plan', yearChosen: true });
  });

  it('leaves the year of a copy, even one copied to the default year', () => {
    state().addPlan({ ...plan('a', '2026 plan'), year: 2026 });
    state().copyToYear('a', 2027);
    const copy = state().plans[1];
    state().updatePlan(copy.id, { climate: { ...copy.climate, hemisphere: 'south' } });
    expect(state().plans[1]).toMatchObject({ year: 2027, name: '2027 plan' });
  });

  it('keeps the year and every date once a crop has one of its own', () => {
    const { id } = state().createPlan();
    state().addEntries(id, [{ cultivarId: 'carrot', cropId: 'carrot' }]);
    state().updateEntry(id, current().entries[0].id, { outdoorDate: '2027-04-01' });
    const entries = current().entries;
    hemisphere('south');
    expect(current()).toMatchObject({ year: 2027, name: '2027 plan' });
    expect(current().entries).toEqual(entries);
  });

  it('keeps a name the gardener wrote', () => {
    const { id } = state().createPlan();
    state().updatePlan(id, { name: '2027 plan, back yard' });
    hemisphere('south');
    expect(current()).toMatchObject({ year: 2026, name: '2027 plan, back yard' });
    state().setYear(id, 2030);
    expect(current()).toMatchObject({ year: 2030, name: '2027 plan, back yard' });
  });

  it('renames a generated name when the year is typed', () => {
    const { id } = state().createPlan();
    state().setYear(id, 2030);
    expect(current()).toMatchObject({ year: 2030, name: '2030 plan' });
  });
});
