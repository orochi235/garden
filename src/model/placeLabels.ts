import { type Garden, parentLabel } from './types';

type Named = [id: string, name: string];

/**
 * Adds a number to each name that several have, past any that would give it another's name: "Pot 2", or
 * "Bed 2 (2)" where the name ends in one.
 */
function numbered(places: Named[]): Named[] {
  const taken = new Set<string>();
  const shared = new Set<string>();
  for (const [, name] of places) (taken.has(name) ? shared : taken).add(name);
  return places.map(([id, name]) => {
    if (!shared.has(name)) return [id, name];
    const label = (n: number) => `${name} ${/\d$/.test(name) ? `(${n})` : n}`;
    let n = 1;
    while (taken.has(label(n))) n++;
    taken.add(label(n));
    return [id, label(n)];
  });
}

/**
 * What a view calls each bed, zone, and tray, by id. Beds and zones that share a name are numbered in
 * the order the garden holds them, and so are trays: "Small Pot 1" and "Small Pot 2".
 */
export function placeLabels({ structures, zones, nursery }: Garden): Map<string, string> {
  const beds = [...structures, ...zones].map((p): Named => [p.id, parentLabel(p)]);
  const trays = nursery.trays.map((t): Named => [t.id, t.label]);
  return new Map([...numbered(beds), ...numbered(trays)]);
}
