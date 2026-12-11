import type { ReminderWindowKey } from '../types/Notification';

export const REMINDER_WINDOWS_CONFIG: ReadonlyArray<{
  key: ReminderWindowKey;
  daysBefore: number;
  label: string;
  description: string;
}> = [
  { key: '7d', daysBefore: 7, label: '7 dias antes', description: 'Aviso com 1 semana de antecedência' },
  { key: '1d', daysBefore: 1, label: 'Véspera (1 dia antes)', description: 'Lembrete no dia anterior às 09h' },
  { key: 'same_day', daysBefore: 0, label: 'No dia do evento', description: 'Lembrete na manhã da vaquejada' },
];

export const NOTIFICATION_TIMEZONE = 'America/Recife';
export const REMINDER_SEND_HOUR_BRT = 9;
export const QUIET_HOURS_START_BRT = 22;
export const QUIET_HOURS_END_BRT = 7;
export const MAX_NEW_VAQUEJADA_PER_DAY = 3;
export const MAX_REMINDERS_PER_DAY = 2;
export const RESEND_COOLDOWN_HOURS = 24;
