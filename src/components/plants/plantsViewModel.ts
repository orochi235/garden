import type { ResolvedAction, Schedule } from '@eric/planner';
import { findCultivar } from '../../model/collection';
import type { CultivarCategory } from '../../model/cultivars';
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
  stage: 'planted' | 'seedling';
  spacingFt: number | undefined;
  heightFt: number | undefined;
  footprintFt: number | undefined;
  climber: boolean;
  iconImage: string | null;
  x: number | null;
  y: number | null;
  nextAction: { name: string; date: string } | null;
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

function nextActionFor(
  actions: ResolvedAction[],
  today: string,
): { name: string; date: string } | null {
  // schedule.actions is pre-sorted by date; the first not yet past is the next.
  const a = actions.find((action) => action.date >= today);
  return a ? { name: a.label, date: a.date } : null;
}

export function buildPlantRows(
  garden: Garden,
  schedule: Pick<Schedule, 'actions'>,
  today: string,
): PlantRow[] {
  const rows: PlantRow[] = [];

  for (const p of garden.plantings) {
    const cv = findCultivar(garden.collection, p.cultivarId);
    const actions = actionsForPlant(schedule, p.id);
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
      stage: 'planted',
      spacingFt: cv?.spacingFt,
      heightFt: cv?.heightFt,
      footprintFt: cv?.footprintFt,
      climber: cv?.climber ?? false,
      iconImage: cv?.iconImage ?? null,
      x: p.x,
      y: p.y,
      nextAction: nextActionFor(actions, today),
      allActions: actions,
    });
  }

  for (const s of garden.nursery.seedlings) {
    const cv = findCultivar(garden.collection, s.cultivarId);
    const actions = actionsForPlant(schedule, s.id);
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
      nextAction: nextActionFor(actions, today),
      allActions: actions,
    });
  }

  return rows;
}
