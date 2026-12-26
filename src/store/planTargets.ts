import { soleEntry } from '../model/planLinks';
import { currentPlan } from './planStore';

/**
 * The plan entry to link a plant to as it is placed: the one given, or else the current plan's only
 * one for its cultivar. One given is never checked, as a link outlives its entry.
 */
export function linkFor(
  cultivarId: string,
  { inTray, planEntryId }: { inTray: boolean; planEntryId?: string },
): string | undefined {
  if (planEntryId !== undefined) return planEntryId;
  const plan = currentPlan();
  return plan ? soleEntry(cultivarId, inTray, plan)?.id : undefined;
}
