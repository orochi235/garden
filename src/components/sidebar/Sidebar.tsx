import { useUiStore } from '../../store/uiStore';
import { LayerPropertiesPanel } from './LayerPropertiesPanel';
import { NurseryPanel } from './NurseryPanel';
import { PropertiesPanel } from './PropertiesPanel';
import styles from './Sidebar.module.css';

export function Sidebar() {
  const appMode = useUiStore((s) => s.appMode);
  return (
    <div className={styles.sidebar}>
      {appMode === 'nursery' ? <NurseryPanel /> : <PropertiesPanel />}
      <div className={styles.divider} />
      <LayerPropertiesPanel />
    </div>
  );
}
