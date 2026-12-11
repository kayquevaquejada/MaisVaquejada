import { Preferences } from '@capacitor/preferences';
import { supabase } from '../../../lib/supabase';
import { View } from '../../../types';
import type { EventChangeContext, InAppNotificationBanner } from '../types/Notification';

const PENDING_EVENT_REDIRECT_KEY = 'vaquejada_pending_push_event_v1';

export interface NotificationTapPayload {
  type?: string;
  vaquejadaId?: string;
  route?: string;
  logId?: string;
  changes?: string | Record<string, any>;
}

export async function trackNotificationOpen(payload: {
  logId?: string;
  vaquejadaId?: string;
  type?: string;
}): Promise<void> {
  if (!payload.logId && !payload.vaquejadaId) return;
  try {
    await supabase.functions.invoke('track-notification-open', {
      body: {
        logId: payload.logId || undefined,
        vaquejadaId: payload.vaquejadaId || undefined,
        type: payload.type || undefined,
      },
    });
  } catch (err) {
    console.warn('[notificationRouter] Falha ao registrar abertura de push:', err);
  }
}

export function emitEventContextBanner(banner: InAppNotificationBanner): void {
  window.dispatchEvent(new CustomEvent('arena_inapp_notification', { detail: banner }));
}

export function setActiveEventChangeContext(ctx: EventChangeContext | null): void {
  window.dispatchEvent(new CustomEvent('arena_event_notification_context', { detail: ctx }));
}

function parseChanges(raw: any): Record<string, { before: any; after: any }> | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export async function savePendingEventRedirect(payload: NotificationTapPayload): Promise<void> {
  await Preferences.set({
    key: PENDING_EVENT_REDIRECT_KEY,
    value: JSON.stringify(payload),
  }).catch(() => undefined);
}

export async function consumePendingEventRedirect(isLoggedIn: boolean): Promise<boolean> {
  if (!isLoggedIn) return false;
  try {
    const { value } = await Preferences.get({ key: PENDING_EVENT_REDIRECT_KEY });
    if (!value) return false;
    await Preferences.remove({ key: PENDING_EVENT_REDIRECT_KEY });
    const parsed = JSON.parse(value) as NotificationTapPayload;
    await navigateToNotificationTarget(parsed, true);
    return true;
  } catch {
    return false;
  }
}

export async function navigateToNotificationTarget(
  payload: NotificationTapPayload,
  isLoggedIn: boolean
): Promise<void> {
  const vaquejadaId = payload.vaquejadaId;
  const parsedChanges = parseChanges(payload.changes);

  if (payload.logId || vaquejadaId) {
    void trackNotificationOpen({
      logId: payload.logId,
      vaquejadaId,
      type: payload.type,
    });
  }

  if (vaquejadaId) {
    if (!isLoggedIn) {
      await savePendingEventRedirect(payload);
      window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.LOGIN } }));
      return;
    }

    try {
      const { data: event, error } = await supabase
        .from('events')
        .select('*')
        .eq('id', vaquejadaId)
        .maybeSingle();

      if (error || !event) {
        window.dispatchEvent(
          new CustomEvent('arena_toast', {
            detail: 'Esta vaquejada não está mais disponível.',
          })
        );
        window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.EVENTS } }));
        return;
      }

      const formattedEvent = {
        ...event,
        imageUrl: event.image_url,
        prizes: event.prizes_summary,
        date: { day: event.date_day, month: event.date_month },
      };

      const mode =
        payload.type === 'event_changed'
          ? 'changed'
          : payload.type === 'reminder'
            ? 'reminder'
            : 'new';

      setActiveEventChangeContext({
        vaquejadaId: event.id,
        mode,
        changes: parsedChanges,
      });

      window.dispatchEvent(
        new CustomEvent('arena_navigate', {
          detail: { view: View.EVENT_DETAILS, event: formattedEvent },
        })
      );
      return;
    } catch (err) {
      console.error('[notificationRouter] Erro ao abrir vaquejada do push:', err);
      window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.EVENTS } }));
      return;
    }
  }

  const route = payload.route || '';
  if (route.startsWith('/perfil/')) {
    const username = route.split('/')[2];
    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.PROFILE, username } }));
  } else if (route === '/noticias' || payload.type === 'news' || payload.type === 'live') {
    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.NEWS } }));
  } else if (route === '/arena' || ['social', 'messages', 'like', 'comment', 'follow', 'mention'].includes(payload.type || '')) {
    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.SOCIAL } }));
  } else if (route === '/mercado') {
    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.MERCADO } }));
  } else {
    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view: View.EVENTS } }));
  }
}
