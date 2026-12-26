import type { Plan, ResolvedAction, Schedule } from '@eric/planner';
import { findCultivar } from '../../model/collection';
import type { CultivarCategory } from '../../model/cultivars';
import { type DueJob, dueJobs } from '../../model/dueJobs';
import { plantingStage, plantRefs, type Stage } from '../../model/planLinks';
import { type Garden, structureTypeLabel } from '../../model/types';

export interface PlantRow {
  id: string;
  kind: 'planting' | 'seedling';
  cultivarId: string;
  speciesId: string;
  parentId: string | null;
  name: string;
  variety: string | null;
  category: CultivarCategory | null;
  location: string;
  stage: Stage;
  spacingFt: number | undefined;
  heightFt: number | undefined;
  footprintFt: number | undefined;
  climber: boolean;
  iconImage: string | null;
  x: number | null;
  y: number | null;
  /** The first job still due for this plant. */
  nextAction: DueJob | null;
  allActions: ResolvedAction[];
}

function parentLabel(garden: Garden, parentId: string | null): string {
  if (!parentId) return '—';
  const struct = garden.structures.find((s) => s.id === parentId);
  if (struct) return struct.label || structureTypeLabel(struct.type);
  const zone = garden.zones.find((z) => z.id === parentId);
  if (zone) return zone.label || 'Zone';
  return '—';
}

function actionsForPlant(schedule: Pick<Schedule, 'actions'>, plantId: string): ResolvedAction[] {
  return schedule.actions.filter((a) => a.plantId === plantId);
}

/** Each plant's next job by plant id, worked out once for plants that are alike. */
function nextActions(garden: Garden, plan: Plan, today: string): Map<string, DueJob | null> {
  const all = plantRefs(garden);
  const alike = new Map<string, DueJob | null>();
  return new Map(
    all.map((plant) => {
      const kind = JSON.stringify([plant.cultivarId, plant.stage, plant.planEntryId]);
      let job = alike.get(kind);
      if (job === undefined) {
        job = dueJobs([plant], all, plan, today, garden.collection).jobs[0] ?? null;
        alike.set(kind, job);
      }
      return [plant.id, job];
    }),
  );
}

export function buildPlantRows(
  garden: Garden,
  schedule: Pick<Schedule, 'actions'>,
  plan: Plan,
  today: string,
): PlantRow[] {
  const rows: PlantRow[] = [];
  const next = nextActions(garden, plan, today);

  for (const p of garden.plantings) {
    const cv = findCultivar(garden.collection, p.cultivarId);
    rows.push({
      id: p.id,
      kind: 'planting',
      cultivarId: p.cultivarId,
      speciesId: cv?.speciesId ?? '',
      parentId: p.parentId,
      name: cv?.name ?? p.cultivarId,
      variety: cv?.variety ?? null,
      category: cv?.category ?? null,
      location: parentLabel(garden, p.parentId),
      stage: plantingStage(p),
      spacingFt: cv?.spacingFt,
      heightFt: cv?.heightFt,
      footprintFt: cv?.footprintFt,
      climber: cv?.climber ?? false,
      iconImage: cv?.iconImage ?? null,
      x: p.x,
      y: p.y,
      nextAction: next.get(p.id) ?? null,
      allActions: actionsForPlant(schedule, p.id),
    });
  }

  for (const s of garden.nursery.seedlings) {
    const cv = findCultivar(garden.collection, s.cultivarId);
    const tray = s.trayId ? garden.nursery.trays.find((t) => t.id === s.trayId) : null;
    rows.push({
      id: s.id,
      kind: 'seedling',
      cultivarId: s.cultivarId,
      speciesId: cv?.speciesId ?? '',
      parentId: s.trayId,
      name: cv?.name ?? s.cultivarId,
      variety: cv?.variety ?? null,
      category: cv?.category ?? null,
      location: tray?.label ?? '—',
      stage: 'seedling',
      spacingFt: cv?.spacingFt,
      heightFt: cv?.heightFt,
      footprintFt: cv?.footprintFt,
      climber: cv?.climber ?? false,
      iconImage: cv?.iconImage ?? null,
      x: null,
      y: null,
      nextAction: next.get(s.id) ?? null,
      allActions: actionsForPlant(schedule, s.id),
    });
  }

  return rows;
}
