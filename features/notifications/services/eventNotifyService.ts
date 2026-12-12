import { supabase } from '../../../lib/supabase';
import type { NotificationLogSummary } from '../types/Notification';

export async function previewNewVaquejadaRecipients(input: {
  location?: string;
  category?: string;
  testMode?: boolean;
}): Promise<{ recipientCount: number; quietHours: boolean }> {
  const { data, error } = await supabase.functions.invoke('notify-new-vaquejada', {
    body: {
      action: 'preview',
      location: input.location || '',
      category: input.category || '',
      testMode: Boolean(input.testMode),
    },
  });
  if (error) {
    console.error('[eventNotifyService] Erro no preview de destinatários:', error);
    throw new Error(error.message || 'Falha ao consultar quantidade de destinatários.');
  }
  return {
    recipientCount: Number(data?.recipientCount || 0),
    quietHours: Boolean(data?.quietHours),
  };
}

export async function dispatchNewVaquejadaNotification(input: {
  vaquejadaId: string;
  customMessage?: string;
  testMode?: boolean;
}): Promise<{
  delivered: number;
  failed: number;
  scheduled?: boolean;
  alreadySent?: boolean;
  testMode?: boolean;
}> {
  const { data, error } = await supabase.functions.invoke('notify-new-vaquejada', {
    body: {
      action: 'send',
      vaquejadaId: input.vaquejadaId,
      customMessage: input.customMessage || '',
      testMode: Boolean(input.testMode),
    },
  });
  if (error) {
    console.error('[eventNotifyService] Erro ao enviar notificação:', error);
    throw new Error(error.message || 'Falha ao disparar notificações.');
  }
  if (data?.error) throw new Error(data.error);
  return {
    delivered: Number(data?.delivered || 0),
    failed: Number(data?.failed || 0),
    scheduled: Boolean(data?.scheduled),
    alreadySent: Boolean(data?.alreadySent),
    testMode: Boolean(data?.testMode),
  };
}

export async function resendVaquejadaNotification(input: {
  vaquejadaId: string;
  customMessage?: string;
  testMode?: boolean;
}): Promise<{ delivered: number; failed: number; testMode?: boolean }> {
  const { data, error } = await supabase.functions.invoke('resend-vaquejada-notification', {
    body: {
      vaquejadaId: input.vaquejadaId,
      customMessage: input.customMessage || '',
      testMode: Boolean(input.testMode),
    },
  });
  if (error) {
    console.error('[eventNotifyService] Erro no reenvio:', error);
    throw new Error(error.message || 'Falha ao reenviar notificação.');
  }
  if (data?.error) throw new Error(data.error);
  return {
    delivered: Number(data?.delivered || 0),
    failed: Number(data?.failed || 0),
    testMode: Boolean(data?.testMode),
  };
}

export async function previewEventChangeRecipients(vaquejadaId: string): Promise<number> {
  const { data, error } = await supabase.functions.invoke('notify-vaquejada-change', {
    body: { action: 'preview', vaquejadaId },
  });
  if (error) {
    console.error('[eventNotifyService] Erro no preview de alteração:', error);
    return 0;
  }
  return Number(data?.recipientCount || 0);
}

export async function queueEventChangeNotification(input: {
  vaquejadaId: string;
  before: Record<string, any>;
  after: Record<string, any>;
  notifyUsers: boolean;
  testMode?: boolean;
}): Promise<{ queued?: boolean; skipped?: boolean; testMode?: boolean; delivered?: number }> {
  const { data, error } = await supabase.functions.invoke('notify-vaquejada-change', {
    body: {
      action: 'queue',
      vaquejadaId: input.vaquejadaId,
      before: input.before,
      after: input.after,
      notifyUsers: input.notifyUsers,
      testMode: Boolean(input.testMode),
    },
  });
  if (error) {
    console.error('[eventNotifyService] Erro ao registrar alteração:', error);
    throw new Error(error.message || 'Erro ao notificar alterações.');
  }
  if (data?.error) throw new Error(data.error);
  return data || {};
}

export async function fetchEventNotificationLogs(vaquejadaId: string): Promise<NotificationLogSummary[]> {
  const { data, error } = await supabase
    .from('notification_logs')
    .select('*')
    .eq('vaquejada_id', vaquejadaId)
    .order('sent_at', { ascending: false });

  if (error) {
    console.error('[eventNotifyService] Erro ao buscar logs de notificação:', error);
    return [];
  }
  return (data || []) as NotificationLogSummary[];
}

export function detectRelevantEventDiff(before: Record<string, any>, after: Record<string, any>): boolean {
  const keys = ['start_date', 'end_date', 'park', 'location', 'endereco', 'latitude', 'longitude', 'status'];
  return keys.some((k) => String(before?.[k] ?? '') !== String(after?.[k] ?? ''));
}
