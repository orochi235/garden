import { pairsInOnePlace } from './bedSpace';
import { ALWAYS, type GroundTime, overlaps } from './groundTime';
import type { Planting } from './types';

/** How to draw plants that follow each other in one place where they are all shown: each over the last. */
export interface PlantStack {
  /** How many plants lie under this one, each having taken over from the one below. */
  depthOf(id: string): number;
  /** What to draw when it is this plant's turn. A later plant waits until those it lies on are drawn. */
  inTurnOf(plant: Planting): Planting[];
}

/** `plants` are in the order their turns come. */
export function stackPlants(plants: Planting[], times: Map<string, GroundTime>): PlantStack {
  const timeOf = (p: Planting) => times.get(p.id) ?? ALWAYS;
  const startOf = (p: Planting) => timeOf(p).from ?? '';
  const under = new Map<Planting, Planting[]>();
  for (const pair of pairsInOnePlace(plants)) {
    if (overlaps(timeOf(pair[0]), timeOf(pair[1]))) continue;
    const [first, later] = pair.sort((a, b) => (startOf(a) < startOf(b) ? -1 : 1));
    under.set(later, [...(under.get(later) ?? []), first]);
  }

  const turns = new Map(plants.map((p, i) => [p, i]));
  const depths = new Map<string, number>();
  const inTurn = plants.map((p) => [p]);
  for (const later of [...under.keys()].sort((a, b) => (startOf(a) < startOf(b) ? -1 : 1))) {
    const below = under.get(later) ?? [];
    depths.set(later.id, 1 + Math.max(...below.map((p) => depths.get(p.id) ?? 0)));
    const own = turns.get(later)!;
    const turn = Math.max(own, ...below.map((p) => turns.get(p)!));
    if (turn === own) continue;
    turns.set(later, turn);
    inTurn[own].shift();
    inTurn[turn].push(later);
  }
  const drawn = new Map(plants.map((p, i) => [p.id, inTurn[i]]));
  return {
    depthOf: (id) => depths.get(id) ?? 0,
    inTurnOf: (plant) => drawn.get(plant.id) ?? [plant],
  };
}
