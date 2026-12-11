import { supabase } from '../../../lib/supabase';
import type { NotificationPrefs } from '../types/Notification';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  news: true,
  lives: true,
  social: true,
  messages: true,
  campaigns: true,
  system: true,
  new_vaquejadas: true,
  favorite_reminders: true,
  favorite_changes: true,
  reminder_windows: ['7d', '1d', 'same_day'],
  preferred_states: [],
  preferred_categories: [],
};

export async function fetchNotificationPreferences(userId: string): Promise<NotificationPrefs> {
  if (!userId) return { ...DEFAULT_NOTIFICATION_PREFS };
  const { data, error } = await supabase
    .from('push_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('[notificationPrefsService] Erro ao carregar preferências:', error);
    throw new Error('Não foi possível carregar suas preferências de notificação.');
  }

  if (!data) return { ...DEFAULT_NOTIFICATION_PREFS };

  return {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...data,
    reminder_windows: Array.isArray(data.reminder_windows)
      ? data.reminder_windows
      : DEFAULT_NOTIFICATION_PREFS.reminder_windows,
    preferred_states: Array.isArray(data.preferred_states) ? data.preferred_states : [],
    preferred_categories: Array.isArray(data.preferred_categories) ? data.preferred_categories : [],
  };
}

export async function saveNotificationPreferences(
  userId: string,
  patch: Partial<NotificationPrefs>
): Promise<NotificationPrefs> {
  if (!userId) throw new Error('Usuário não autenticado.');

  const { data: existing, error: selErr } = await supabase
    .from('push_preferences')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (selErr) throw selErr;

  if (existing) {
    const { data, error } = await supabase
      .from('push_preferences')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw error;
    return { ...DEFAULT_NOTIFICATION_PREFS, ...data };
  }

  const { data, error } = await supabase
    .from('push_preferences')
    .insert({ user_id: userId, ...DEFAULT_NOTIFICATION_PREFS, ...patch })
    .select('*')
    .single();
  if (error) throw error;
  return { ...DEFAULT_NOTIFICATION_PREFS, ...data };
}
