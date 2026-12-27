import { showPlants } from '../../actions/view/showPlants';
import type { PlantRef } from '../../model/planLinks';
import { useGroundView } from '../../store/groundView';
import styles from './BedNotes.module.css';
import f from './PropertiesPanel.module.css';

/** What a bed's panel says of the plants in it that the garden view leaves out. */
export function BedNotes({ plants }: { plants: PlantRef[] }) {
  const { isInSeason } = useGroundView();
  const others = plants.filter((p) => !isInSeason(p.id)).map((p) => p.id);
  if (others.length === 0) return null;
  return (
    <div className={styles.note}>
      <span>
        {others.length === 1
          ? '1 plant from another season'
          : `${others.length} plants from other seasons`}
      </span>
      <button
        type="button"
        className={f.actionButton}
        aria-label="Show plants from other seasons"
        onClick={() => showPlants(others)}
      >
        Show
      </button>
    </div>
  );
}
