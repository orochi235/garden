import { todayIso } from '../../components/schedule/calendar/calendarLayout';
import { formatDate } from '../../components/schedule/scheduleViewModel';
import { findCultivar } from '../../model/collection';
import type { GroundTime } from '../../model/groundTime';
import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useUiStore } from '../../store/uiStore';

/** A date as the garden view writes it, with the year where it isn't the season's. */
const day = (iso: string) => formatDate(iso, Number(groundView().season.from.slice(0, 4)));

/** "isn't shown on Jul 10", or of several, "aren't in the season shown". */
function areNotShown(count: number): string {
  const { gardenDate } = useUiStore.getState();
  const where = gardenDate ? `shown on ${day(gardenDate)}` : 'in the season shown';
  return `${count === 1 ? "isn't" : "aren't"} ${where}`;
}

/** That plants aren't in sight: "it isn't shown on Jul 10", or "they aren't in the season shown". */
export const notShown = (count: number) => `${count === 1 ? 'it' : 'they'} ${areNotShown(count)}`;

export const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Why the date hides a plant: "goes in May 18" or "came out about Jun 8", or of several, "go in May 18". */
function whyHidden({ from, to, estimated }: GroundTime, count: number): string {
  const shownFrom = useUiStore.getState().gardenDate ?? groundView().season.from;
  const today = todayIso();
  const isGone = to !== null && to <= shownFrom;
  const [verb, past, way] = isGone ? ['come', 'came', 'out'] : ['go', 'went', 'in'];
  const date = (isGone ? to : from) ?? '';
  const now = count === 1 ? (isGone ? 'comes' : 'goes') : verb;
  return `${date <= today ? past : now} ${way} ${isGone && estimated ? 'about ' : ''}${day(date)}`;
}

/** Says why plants just placed aren't in sight, or if it is for several reasons, only that. */
function noteHidden(plantIds: string[]): void {
  const { plantings, collection } = useGardenStore.getState().garden;
  const { times } = groundView();
  const wanted = new Set(plantIds);
  const only = (texts: string[]) => (new Set(texts).size === 1 ? texts[0] : undefined);
  const count = plantIds.length;
  const name = only(
    plantings
      .filter((p) => wanted.has(p.id))
      .map((p) => findCultivar(collection, p.cultivarId)?.name ?? p.cultivarId),
  );
  const why = only(plantIds.map((id) => whyHidden(times.get(id)!, count)));
  const where = notShown(count);
  const they = count === 1 ? 'It' : 'They';
  // As "Peas" and "Basil" would each take their own verb.
  const placed = `${count} placed${name ? `: ${name}` : ''}.`;
  const text = `${placed} ${why ? `${they} ${why}, so ${where}` : sentence(where)}.`;
  useUiStore.getState().setNotice({ text, plantIds });
}

/**
 * Places plants with `place`, and says so if the date shown hides any. Those that come with a bed
 * are left to its panel.
 */
export function placing<T>(place: () => T): T {
  const before = useGardenStore.getState().garden;
  const result = place();
  const { garden } = useGardenStore.getState();
  const known = new Set(before.plantings.map((p) => p.id));
  const beds = new Set([...before.structures, ...before.zones].map((bed) => bed.id));
  const { isShown } = groundView();
  const hidden = garden.plantings.filter(
    (p) => !known.has(p.id) && beds.has(p.parentId) && !isShown(p.id),
  );
  // After the change, which clears the last message. The tray view shows no beds on any date.
  if (hidden.length > 0 && useUiStore.getState().appMode === 'garden') {
    noteHidden(hidden.map((p) => p.id));
  }
  return result;
}

/** Says so when the date shown hides plants just marked as planted, as their days begin anew. */
export function notePlanted(plantIds: string[]): void {
  const { isShown } = groundView();
  const hidden = plantIds.filter((id) => !isShown(id)).length;
  if (hidden === 0) return;
  const all = plantIds.length;
  const where =
    hidden === all ? sentence(notShown(all)) : `${hidden} of them ${areNotShown(hidden)}`;
  useUiStore.getState().setNotice({ text: `${all} planted. ${where}.`, plantIds });
}
