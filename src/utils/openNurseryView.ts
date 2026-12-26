import { useUiStore } from '../store/uiStore';

/** Switches to the tray view, on a layer that it has. */
export function openNurseryView(): void {
  const { activeLayer, setActiveLayer, setAppMode } = useUiStore.getState();
  if (activeLayer !== 'plantings' && activeLayer !== 'zones') setActiveLayer('plantings');
  setAppMode('nursery');
}
