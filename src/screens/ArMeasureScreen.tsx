import React, { useRef, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Platform, ActivityIndicator, Pressable, SafeAreaView } from 'react-native';
import { ArMeasureViewNative, ArCommands } from '../native/ArMeasureViewNative';
import { useCameraPermission } from '../hooks/useCameraPermission';
import type { ArMeasurement } from '../types/ar';

export function ArMeasureScreen() {
  const { status } = useCameraPermission();
  const arRef = useRef<any>(null);

  const [tracking, setTracking] = useState<string>('PAUSED');
  const [pointsCount, setPointsCount] = useState(0);
  const [lastMeasurement, setLastMeasurement] = useState<ArMeasurement | null>(null);

  const onPointAdded = useCallback((e: { nativeEvent: { index: number } }) => {
    setPointsCount(e.nativeEvent.index + 1);
  }, []);

  const onMeasured = useCallback((e: { nativeEvent: ArMeasurement }) => {
    setLastMeasurement(e.nativeEvent);
  }, []);

  const handleUndo = () => {
    ArCommands.undo(arRef.current);
    setPointsCount(prev => Math.max(0, prev - 1));
    if (pointsCount <= 2) {
      setLastMeasurement(null);
    }
  };

  const handleClear = () => {
    ArCommands.clear(arRef.current);
    setPointsCount(0);
    setLastMeasurement(null);
  };

  if (Platform.OS !== 'android') {
    return (
      <View style={s.center}>
        <Text style={s.text}>AR is Android-only in this version.</Text>
      </View>
    );
  }

  if (status === 'undetermined') {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={s.text}>Requesting camera permission...</Text>
      </View>
    );
  }

  if (status !== 'granted') {
    return (
      <View style={s.center}>
        <Text style={s.text}>Camera permission is required for AR.</Text>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <ArMeasureViewNative
        ref={arRef}
        style={StyleSheet.absoluteFill}
        onTrackingState={(e) => setTracking(e.nativeEvent.state)}
        onPointAdded={onPointAdded}
        onMeasured={onMeasured}
        onError={(e) => console.warn('AR Error:', e.nativeEvent.code)}
      />

      <SafeAreaView style={s.overlay} pointerEvents="box-none">
        <View style={s.header} pointerEvents="box-none">
          <View style={s.badge}>
            <Text style={s.badgeText}>
              {tracking === 'TRACKING' ? '✓ Tracking' : '⚠ Move device slowly'}
            </Text>
          </View>
          {lastMeasurement && (
            <View style={s.measurementBox}>
              <Text style={s.measurementLabel}>Distance</Text>
              <Text style={s.measurementValue}>{lastMeasurement.distanceText}</Text>
            </View>
          )}
        </View>

        <View style={s.footer} pointerEvents="box-none">
          <Text style={s.hint}>
            {pointsCount === 0 ? 'Tap a surface to start' : 
             pointsCount === 1 ? 'Tap another point to measure' : 
             'Tap to add more points'}
          </Text>
          <View style={s.controls}>
            <Pressable style={[s.button, s.secondaryButton]} onPress={handleUndo}>
              <Text style={s.buttonText}>Undo</Text>
            </Pressable>
            <Pressable style={[s.button, s.dangerButton]} onPress={handleClear}>
              <Text style={s.buttonText}>Clear</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f9fa' },
  text: { marginTop: 12, fontSize: 16, color: '#333' },
  overlay: { flex: 1 },
  header: { padding: 20, alignItems: 'center' },
  badge: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 20,
  },
  badgeText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  measurementBox: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    minWidth: 150,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  measurementLabel: { fontSize: 12, color: '#666', textTransform: 'uppercase', letterSpacing: 1 },
  measurementValue: { fontSize: 32, fontWeight: 'bold', color: '#007AFF' },
  footer: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center', paddingHorizontal: 20 },
  hint: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 4,
  },
  controls: { flexDirection: 'row', gap: 12 },
  button: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
  },
  secondaryButton: { backgroundColor: 'rgba(255,255,255,0.3)' },
  dangerButton: { backgroundColor: 'rgba(255,59,48,0.8)' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
