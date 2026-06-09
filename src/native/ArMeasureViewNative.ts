import { requireNativeComponent, UIManager, findNodeHandle, type HostComponent, type ViewProps } from 'react-native';
import type { ArMeasurement } from '../types/ar';

export interface ArMeasureNativeProps extends ViewProps {
  onStarted?: () => void;
  onTrackingState?: (e: { nativeEvent: { state: string } }) => void;
  onPointAdded?: (e: { nativeEvent: { index: number } }) => void;
  onMeasured?: (e: { nativeEvent: ArMeasurement }) => void;
  onError?: (e: { nativeEvent: { code: string } }) => void;
}

export const ArMeasureViewNative =
  requireNativeComponent<ArMeasureNativeProps>('ArMeasureView') as HostComponent<ArMeasureNativeProps>;

function dispatch(ref: any, name: string, args: any[] = []) {
  const node = findNodeHandle(ref);
  if (node == null) return;
  UIManager.dispatchViewManagerCommand(node, name, args);
}

export const ArCommands = {
  clear: (ref: any) => dispatch(ref, 'clear'),
  undo: (ref: any) => dispatch(ref, 'undo'),
};
