import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { Preferences } from '@capacitor/preferences';
import { supabase } from '../../../lib/supabase';
import { openAppSettings } from '../../../shared/permissions';
import { NOTIFICATION_TEXTS } from '../config/notificationTexts.config';
import type { PushPermissionState } from '../types/Notification';

const LAST_TOKEN_KEY = 'vaquejada_last_push_token_v2';
const HOME_VISIT_COUNT_KEY = 'vaquejada_home_visit_count_v1';
const PROMPT_DISMISSED_KEY = 'vaquejada_push_explainer_dismissed_v1';
const APP_VERSION = '1.3.1';

let listenersBoundForUser: string | null = null;

function mapPermission(raw?: string): PushPermissionState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  return 'undecided';
}

export async function ensureAndroidChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await PushNotifications.createChannel({
      id: NOTIFICATION_TEXTS.channels.newEvents.id,
      name: NOTIFICATION_TEXTS.channels.newEvents.name,
      description: NOTIFICATION_TEXTS.channels.newEvents.description,
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
    await PushNotifications.createChannel({
      id: NOTIFICATION_TEXTS.channels.importantChanges.id,
      name: NOTIFICATION_TEXTS.channels.importantChanges.name,
      description: NOTIFICATION_TEXTS.channels.importantChanges.description,
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
    await PushNotifications.createChannel({
      id: NOTIFICATION_TEXTS.channels.general.id,
      name: NOTIFICATION_TEXTS.channels.general.name,
      description: NOTIFICATION_TEXTS.channels.general.description,
      importance: 4,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
  } catch (err) {
    console.warn('[pushTokenService] Falha ao criar canais Android:', err);
  }
}

export async function getOsPushPermissionStatus(): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const res = await PushNotifications.checkPermissions();
    return mapPermission(res.receive);
  } catch (err) {
    console.error('[pushTokenService] Erro ao checar permissão de push:', err);
    return 'undecided';
  }
}

export async function requestNativePushPermission(userId?: string): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    await ensureAndroidChannels();
    const current = await PushNotifications.checkPermissions();
    if (current.receive === 'granted') {
      if (userId) await registerDevicePush(userId);
      return 'granted';
    }
    if (current.receive === 'denied') {
      return 'denied';
    }

    const asked = await PushNotifications.requestPermissions();
    const mapped = mapPermission(asked.receive);
    if (mapped === 'granted' && userId) {
      await registerDevicePush(userId);
    }
    return mapped;
  } catch (err) {
    console.error('[pushTokenService] Erro ao solicitar permissão de push:', err);
    return 'denied';
  }
}

export async function saveTokenToBackend(userId: string, token: string): Promise<void> {
  if (!userId || !token) return;
  const platform = (Capacitor.getPlatform() as 'ios' | 'android' | 'web') || 'web';
  const nowIso = new Date().toISOString();

  await Preferences.set({ key: LAST_TOKEN_KEY, value: token }).catch(() => undefined);

  const { error: dtErr } = await supabase.from('device_tokens').upsert(
    {
      user_id: userId,
      token,
      platform,
      app_version: APP_VERSION,
      notifications_enabled: true,
      last_seen_at: nowIso,
    },
    { onConflict: 'token,user_id' }
  );
  if (dtErr) {
    console.error('[pushTokenService] Erro ao gravar device_tokens:', dtErr);
  }

  // Mantém push_tokens legado sincronizado enquanto existirem fluxos antigos (social/mensagens)
  const { error: legacyErr } = await supabase.from('push_tokens').upsert(
    {
      user_id: userId,
      token,
      platform,
      is_active: true,
      last_used_at: nowIso,
    },
    { onConflict: 'token,user_id' }
  );
  if (legacyErr) {
    console.warn('[pushTokenService] Aviso ao sincronizar push_tokens legado:', legacyErr);
  }
}

export async function registerDevicePush(userId: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !userId) return;
  try {
    await ensureAndroidChannels();

    if (listenersBoundForUser !== userId) {
      listenersBoundForUser = userId;
      PushNotifications.addListener('registration', async (tok) => {
        if (tok?.value) {
          await saveTokenToBackend(userId, tok.value);
        }
      });
      PushNotifications.addListener('registrationError', (err) => {
        console.error('[pushTokenService] Falha no registro APNs/FCM:', err);
      });
    }

    await PushNotifications.register();
  } catch (err) {
    console.error('[pushTokenService] Erro ao registrar dispositivo:', err);
  }
}

export async function unregisterDeviceOnLogout(userId?: string): Promise<void> {
  if (!userId) return;
  try {
    const { value: lastToken } = await Preferences.get({ key: LAST_TOKEN_KEY });
    if (lastToken) {
      await supabase.from('device_tokens').delete().eq('user_id', userId).eq('token', lastToken);
      await supabase.from('push_tokens').delete().eq('user_id', userId).eq('token', lastToken);
      await Preferences.remove({ key: LAST_TOKEN_KEY });
    } else {
      await supabase.from('device_tokens').delete().eq('user_id', userId);
      await supabase.from('push_tokens').delete().eq('user_id', userId);
    }
    listenersBoundForUser = null;
  } catch (err) {
    console.error('[pushTokenService] Erro ao remover token no logout:', err);
  }
}

export async function incrementHomeVisitAndCheckShouldPrompt(): Promise<boolean> {
  try {
    const [{ value: dismissed }, { value: countRaw }] = await Promise.all([
      Preferences.get({ key: PROMPT_DISMISSED_KEY }),
      Preferences.get({ key: HOME_VISIT_COUNT_KEY }),
    ]);
    if (dismissed === 'true') return false;
    const next = (parseInt(countRaw || '0', 10) || 0) + 1;
    await Preferences.set({ key: HOME_VISIT_COUNT_KEY, value: String(next) });
    return next >= 2;
  } catch {
    return false;
  }
}

export async function markPromptExplainerHandled(): Promise<void> {
  await Preferences.set({ key: PROMPT_DISMISSED_KEY, value: 'true' }).catch(() => undefined);
}

export function openNotificationSystemSettings(): boolean {
  return openAppSettings();
}
