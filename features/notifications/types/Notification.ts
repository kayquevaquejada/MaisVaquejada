export type ReminderWindowKey = '7d' | '1d' | 'same_day';
export type PushPermissionState = 'granted' | 'denied' | 'undecided' | 'unsupported';

export interface NotificationPrefs {
  news: boolean;
  lives: boolean;
  social: boolean;
  messages: boolean;
  campaigns: boolean;
  system: boolean;
  new_vaquejadas: boolean;
  favorite_reminders: boolean;
  favorite_changes: boolean;
  reminder_windows: ReminderWindowKey[];
  preferred_states: string[];
  preferred_categories: string[];
}

export interface NotificationLogSummary {
  id: string;
  vaquejada_id: string;
  type: 'new_vaquejada' | 'resend_vaquejada' | 'event_changed' | 'reminder';
  sent_at: string;
  total_targets: number;
  delivered: number;
  failed: number;
  tokens_removed: number;
  opened: number;
  metadata?: Record<string, any>;
}

export interface InAppNotificationBanner {
  id: string;
  title: string;
  body: string;
  vaquejadaId?: string;
  type?: string;
  logId?: string;
  changes?: Record<string, { before: any; after: any }>;
}

export interface EventChangeContext {
  vaquejadaId: string;
  mode: 'changed' | 'reminder' | 'new';
  changes?: Record<string, { before: any; after: any }>;
}
