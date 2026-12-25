import { useDropZone } from '@weasel-js/core';
import { useMemo, useState } from 'react';
import { shownCultivars } from '../../model/collection';
import type { Cultivar } from '../../model/cultivars';
import { getSpecies } from '../../model/species';
import styles from './CollectionList.module.css';
import shared from './collectionShared.module.css';

interface Props {
  collection: Cultivar[];
  onRemove: (id: string) => void;
  onDropFromOther: (draggedIds: string[]) => void;
}

export function CollectionList({ collection, onRemove, onDropFromOther }: Props) {
  const [dropActive, setDropActive] = useState(false);

  const groups = useMemo(() => {
    const bySpecies = new Map<string, Cultivar[]>();
    for (const c of shownCultivars(collection)) {
      const list = bySpecies.get(c.speciesId) ?? [];
      list.push(c);
      bySpecies.set(c.speciesId, list);
    }
    return [...bySpecies.entries()]
      .map(([speciesId, children]) => ({
        speciesId,
        speciesName: getSpecies(speciesId)?.name ?? speciesId,
        children: [...children].sort((a, b) =>
          (a.variety ?? a.name).localeCompare(b.variety ?? b.name),
        ),
      }))
      .sort((a, b) => a.speciesName.localeCompare(b.speciesName));
  }, [collection]);

  const dropRef = useDropZone<HTMLDivElement>({
    accepts: (kind) => kind === 'cultivar',
    onOver: setDropActive,
    onDrop: (payload) => {
      if (payload.ids.length > 0) onDropFromOther(payload.ids);
    },
  });

  return (
    <div
      ref={dropRef}
      className={`${styles.collectionList} ${dropActive ? styles.dropTarget : ''}`}
    >
      {collection.length === 0 && <div className={shared.emptyMessage}>Empty</div>}
      {groups.map((g) => (
        <div key={g.speciesId} className={styles.collectionGroup}>
          <div className={styles.collectionGroupTitle}>{g.speciesName}</div>
          {g.children.map((c) => (
            <div key={c.id} className={styles.collectionPill}>
              <span className={shared.swatch} style={{ background: c.color }} />
              <span className={styles.collectionPillName}>{c.variety ?? c.name}</span>
              <button
                type="button"
                className={styles.removeButton}
                onClick={() => onRemove(c.id)}
                title="Remove from collection"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
