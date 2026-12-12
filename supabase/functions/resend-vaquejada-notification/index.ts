import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  corsHeaders,
  createServiceClient,
  DeviceTokenRow,
  sendPushInBatches,
  verifyAdminCaller,
} from '../_shared/pushSender.ts';
import { formatEventDateBrasilia } from '../_shared/notificationRules.ts';

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const auth = await verifyAdminCaller(req, supabaseClient);
    if (auth instanceof Response) return auth;

    const body = await req.json().catch(() => ({}));
    const vaquejadaId = body.vaquejadaId;
    const testMode = Boolean(body.testMode);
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

    if (!testMode && event.is_paused) {
      return new Response(JSON.stringify({ error: 'Reenvio bloqueado para vaquejada oculta.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    if (testMode) {
      const { data: myTokensData } = await supabaseClient
        .from('device_tokens')
        .select('id, user_id, token, platform')
        .eq('user_id', auth.userId)
        .eq('notifications_enabled', true);

      const myTokens: DeviceTokenRow[] = myTokensData || [];
      if (myTokens.length === 0) {
        return new Response(
          JSON.stringify({
            error: 'Nenhum token ativo encontrado para o seu usuário/aparelho. Ative as notificações no app antes de testar.',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
      }

      const formattedDate = formatEventDateBrasilia(event.start_date, event.date_day, event.date_month);
      const customMsg = (body.customMessage ?? event.notification_message ?? '').trim();
      const finalBody = customMsg
        ? customMsg.slice(0, 120)
        : `${event.title} – ${event.location || event.park}, ${formattedDate}`;

      const { data: logRow } = await supabaseClient
        .from('notification_logs')
        .insert({
          vaquejada_id: vaquejadaId,
          type: 'resend_vaquejada',
          sent_by: auth.userId,
          total_targets: myTokens.length,
          metadata: { title: event.title, testMode: true, testUserId: auth.userId },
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
          delivered: summary.delivered,
          failed: summary.failed,
          tokensRemoved: summary.tokensRemoved,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const lastSentRef = event.notification_last_resent_at || event.notification_sent_at;
    if (lastSentRef) {
      const elapsed = Date.now() - new Date(lastSentRef).getTime();
      if (elapsed < COOLDOWN_MS) {
        const hoursLeft = Math.ceil((COOLDOWN_MS - elapsed) / (60 * 60 * 1000));
        return new Response(
          JSON.stringify({
            error: `Limite de reenvio atingido (1 a cada 24h). Aguarde aproximadamente ${hoursLeft}h.`,
            cooldownRemainingHours: hoursLeft,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 429 }
        );
      }
    }

    const { data: rawTokens } = await supabaseClient
      .from('device_tokens')
      .select('id, user_id, token, platform')
      .eq('notifications_enabled', true);

    const tokens: DeviceTokenRow[] = (rawTokens || []).filter((t: DeviceTokenRow) => t.user_id !== auth.userId);
    const userIds = Array.from(new Set(tokens.map((t) => t.user_id)));

    const [{ data: profiles }, { data: prefs }] = userIds.length
      ? await Promise.all([
          supabaseClient.from('profiles').select('id, is_blocked').in('id', userIds),
          supabaseClient.from('push_preferences').select('user_id, new_vaquejadas').in('user_id', userIds),
        ])
      : [{ data: [] }, { data: [] }];

    const blockedSet = new Set((profiles || []).filter((p: any) => p.is_blocked).map((p: any) => p.id));
    const prefMap = new Map<string, boolean>();
    (prefs || []).forEach((p: any) => prefMap.set(p.user_id, p.new_vaquejadas !== false));

    const eligible = tokens.filter((t) => !blockedSet.has(t.user_id) && prefMap.get(t.user_id) !== false);

    const formattedDate = formatEventDateBrasilia(event.start_date, event.date_day, event.date_month);
    const customMsg = (body.customMessage ?? event.notification_message ?? '').trim();
    const finalBody = customMsg
      ? customMsg.slice(0, 120)
      : `${event.title} – ${event.location || event.park}, ${formattedDate}`;

    const { data: logRow } = await supabaseClient
      .from('notification_logs')
      .insert({
        vaquejada_id: vaquejadaId,
        type: 'resend_vaquejada',
        sent_by: auth.userId,
        total_targets: eligible.length,
        metadata: { title: event.title },
      })
      .select('id')
      .single();

    const summary = await sendPushInBatches(supabaseClient, eligible, () => ({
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

    const nowIso = new Date().toISOString();
    await supabaseClient
      .from('events')
      .update({
        notification_sent_at: event.notification_sent_at || nowIso,
        notification_last_resent_at: nowIso,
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

    return new Response(
      JSON.stringify({
        success: true,
        delivered: summary.delivered,
        failed: summary.failed,
        tokensRemoved: summary.tokensRemoved,
        resentAt: nowIso,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: any) {
    console.error('[resend-vaquejada-notification] Erro:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Erro interno no reenvio.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
