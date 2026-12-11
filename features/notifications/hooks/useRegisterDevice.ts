import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  getOsPushPermissionStatus,
  registerDevicePush,
  unregisterDeviceOnLogout,
} from '../services/pushTokenService';

export function useRegisterDevice(userId?: string) {
  const prevUserIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const prevId = prevUserIdRef.current;
    prevUserIdRef.current = userId;

    if (prevId && !userId) {
      void unregisterDeviceOnLogout(prevId);
      return;
    }

    if (!userId || !Capacitor.isNativePlatform()) return;

    let cancelled = false;
    (async () => {
      const status = await getOsPushPermissionStatus();
      if (!cancelled && status === 'granted') {
        await registerDevicePush(userId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);
}
