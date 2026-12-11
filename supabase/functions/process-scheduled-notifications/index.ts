import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { corsHeaders, createServiceClient, DeviceTokenRow, sendPushInBatches } from '../_shared/pushSender.ts';
import {
  formatEventDateBrasilia,
  getBrasiliaNowParts,
  isQuietHoursBrasilia,
  MAX_REMINDERS_PER_DAY,
} from '../_shared/notificationRules.ts';

type ReminderWindow = '7d' | '1d' | 'same_day';

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function buildChangeText(eventTitle: string, changes: Record<string, { before: any; after: any }>) {
  const nextStatus = String(changes.status?.after || '').toLowerCase();
  if (nextStatus === 'cancelado') {
    return {
      title: 'Vaquejada cancelada',
      body: `${eventTitle} foi cancelada pela organização.`,
    };
  }
  if (nextStatus === 'adiado') {
    return {
      title: 'Vaquejada adiada',
      body: `${eventTitle} foi adiada; aguarde nova data.`,
    };
  }
  if (changes.start_date || changes.end_date) {
    const newDate = formatEventDateBrasilia(changes.start_date?.after || null);
    return {
      title: 'Mudança de data! 📅',
      body: `${eventTitle} agora será em ${newDate}.`,
    };
  }
  if (changes.park || changes.location || changes.endereco || changes.latitude || changes.longitude) {
    const place = changes.park?.after || changes.location?.after || 'novo local';
    return {
      title: 'Mudança de local! 📍',
      body: `${eventTitle} agora será em ${place}.`,
    };
  }
  return {
    title: 'Atualização na vaquejada',
    body: `${eventTitle} teve informações atualizadas.`,
  };
}

