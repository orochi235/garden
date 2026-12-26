import { keepPlantedCustoms } from '../model/collection';
import { useGardenStore } from '../store/gardenStore';
import { fetchDefaultGarden, markStandIn } from './file';

/**
 * Opens the default garden on a first visit, with the collection already open if there is one. If the
 * gardener has opened or changed anything by the time it arrives, theirs stays open instead. Until one
 * or the other, nothing is stored, so a visit cut short, or a failed fetch, leaves the next one a first.
 */
export async function seedFirstVisit(): Promise<void> {
  const before = useGardenStore.getState().garden;
  markStandIn(before);
  const next = await fetchDefaultGarden();
  const { garden, loadGarden } = useGardenStore.getState();
  // The store makes a new object for every change, and only then.
  if (garden !== before) return;
  const { collection } = garden;
  loadGarden(
    collection.length > 0 ? { ...next, collection: keepPlantedCustoms(collection, next) } : next,
  );
}
