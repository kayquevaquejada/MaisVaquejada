import { useEffect, useState, useCallback } from 'react';
import {
  DEFAULT_NOTIFICATION_PREFS,
  fetchNotificationPreferences,
  saveNotificationPreferences,
} from '../services/notificationPrefsService';
import { getOsPushPermissionStatus, requestNativePushPermission } from '../services/pushTokenService';
import type { NotificationPrefs, PushPermissionState } from '../types/Notification';

export function useNotificationPreferences(userId?: string) {
  const [prefs, setPrefs] = useState<NotificationPrefs>({ ...DEFAULT_NOTIFICATION_PREFS });
  const [osStatus, setOsStatus] = useState<PushPermissionState>('undecided');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [loadedPrefs, osPerm] = await Promise.all([
        fetchNotificationPreferences(userId),
        getOsPushPermissionStatus(),
      ]);
      setPrefs(loadedPrefs);
      setOsStatus(osPerm);
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar preferências.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const updatePatch = useCallback(
    async (patch: Partial<NotificationPrefs>) => {
      if (!userId) return;
      const previous = prefs;
      const optimistic = { ...prefs, ...patch };
      setPrefs(optimistic);
      setSaving(true);
      setError(null);

      try {
        const saved = await saveNotificationPreferences(userId, patch);
        setPrefs(saved);

        const anyTurnedOn = Object.values(patch).some((v) => v === true);
        if (anyTurnedOn) {
          const perm = await requestNativePushPermission(userId);
          setOsStatus(perm);
        }
      } catch (err: any) {
        console.error('[useNotificationPreferences] Falha ao salvar:', err);
        setPrefs(previous);
        setError(err?.message || 'Não foi possível salvar suas preferências.');
      } finally {
        setSaving(false);
      }
    },
    [prefs, userId]
  );

  return {
    prefs,
    osStatus,
    loading,
    saving,
    error,
    reload: load,
    updatePatch,
  };
}
