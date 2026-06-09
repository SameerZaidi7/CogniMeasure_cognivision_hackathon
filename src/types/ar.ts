export type ArTrackingState = 'TRACKING' | 'PAUSED' | 'STOPPED';

export interface ArWorldPoint {
  x: number;
  y: number;
  z: number;
}

export interface ArMeasurement {
  distanceMeters: number;
  distanceText: string;
}
