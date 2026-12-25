import { createPlan, PlanFormatError, serializePlan } from '@eric/planner';
import { downloadBlob, pickFile } from '@weasel-js/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadPlan, openPlanFile } from './planFile';

vi.mock('@weasel-js/storage', () => ({ downloadBlob: vi.fn(), pickFile: vi.fn() }));

const plan = createPlan({ id: 'a', name: '2027 plan', year: 2027 });
const picks = (text: string) => vi.mocked(pickFile).mockResolvedValue(new File([text], 'x.plan'));

beforeEach(() => {
  vi.resetAllMocks();
});

describe('downloadPlan', () => {
  it('saves the plan under its name, as a file that opens to the same plan', async () => {
    downloadPlan(plan);
    const [blob, filename] = vi.mocked(downloadBlob).mock.calls[0];
    expect(filename).toBe('2027 plan.plan');
    picks(await blob.text());
    expect(await openPlanFile()).toEqual(plan);
  });

  it('gives a plan with a blank name a file name', () => {
    downloadPlan({ ...plan, name: ' ' });
    expect(vi.mocked(downloadBlob).mock.calls[0][1]).toBe('plan.plan');
  });
});

describe('openPlanFile', () => {
  it('offers .plan and .json files', async () => {
    picks(serializePlan(plan));
    await openPlanFile();
    expect(pickFile).toHaveBeenCalledWith('.plan,.json');
  });

  it('gives null when canceled', async () => {
    vi.mocked(pickFile).mockResolvedValue(null);
    expect(await openPlanFile()).toBeNull();
  });

  it.each(['not json', '{"version":2}'])('rejects %s', async (text) => {
    picks(text);
    await expect(openPlanFile()).rejects.toThrow(PlanFormatError);
  });
});
