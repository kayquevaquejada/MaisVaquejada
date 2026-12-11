import { useState, useCallback } from 'react';
import {
  getOsPushPermissionStatus,
  incrementHomeVisitAndCheckShouldPrompt,
  markPromptExplainerHandled,
  openNotificationSystemSettings,
  requestNativePushPermission,
} from '../services/pushTokenService';
import type { PushPermissionState } from '../types/Notification';

export type ExplainerOrigin = 'home' | 'favorite';

export function usePushPermission(userId?: string) {
  const [status, setStatus] = useState<PushPermissionState>('undecided');
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [explainerOrigin, setExplainerOrigin] = useState<ExplainerOrigin>('home');
  const [requesting, setRequesting] = useState(false);

  const refreshStatus = useCallback(async () => {
    const osStatus = await getOsPushPermissionStatus();
    setStatus(osStatus);
    return osStatus;
  }, []);

  const maybePromptFromHome = useCallback(async () => {
    const osStatus = await refreshStatus();
    if (osStatus !== 'undecided') return;
    const shouldPrompt = await incrementHomeVisitAndCheckShouldPrompt();
    if (shouldPrompt) {
      setExplainerOrigin('home');
      setExplainerOpen(true);
    }
  }, [refreshStatus]);

  const maybePromptFromFavorite = useCallback(async () => {
    const osStatus = await refreshStatus();
    if (osStatus === 'granted' || osStatus === 'unsupported') return;
    setExplainerOrigin('favorite');
    setExplainerOpen(true);
  }, [refreshStatus]);

  const confirmAllow = useCallback(async (): Promise<PushPermissionState> => {
    setRequesting(true);
    try {
      await markPromptExplainerHandled();
      const next = await requestNativePushPermission(userId);
      setStatus(next);
      if (next === 'granted' || next === 'unsupported') {
        setExplainerOpen(false);
      }
      return next;
    } finally {
      setRequesting(false);
    }
  }, [userId]);

  const dismissExplainer = useCallback(async () => {
    await markPromptExplainerHandled();
    setExplainerOpen(false);
  }, []);

  return {
    status,
    explainerOpen,
    explainerOrigin,
    requesting,
    refreshStatus,
    maybePromptFromHome,
    maybePromptFromFavorite,
    confirmAllow,
    dismissExplainer,
    openSettings: openNotificationSystemSettings,
  };
}
