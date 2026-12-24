import type { Garden } from '../../model/types';

/** The garden without the given objects, or the plantings that stood in a removed container. */
export function withoutObjects(
  garden: Garden,
  ids: ReadonlySet<string>,
): Pick<Garden, 'structures' | 'zones' | 'plantings'> {
  const removedParents = new Set(
    [...garden.structures, ...garden.zones].filter((o) => ids.has(o.id)).map((o) => o.id),
  );
  return {
    structures: garden.structures.filter((s) => !ids.has(s.id)),
    zones: garden.zones.filter((z) => !ids.has(z.id)),
    plantings: garden.plantings.filter((p) => !ids.has(p.id) && !removedParents.has(p.parentId)),
  };
}