function buildReminderText(windowKey: ReminderWindow, ev: any): { title: string; body: string } {
  const loc = ev.location || ev.park || '';
  if (windowKey === '7d') {
    return {
      title: 'Falta 1 semana! 🐎',
      body: `${ev.title} em ${loc}`,
    };
  }
  if (windowKey === '1d') {
    return {
      title: `É amanhã! ${ev.title}`,
      body: `${ev.park || ''} – ${loc}. Veja horários e endereço.`,
    };
  }
  return {
    title: 'Hoje tem vaquejada! 🎉',
    body: `${ev.title} – ${ev.park || loc}`,
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const cronSecret = Deno.env.get('CRON_SECRET');
    const providedSecret = req.headers.get('x-cron-secret') || '';
    const authHeader = req.headers.get('Authorization') || '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

    const authorized =
      (cronSecret && providedSecret === cronSecret) ||
      (serviceKey && authHeader === `Bearer ${serviceKey}`);

    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Acesso não autorizado ao agendador.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    const nowIso = new Date().toISOString();
    const stats = { queueProcessed: 0, remindersDelivered: 0 };

    // 1. Processar fila (mudanças com debounce e envios adiados pela janela de silêncio)
    const { data: dueItems } = await supabaseClient
      .from('notification_queue')
      .select('*')
      .eq('status', 'pending')
      .lte('scheduled_for', nowIso)
      .order('scheduled_for', { ascending: true })
      .limit(20);

    for (const item of dueItems || []) {
      await supabaseClient
        .from('notification_queue')
        .update({ status: 'processing', attempts: (item.attempts || 0) + 1 })
        .eq('id', item.id)
        .eq('status', 'pending');

      try {
        const { data: event } = await supabaseClient
          .from('events')
          .select('*')
          .eq('id', item.vaquejada_id)
          .maybeSingle();

        if (!event || event.is_paused) {
          await supabaseClient
            .from('notification_queue')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('id', item.id);
          continue;
        }

        if (item.queue_type === 'new_vaquejada_delayed') {
          if (!event.notification_sent_at) {
            const { data: rawTokens } = await supabaseClient
              .from('device_tokens')
              .select('id, user_id, token, platform')
              .eq('notifications_enabled', true);

            const tokens: DeviceTokenRow[] = rawTokens || [];
            const formattedDate = formatEventDateBrasilia(event.start_date, event.date_day, event.date_month);
            const customMsg = (item.payload?.customMessage || '').trim();
            const bodyText = customMsg || `${event.title} – ${event.location || event.park}, ${formattedDate}`;

            const summary = await sendPushInBatches(supabaseClient, tokens, () => ({
              title: 'Nova vaquejada! 🐎',
              body: bodyText,
              imageUrl: event.image_url || null,
              androidChannelId: 'novas_vaquejadas',
              data: {
                type: 'new_vaquejada',
                vaquejadaId: String(event.id),
                route: `/v/${event.id}`,
              },
            }));

            await supabaseClient
              .from('events')
              .update({
                notification_sent_at: new Date().toISOString(),
                notification_stats: {
                  enviadas: summary.delivered,
                  falhas: summary.failed,
                  tokensRemovidos: summary.tokensRemoved,
                },
              })
              .eq('id', event.id);

            await supabaseClient.from('notification_logs').insert({
              vaquejada_id: event.id,
              type: 'new_vaquejada',
              sent_by: item.triggered_by,
              total_targets: summary.totalTargets,
              delivered: summary.delivered,
              failed: summary.failed,
              tokens_removed: summary.tokensRemoved,
              metadata: { fromQuietHoursQueue: true },
            });
          }
        } else if (item.queue_type === 'event_changed_debounced') {
          const changes = item.payload?.changes || {};
          const { data: favs } = await supabaseClient
            .from('favorites')
            .select('user_id')
            .eq('vaquejada_id', event.id);

          const favUserIds = Array.from(new Set((favs || []).map((f: any) => f.user_id)));
          if (favUserIds.length > 0) {
            const [{ data: prefs }, { data: tokensData }] = await Promise.all([
              supabaseClient
                .from('push_preferences')
                .select('user_id, favorite_changes')
                .in('user_id', favUserIds),
              supabaseClient
                .from('device_tokens')
                .select('id, user_id, token, platform')
                .eq('notifications_enabled', true)
                .in('user_id', favUserIds),
            ]);

            const disabledSet = new Set(
              (prefs || []).filter((p: any) => p.favorite_changes === false).map((p: any) => p.user_id)
            );
            const eligibleTokens: DeviceTokenRow[] = (tokensData || []).filter(
              (t: DeviceTokenRow) => !disabledSet.has(t.user_id)
            );

            const copy = buildChangeText(event.title, changes);
            const { data: logRow } = await supabaseClient
              .from('notification_logs')
              .insert({
                vaquejada_id: event.id,
                type: 'event_changed',
                sent_by: item.triggered_by,
                total_targets: eligibleTokens.length,
                metadata: { changes },
              })
              .select('id')
              .single();

            const summary = await sendPushInBatches(supabaseClient, eligibleTokens, () => ({
              title: copy.title,
              body: copy.body,
              androidChannelId: 'alteracoes_importantes',
              data: {
                type: 'event_changed',
                vaquejadaId: String(event.id),
                logId: logRow?.id ? String(logRow.id) : '',
                changes: JSON.stringify(changes),
                route: `/v/${event.id}`,
              },
            }));

            if (logRow?.id) {
              await supabaseClient
                .from('notification_logs')
                .update({
                  total_targets: summary.totalTargets,
                  delivered: summary.delivered,
                  failed: summary.failed,
                  tokens_removed: summary.tokensRemoved,
                })
                .eq('id', logRow.id);
            }
          }
        }

        await supabaseClient
          .from('notification_queue')
          .update({ status: 'done', updated_at: new Date().toISOString() })
          .eq('id', item.id);
        stats.queueProcessed += 1;
      } catch (err: any) {
        await supabaseClient
          .from('notification_queue')
          .update({ status: 'pending', last_error: err?.message || 'Erro', updated_at: new Date().toISOString() })
          .eq('id', item.id);
      }
    }

    // 2. Lembretes automáticos às 09:00 BRT (janela de recuperação até 12:00 BRT, nunca de madrugada)
    const brtNow = getBrasiliaNowParts();
    if (!isQuietHoursBrasilia() && brtNow.hour >= 9 && brtNow.hour <= 12) {
      const targetDates: Record<ReminderWindow, string> = {
        same_day: brtNow.dateStr,
        '1d': addDaysToIsoDate(brtNow.dateStr, 1),
        '7d': addDaysToIsoDate(brtNow.dateStr, 7),
      };

      const { data: candidateEvents } = await supabaseClient
        .from('events')
        .select('id, title, park, location, start_date, status, is_paused')
        .eq('is_paused', false)
        .in('start_date', [targetDates.same_day, targetDates['1d'], targetDates['7d']]);

      const activeEvents = (candidateEvents || []).filter(
        (ev: any) => !['cancelado', 'adiado', 'encerrado'].includes(String(ev.status || '').toLowerCase())
      );

      if (activeEvents.length > 0) {
        const eventIds = activeEvents.map((e: any) => e.id);
        const { data: favRows } = await supabaseClient
          .from('favorites')
          .select('user_id, vaquejada_id')
          .in('vaquejada_id', eventIds);

        const userIds = Array.from(new Set((favRows || []).map((f: any) => f.user_id)));

        if (userIds.length > 0) {
          const [{ data: prefs }, { data: tokensData }, { data: existingLogs }, { data: quotaRows }] =
            await Promise.all([
              supabaseClient
                .from('push_preferences')
                .select('user_id, favorite_reminders, reminder_windows')
                .in('user_id', userIds),
              supabaseClient
                .from('device_tokens')
                .select('id, user_id, token, platform')
                .eq('notifications_enabled', true)
                .in('user_id', userIds),
              supabaseClient
                .from('reminder_logs')
                .select('dedupe_key')
                .in('vaquejada_id', eventIds)
                .in('user_id', userIds),
              supabaseClient
                .from('user_daily_push_quota')
                .select('user_id, sent_count')
                .eq('push_date', brtNow.dateStr)
                .eq('category', 'reminder')
                .in('user_id', userIds),
            ]);

          const sentDedupeSet = new Set((existingLogs || []).map((l: any) => l.dedupe_key));
          const prefMap = new Map<string, any>();
          (prefs || []).forEach((p: any) => prefMap.set(p.user_id, p));
          const quotaMap = new Map<string, number>();
          (quotaRows || []).forEach((q: any) => quotaMap.set(q.user_id, q.sent_count || 0));

          const tokensByUser = new Map<string, DeviceTokenRow[]>();
          (tokensData || []).forEach((t: DeviceTokenRow) => {
            const arr = tokensByUser.get(t.user_id) || [];
            arr.push(t);
            tokensByUser.set(t.user_id, arr);
          });

          const eventMap = new Map<string, any>();
          activeEvents.forEach((ev: any) => eventMap.set(ev.id, ev));

          // Agrupa lembretes pendentes por usuário para respeitar anti-spam
          const pendingPerUser = new Map<string, Array<{ ev: any; windowKey: ReminderWindow; dedupeKey: string }>>();

          for (const fav of favRows || []) {
            const ev = eventMap.get(fav.vaquejada_id);
            if (!ev) continue;

            let windowKey: ReminderWindow | null = null;
            const sd = String(ev.start_date || '').slice(0, 10);
            if (sd === targetDates.same_day) windowKey = 'same_day';
            else if (sd === targetDates['1d']) windowKey = '1d';
            else if (sd === targetDates['7d']) windowKey = '7d';
            if (!windowKey) continue;

            const dedupeKey = `${ev.id}_${fav.user_id}_${windowKey}`;
            if (sentDedupeSet.has(dedupeKey)) continue;

            const pref = prefMap.get(fav.user_id);
            if (pref?.favorite_reminders === false) continue;
            if (Array.isArray(pref?.reminder_windows) && !pref.reminder_windows.includes(windowKey)) continue;
            if ((quotaMap.get(fav.user_id) || 0) >= MAX_REMINDERS_PER_DAY) continue;

            const list = pendingPerUser.get(fav.user_id) || [];
            list.push({ ev, windowKey, dedupeKey });
            pendingPerUser.set(fav.user_id, list);
          }

          for (const [uid, items] of pendingPerUser.entries()) {
            const userTokens = tokensByUser.get(uid) || [];
            if (userTokens.length === 0) continue;

            // Registra dedupe ANTES de enviar para idempotência estrita entre execuções paralelas
            const { error: dedupeErr } = await supabaseClient.from('reminder_logs').insert(
              items.map((it) => ({
                dedupe_key: it.dedupeKey,
                vaquejada_id: it.ev.id,
                user_id: uid,
                window_key: it.windowKey,
                status: 'sent',
              }))
            );
            if (dedupeErr) continue;

            const copy =
              items.length > 1
                ? {
                    title: 'Lembrete de vaquejadas 🐎',
                    body: `Você tem ${items.length} vaquejadas favoritas chegando.`,
                  }
                : buildReminderText(items[0].windowKey, items[0].ev);

            const targetEv = items[0].ev;
            const summary = await sendPushInBatches(supabaseClient, userTokens, () => ({
              title: copy.title,
              body: copy.body,
              androidChannelId: 'novas_vaquejadas',
              data: {
                type: 'reminder',
                vaquejadaId: String(targetEv.id),
                route: `/v/${targetEv.id}`,
              },
            }));

            stats.remindersDelivered += summary.delivered;

            await supabaseClient.from('user_daily_push_quota').upsert(
              {
                user_id: uid,
                push_date: brtNow.dateStr,
                category: 'reminder',
                sent_count: (quotaMap.get(uid) || 0) + 1,
              },
              { onConflict: 'user_id,push_date,category' }
            );
          }
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, ...stats }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (err: any) {
    console.error('[process-scheduled-notifications] Erro:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Erro interno no scheduler.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
