import { useCallback, useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

export type PermStatus = 'undetermined' | 'granted' | 'denied' | 'blocked';

export function useCameraPermission() {
  const [status, setStatus] = useState<PermStatus>('undetermined');

  const request = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setStatus('denied');
      return;
    }
    try {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
        title: 'Camera Permission',
        message: 'CogniMeasure needs access to your camera for AR.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      });
      if (res === PermissionsAndroid.RESULTS.GRANTED) {
        setStatus('granted');
      } else if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        setStatus('blocked');
      } else {
        setStatus('denied');
      }
    } catch (err) {
      console.warn(err);
      setStatus('denied');
    }
  }, []);

  useEffect(() => {
    request();
  }, [request]);

  return { status, request };
}
