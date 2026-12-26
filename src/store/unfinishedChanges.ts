const unfinished = new Set<() => void>();

/**
 * Registers a change that writes to the garden over several frames, as an animation does. `finish`
 * takes it to its end at once. Returns the way to say that it has ended by itself.
 */
export function trackUnfinished(finish: () => void): () => void {
  unfinished.add(finish);
  return () => unfinished.delete(finish);
}

/** Before anything that reads or replaces the whole garden, so that it never sees one half changed. */
export function finishChanges(): void {
  for (const finish of [...unfinished]) finish();
}
