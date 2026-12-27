import type { Plan, ResolvedAction, Schedule } from '@eric/planner';
import { findCultivar } from '../../model/collection';
import type { CultivarCategory } from '../../model/cultivars';
import { type DueJob, firstJob, groupPlants } from '../../model/dueJobs';
import { placeLabels } from '../../model/placeLabels';
import { plantingStage, plantRefs, type Stage } from '../../model/planLinks';
import type { Garden } from '../../model/types';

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
  /** Whether it is a seedling that has begun hardening off. */
  hardening: boolean;
  spacingFt: number | undefined;
  heightFt: number | undefined;
  footprintFt: number | undefined;
  climber: boolean;
  iconImage: string | null;
  x: number | null;
  y: number | null;
  /** The one job to show for this plant. */
  nextAction: DueJob | null;
  allActions: ResolvedAction[];
}

function actionsByPlant({ actions }: Pick<Schedule, 'actions'>): Map<string, ResolvedAction[]> {
  const byPlant = new Map<string, ResolvedAction[]>();
  for (const action of actions) {
    const own = byPlant.get(action.plantId);
    if (own) own.push(action);
    else byPlant.set(action.plantId, [action]);
  }
  return byPlant;
}

/** Each plant's next job by plant id, worked out once for plants that are alike. */
function nextActions(garden: Garden, plan: Plan, today: string): Map<string, DueJob | null> {
  const all = plantRefs(garden, today);
  const groups = groupPlants(all, plan);
  const alike = new Map<string, DueJob | null>();
  return new Map(
    all.map((plant) => {
      const { cultivarId, stage, planEntryId, hardeningSince } = plant;
      const kind = JSON.stringify([cultivarId, stage, planEntryId, !!hardeningSince]);
      let job = alike.get(kind);
      if (job === undefined) {
        job = firstJob([plant], groups, plan, today, garden.collection) ?? null;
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
  const labels = placeLabels(garden);
  const actions = actionsByPlant(schedule);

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
      location: labels.get(p.parentId) ?? '—',
      stage: plantingStage(p, today),
      hardening: false,
      spacingFt: cv?.spacingFt,
      heightFt: cv?.heightFt,
      footprintFt: cv?.footprintFt,
      climber: cv?.climber ?? false,
      iconImage: cv?.iconImage ?? null,
      x: p.x,
      y: p.y,
      nextAction: next.get(p.id) ?? null,
      allActions: actions.get(p.id) ?? [],
    });
  }

  for (const s of garden.nursery.seedlings) {
    const cv = findCultivar(garden.collection, s.cultivarId);
    rows.push({
      id: s.id,
      kind: 'seedling',
      cultivarId: s.cultivarId,
      speciesId: cv?.speciesId ?? '',
      parentId: s.trayId,
      name: cv?.name ?? s.cultivarId,
      variety: cv?.variety ?? null,
      category: cv?.category ?? null,
      location: labels.get(s.trayId ?? '') ?? 'Not in a tray',
      stage: 'seedling',
      hardening: s.hardeningSince !== undefined,
      spacingFt: cv?.spacingFt,
      heightFt: cv?.heightFt,
      footprintFt: cv?.footprintFt,
      climber: cv?.climber ?? false,
      iconImage: cv?.iconImage ?? null,
      x: null,
      y: null,
      nextAction: next.get(s.id) ?? null,
      allActions: actions.get(s.id) ?? [],
    });
  }

  return rows;
}
