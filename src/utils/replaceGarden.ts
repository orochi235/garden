import { keepPlantedCustoms, lostCustoms, sameCollection } from '../model/collection';
import type { Garden } from '../model/types';
import { useGardenStore } from '../store/gardenStore';

/**
 * Opens `next` in place of the open garden, asking which collection to keep where they differ.
 * `source` is what `next` comes from, as the question names it. Throws, with the open garden left
 * whole, if `next` can't be used.
 */
export function replaceGarden(next: Garden, source: 'file' | 'default garden'): void {
  const { garden, loadGarden, setCollection } = useGardenStore.getState();
  const current = garden.collection ?? [];
  let collection = next.collection ?? [];
  if (current.length > 0 && !sameCollection(current, collection)) {
    const kept = keepPlantedCustoms(current, next);
    const lost = lostCustoms(current, kept).map((c) => c.name || c.id);
    const note =
      lost.length > 0
        ? ` Plants in the ${source} need its version of these, which replaces yours either way: ${lost.join(', ')}.`
        : '';
    const keep = window.confirm(
      `Keep your current collection (${current.length} cultivars)? OK = keep current, Cancel = use the ${source}'s collection (${collection.length}).${note}`,
    );
    if (keep) collection = kept;
  }
  loadGarden({ ...next, collection });
  // Saved apart from the garden, too, or a reload would bring back the last garden's.
  setCollection(collection);
}
