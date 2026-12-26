import { useGardenStore } from '../../store/gardenStore';
import { trackUnfinished } from '../../store/unfinishedChanges';

const ROTATE_DURATION = 150;

function easeOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

/** Turns a structure or zone in the garden over a few frames, or at once if something else needs it done. */
export function animateRotation(
  id: string,
  layer: 'structures' | 'zones',
  fromW: number,
  fromH: number,
  toW: number,
  toH: number,
  finalRotation: number,
): void {
  const { updateStructure, updateZone } = useGardenStore.getState();
  const update = layer === 'structures' ? updateStructure : updateZone;
  const startTime = performance.now();
  let frame = requestAnimationFrame(tick);
  const untrack = trackUnfinished(finish);

  function finish() {
    cancelAnimationFrame(frame);
    untrack();
    update(id, {
      width: toW,
      length: toH,
      ...(layer === 'structures' && { rotation: finalRotation }),
    });
  }

  function tick(now: number) {
    const rawT = (now - startTime) / ROTATE_DURATION;
    if (rawT >= 1) {
      finish();
      return;
    }
    const t = easeOut(rawT);
    update(id, { width: fromW + (toW - fromW) * t, length: fromH + (toH - fromH) * t });
    frame = requestAnimationFrame(tick);
  }
}
