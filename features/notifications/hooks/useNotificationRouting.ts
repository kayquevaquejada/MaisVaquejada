import { useEffect, useState, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  consumePendingEventRedirect,
  navigateToNotificationTarget,
  NotificationTapPayload,
} from '../services/notificationRouter';
import type { EventChangeContext, InAppNotificationBanner } from '../types/Notification';

export function useNotificationRouting(userId?: string) {
  const [banner, setBanner] = useState<InAppNotificationBanner | null>(null);
  const [eventContext, setEventContext] = useState<EventChangeContext | null>(null);
  const isLoggedIn = Boolean(userId);

  useEffect(() => {
    if (isLoggedIn) {
      void consumePendingEventRedirect(true);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    const onBanner = (e: Event) => {
      const detail = (e as CustomEvent<InAppNotificationBanner>).detail;
      if (detail) setBanner(detail);
    };
    const onCtx = (e: Event) => {
      const detail = (e as CustomEvent<EventChangeContext | null>).detail;
      setEventContext(detail || null);
    };

    window.addEventListener('arena_inapp_notification', onBanner);
    window.addEventListener('arena_event_notification_context', onCtx);
    return () => {
      window.removeEventListener('arena_inapp_notification', onBanner);
      window.removeEventListener('arena_event_notification_context', onCtx);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const receivedSub = PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const data = (notification?.data || {}) as NotificationTapPayload;
      let parsedChanges: any;
      if (typeof data.changes === 'string') {
        try {
          parsedChanges = JSON.parse(data.changes);
        } catch {
          parsedChanges = undefined;
        }
      } else if (typeof data.changes === 'object') {
        parsedChanges = data.changes;
      }

      setBanner({
        id: notification.id || String(Date.now()),
        title: notification.title || 'Nova notificação',
        body: notification.body || '',
        vaquejadaId: data.vaquejadaId,
        type: data.type,
        logId: data.logId,
        changes: parsedChanges,
      });
    });

    const actionSub = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = (action?.notification?.data || {}) as NotificationTapPayload;
      void navigateToNotificationTarget(data, isLoggedIn);
    });

    return () => {
      void receivedSub.then((h) => h.remove()).catch(() => undefined);
      void actionSub.then((h) => h.remove()).catch(() => undefined);
    };
  }, [isLoggedIn]);

  const openBannerTarget = useCallback(async () => {
    if (!banner) return;
    const current = banner;
    setBanner(null);
    await navigateToNotificationTarget(
      {
        type: current.type,
        vaquejadaId: current.vaquejadaId,
        logId: current.logId,
        changes: current.changes,
      },
      isLoggedIn
    );
  }, [banner, isLoggedIn]);

  const dismissBanner = useCallback(() => setBanner(null), []);
  const clearEventContext = useCallback(() => setEventContext(null), []);

  return {
    banner,
    eventContext,
    openBannerTarget,
    dismissBanner,
    clearEventContext,
  };
}
