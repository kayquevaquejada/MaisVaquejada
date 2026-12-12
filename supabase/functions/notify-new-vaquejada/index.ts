import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  corsHeaders,
  createServiceClient,
  DeviceTokenRow,
  sendPushInBatches,
  verifyAdminCaller,
} from '../_shared/pushSender.ts';
import {
  extractStateCode,
  formatEventDateBrasilia,
  getBrasiliaNowParts,
  getNextMorning08BrasiliaIso,
  isQuietHoursBrasilia,
  MAX_NEW_VAQUEJADA_PER_DAY,
} from '../_shared/notificationRules.ts';

async function getEligibleRecipients(
  supabaseClient: any,
  event: { location?: string | null; category?: string | null },
  excludeUserId?: string
) {
  const { data: tokensData, error: tokErr } = await supabaseClient
    .from('device_tokens')
    .select('id, user_id, token, platform')
    .eq('notifications_enabled', true);

  if (tokErr) throw tokErr;
  const rawTokens: DeviceTokenRow[] = tokensData || [];
  if (rawTokens.length === 0) return { tokens: [] as DeviceTokenRow[], uniqueUsers: 0 };

  const userIds = Array.from(new Set(rawTokens.map((t) => t.user_id)));

  const [{ data: profiles }, { data: prefs }] = await Promise.all([
    supabaseClient.from('profiles').select('id, is_blocked').in('id', userIds),
    supabaseClient
      .from('push_preferences')
      .select('user_id, new_vaquejadas, preferred_states, preferred_categories')
      .in('user_id', userIds),
  ]);

  const blockedSet = new Set<string>(
    (profiles || []).filter((p: any) => p.is_blocked).map((p: any) => p.id)
  );
  const prefMap = new Map<string, any>();
  (prefs || []).forEach((p: any) => prefMap.set(p.user_id, p));

  const eventState = extractStateCode(event.location);
  const eventCat = (event.category || '').trim().toLowerCase();

  const eligibleUserIds = new Set<string>();
  const filteredTokens = rawTokens.filter((row) => {
    if (excludeUserId && row.user_id === excludeUserId) return false;
    if (blockedSet.has(row.user_id)) return false;

    const pref = prefMap.get(row.user_id);
    if (pref) {
      if (pref.new_vaquejadas === false) return false;
      if (Array.isArray(pref.preferred_states) && pref.preferred_states.length > 0 && eventState) {
        const statesUpper = pref.preferred_states.map((s: string) => s.toUpperCase());
        if (!statesUpper.includes(eventState)) return false;
      }
      if (Array.isArray(pref.preferred_categories) && pref.preferred_categories.length > 0 && eventCat) {
        const catsLower = pref.preferred_categories.map((c: string) => c.toLowerCase());
        if (!catsLower.includes(eventCat)) return false;
      }
    }
    eligibleUserIds.add(row.user_id);
    return true;
  });

  return { tokens: filteredTokens, uniqueUsers: eligibleUserIds.size };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const auth = await verifyAdminCaller(req, supabaseClient);
    if (auth instanceof Response) return auth;

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'send';
    const testMode = Boolean(body.testMode);

    if (action === 'preview') {
      if (testMode) {
        const { data: myTokens } = await supabaseClient
          .from('device_tokens')
          .select('id')
          .eq('user_id', auth.userId)
          .eq('notifications_enabled', true);
        return new Response(
          JSON.stringify({
            recipientCount: (myTokens || []).length > 0 ? 1 : 0,
            deviceCount: (myTokens || []).length,
            quietHours: false,
            testMode: true,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
        );
      }
      const { uniqueUsers, tokens } = await getEligibleRecipients(
        supabaseClient,
        { location: body.location, category: body.category },
        auth.userId
      );
      return new Response(
        JSON.stringify({
          recipientCount: uniqueUsers,
          deviceCount: tokens.length,
          quietHours: isQuietHoursBrasilia(),
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const vaquejadaId = body.vaquejadaId;
    if (!vaquejadaId) {
      return new Response(JSON.stringify({ error: 'vaquejadaId obrigatório.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    const { data: event, error: evErr } = await supabaseClient
      .from('events')
      .select('*')
      .eq('id', vaquejadaId)
      .maybeSingle();

    if (evErr || !event) {
      return new Response(JSON.stringify({ error: 'Vaquejada não encontrada.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    if (testMode) {
      const { data: myTokensData, error: myTokErr } = await supabaseClient
        .from('device_tokens')
        .select('id, user_id, token, platform')
        .eq('user_id', auth.userId)
        .eq('notifications_enabled', true);

      if (myTokErr) throw myTokErr;
      const myTokens: DeviceTokenRow[] = myTokensData || [];
      if (myTokens.length === 0) {
        return new Response(
          JSON.stringify({
            error: 'Nenhum token ativo encontrado para o seu usuário/aparelho. Ative as notificações no app antes de testar.',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
      }

      const customMsg = (body.customMessage ?? event.notification_message ?? '').trim();
      const formattedDate = formatEventDateBrasilia(event.start_date, event.date_day, event.date_month);
      const finalBody = customMsg
        ? customMsg.slice(0, 120)
        : `${event.title} – ${event.location || event.park}, ${formattedDate}`;

      const { data: logRow } = await supabaseClient
        .from('notification_logs')
        .insert({
          vaquejada_id: vaquejadaId,
          type: 'new_vaquejada',
          sent_by: auth.userId,
          total_targets: myTokens.length,
          metadata: { title: event.title, customMessage: customMsg || null, testMode: true, testUserId: auth.userId },
        })
        .select('id')
        .single();

      const summary = await sendPushInBatches(supabaseClient, myTokens, () => ({
        title: '[TESTE] Nova vaquejada! 🐎',
        body: finalBody,
        imageUrl: event.image_url || null,
        androidChannelId: 'novas_vaquejadas',
        data: {
          type: 'new_vaquejada',
          vaquejadaId: String(event.id),
          logId: logRow?.id ? String(logRow.id) : '',
          route: `/v/${event.id}`,
          testMode: 'true',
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

      return new Response(
        JSON.stringify({
          success: true,
          testMode: true,
          vaquejadaId,
          delivered: summary.delivered,
          failed: summary.failed,
          tokensRemoved: summary.tokensRemoved,
          totalTargets: summary.totalTargets,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    if (event.is_paused) {
      return new Response(JSON.stringify({ error: 'Vaquejada está oculta/inativa.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    if (!event.notify_users) {
      return new Response(
        JSON.stringify({ skipped: true, reason: 'notify_users=false', delivered: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    if (event.notification_sent_at) {
      return new Response(
        JSON.stringify({
          alreadySent: true,
          notificationSentAt: event.notification_sent_at,
          stats: event.notification_stats || {},
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const { data: existingQueue } = await supabaseClient
      .from('notification_queue')
      .select('id')
      .eq('vaquejada_id', vaquejadaId)
      .eq('queue_type', 'new_vaquejada_delayed')
      .in('status', ['pending', 'processing'])
      .maybeSingle();

    if (existingQueue) {
      return new Response(
        JSON.stringify({ alreadyQueued: true, scheduled: true }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const customMsg = (body.customMessage ?? event.notification_message ?? '').trim();

    // Respeita janela de silêncio (22h-07h BRT -> agenda para 08h)
    if (isQuietHoursBrasilia() && !body.ignoreQuietHours) {
      const scheduledFor = getNextMorning08BrasiliaIso();
      await supabaseClient.from('notification_queue').insert({
        queue_type: 'new_vaquejada_delayed',
        vaquejada_id: vaquejadaId,
        triggered_by: auth.userId,
        scheduled_for: scheduledFor,
        payload: { customMessage: customMsg },
        status: 'pending',
      });

      await supabaseClient
        .from('events')
        .update({
          notification_stats: { status: 'scheduled_quiet_hours', scheduledFor },
        })
        .eq('id', vaquejadaId);

      return new Response(
        JSON.stringify({
          scheduled: true,
          scheduledFor,
          message: 'Agendado para as 08h (horário de Brasília) por estar na janela de silêncio.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const { tokens } = await getEligibleRecipients(supabaseClient, event, auth.userId);
    const todayBrt = getBrasiliaNowParts().dateStr;

    const targetUserIds = Array.from(new Set(tokens.map((t) => t.user_id)));
    const { data: quotaRows } = targetUserIds.length
      ? await supabaseClient
          .from('user_daily_push_quota')
          .select('user_id, sent_count')
          .eq('push_date', todayBrt)
          .eq('category', 'new_vaquejada')
          .in('user_id', targetUserIds)
      : { data: [] };

    const quotaMap = new Map<string, number>();
    (quotaRows || []).forEach((q: any) => quotaMap.set(q.user_id, q.sent_count || 0));

    const cappedTokens = tokens.filter((t) => (quotaMap.get(t.user_id) || 0) < MAX_NEW_VAQUEJADA_PER_DAY);

    const formattedDate = formatEventDateBrasilia(event.start_date, event.date_day, event.date_month);
    const defaultBody = `${event.title} – ${event.location || event.park}, ${formattedDate}`;
    const finalBody = customMsg ? customMsg.slice(0, 120) : defaultBody;

    const { data: logRow } = await supabaseClient
      .from('notification_logs')
      .insert({
        vaquejada_id: vaquejadaId,
        type: 'new_vaquejada',
        sent_by: auth.userId,
        total_targets: cappedTokens.length,
        metadata: { title: event.title, customMessage: customMsg || null },
      })
      .select('id')
      .single();

    const summary = await sendPushInBatches(supabaseClient, cappedTokens, () => ({
      title: 'Nova vaquejada! 🐎',
      body: finalBody,
      imageUrl: event.image_url || null,
      androidChannelId: 'novas_vaquejadas',
      data: {
        type: 'new_vaquejada',
        vaquejadaId: String(event.id),
        logId: logRow?.id ? String(logRow.id) : '',
        route: `/v/${event.id}`,
      },
    }));

    const sentAt = new Date().toISOString();
    await supabaseClient
      .from('events')
      .update({
        notification_sent_at: sentAt,
        notification_stats: {
          enviadas: summary.delivered,
          falhas: summary.failed,
          tokensRemovidos: summary.tokensRemoved,
        },
      })
      .eq('id', vaquejadaId);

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

    const notifiedUsers = Array.from(new Set(cappedTokens.map((t) => t.user_id)));
    if (notifiedUsers.length > 0 && summary.delivered > 0) {
      const upserts = notifiedUsers.map((uid) => ({
        user_id: uid,
        push_date: todayBrt,
        category: 'new_vaquejada',
        sent_count: (quotaMap.get(uid) || 0) + 1,
      }));
      await supabaseClient
        .from('user_daily_push_quota')
        .upsert(upserts, { onConflict: 'user_id,push_date,category' });
    }

    return new Response(
      JSON.stringify({
        success: true,
        vaquejadaId,
        delivered: summary.delivered,
        failed: summary.failed,
        tokensRemoved: summary.tokensRemoved,
        totalTargets: summary.totalTargets,
        notificationSentAt: sentAt,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: any) {
    console.error('[notify-new-vaquejada] Erro:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Erro interno ao notificar.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
