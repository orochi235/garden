import { Modal } from '../modal/Modal';
import styles from './ScheduleModal.module.css';
import type { ScheduleTab } from './ScheduleTabs';
import { type SchedulePlantInput, ScheduleView } from './ScheduleView';

/** The schedule of a bed's or tray's plants, with more room than the panel or popover it was in. */
export function ScheduleModal({
  name,
  plants,
  tab,
  onClose,
}: {
  /** The bed's or tray's. */
  name: string;
  plants: SchedulePlantInput[];
  tab: ScheduleTab;
  onClose: () => void;
}) {
  return (
    <Modal title={`${name} schedule`} onClose={onClose} className={styles.dialog}>
      <ScheduleView plants={plants} defaultTab={tab} />
    </Modal>
  );
}
