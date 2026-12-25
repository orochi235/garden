import { type Plan, parsePlan, serializePlan } from '@eric/planner';
import { downloadBlob, pickFile } from '@weasel-js/storage';

export function downloadPlan(plan: Plan): void {
  const blob = new Blob([serializePlan(plan)], { type: 'application/json' });
  downloadBlob(blob, `${plan.name.trim() || 'plan'}.plan`);
}

/** The plan in a file the user picks, or null if they cancel. Rejects with `PlanFormatError`. */
export async function openPlanFile(): Promise<Plan | null> {
  const file = await pickFile('.plan,.json');
  return file ? parsePlan(await file.text()) : null;
}
