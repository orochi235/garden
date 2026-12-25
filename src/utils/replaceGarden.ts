import { create } from 'zustand';
import { keepPlantedCustoms, lostCustoms, sameCollection } from '../model/collection';
import type { Garden } from '../model/types';
import { useGardenStore } from '../store/gardenStore';
import { saveReplacement } from './file';

/** What a garden that replaces the open one comes from. */
type Source = 'file' | 'default garden' | 'new garden';

/** `cancel` calls off the replacement itself, not just the choice. */
type Answer = 'keep' | 'use theirs' | 'cancel';

interface CollectionQuestion {
  source: Source;
  /** How many cultivars each collection holds. */
  yours: number;
  theirs: number;
  /** The names of your custom cultivars that are replaced even if your collection is kept. */
  lost: string[];
  answer: (answer: Answer) => void;
}

/** The question `KeepCollectionDialog` is asking, if any. */
export const useCollectionQuestion = create<{ asked: CollectionQuestion | null }>(() => ({
  asked: null,
}));

function ask(question: Omit<CollectionQuestion, 'answer'>): Promise<Answer> {
  // A question overtaken by another replacement is called off.
  useCollectionQuestion.getState().asked?.answer('cancel');
  return new Promise((resolve) => {
    const answer = (given: Answer) => {
      useCollectionQuestion.setState({ asked: null });
      resolve(given);
    };
    useCollectionQuestion.setState({ asked: { ...question, answer } });
  });
}

/**
 * Opens `next` in place of the open garden, asking which collection to keep where they differ. Nothing
 * changes before the answer, which may be to call it off. Throws, with the open garden left whole, if
 * `next` can't be used.
 */
export async function replaceGarden(next: Garden, source: Source): Promise<void> {
  const current = useGardenStore.getState().garden.collection ?? [];
  let collection = next.collection ?? [];
  if (current.length > 0 && !sameCollection(current, collection)) {
    const kept = keepPlantedCustoms(current, next);
    const answer = await ask({
      source,
      yours: current.length,
      theirs: collection.length,
      lost: lostCustoms(current, kept).map((c) => c.name || c.id),
    });
    if (answer === 'cancel') return;
    if (answer === 'keep') collection = kept;
  }
  useGardenStore.getState().loadGarden({ ...next, collection });
  saveReplacement(useGardenStore.getState().garden);
}
