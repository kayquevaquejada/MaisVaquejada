import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  corsHeaders,
  createServiceClient,
  DeviceTokenRow,
  sendPushInBatches,
  verifyAdminCaller,
} from '../_shared/pushSender.ts';

const RELEVANT_FIELDS = [
  'start_date',
  'end_date',
  'park',
  'location',
  'endereco',
  'latitude',
  'longitude',
  'status',
] as const;

function computeRelevantChanges(before: Record<string, any> = {}, after: Record<string, any> = {}) {
  const changes: Record<string, { before: any; after: any }> = {};
  for (const field of RELEVANT_FIELDS) {
    const prevVal = before[field] ?? null;
    const nextVal = after[field] ?? null;
    if (String(prevVal ?? '') !== String(nextVal ?? '')) {
      changes[field] = { before: prevVal, after: nextVal };
    }
  }
  return changes;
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
    const {
      action = 'queue',
      vaquejadaId,
      before = {},
      after = {},
      notifyUsers = true,
      testMode = false,
    } = body;

    if (!vaquejadaId) {
      return new Response(JSON.stringify({ error: 'vaquejadaId obrigatório.' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    if (action === 'preview') {
      const { data: favs } = await supabaseClient
        .from('favorites')
        .select('user_id')
        .eq('vaquejada_id', vaquejadaId);

      const favUserIds = Array.from(new Set((favs || []).map((f: any) => f.user_id)));
      if (favUserIds.length === 0) {
        return new Response(JSON.stringify({ recipientCount: 0 }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        });
      }

      const { data: prefs } = await supabaseClient
        .from('push_preferences')
        .select('user_id, favorite_changes')
        .in('user_id', favUserIds);

      const disabledSet = new Set(
        (prefs || []).filter((p: any) => p.favorite_changes === false).map((p: any) => p.user_id)
      );
      const activeCount = favUserIds.filter((uid) => !disabledSet.has(uid)).length;

      return new Response(JSON.stringify({ recipientCount: activeCount }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    const changes = computeRelevantChanges(before, after);
    if (Object.keys(changes).length === 0) {
      return new Response(JSON.stringify({ skipped: true, reason: 'no_relevant_changes' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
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

      const eventTitle = after?.title || before?.title || 'Vaquejada';
      const { data: logRow } = await supabaseClient
        .from('notification_logs')
        .insert({
          vaquejada_id: vaquejadaId,
          type: 'event_changed',
          sent_by: auth.userId,
          total_targets: myTokens.length,
          metadata: { testMode: true, testUserId: auth.userId, changes },
        })
        .select('id')
        .single();

      const summary = await sendPushInBatches(supabaseClient, myTokens, () => ({
        title: '[TESTE] Alteração no evento',
        body: `${eventTitle} teve informações atualizadas (teste Admin).`,
        androidChannelId: 'alteracoes_importantes',
        data: {
          type: 'event_changed',
          vaquejadaId: String(vaquejadaId),
          logId: logRow?.id ? String(logRow.id) : '',
          changes: JSON.stringify(changes),
          route: `/v/${vaquejadaId}`,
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
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // Se a data mudou, limpa lembretes antigos para recalcular as novas janelas
    if (changes.start_date || changes.status?.after === 'cancelado' || changes.status?.after === 'adiado') {
      await supabaseClient.from('reminder_logs').delete().eq('vaquejada_id', vaquejadaId);
    }

    // Registra auditoria mesmo quando admin escolhe salvar sem notificar
    if (!notifyUsers) {
      await supabaseClient.from('notification_logs').insert({
        vaquejada_id: vaquejadaId,
        type: 'event_changed',
        sent_by: auth.userId,
        total_targets: 0,
        delivered: 0,
        failed: 0,
        metadata: { skippedByAdmin: true, changes },
      });

      return new Response(JSON.stringify({ skipped: true, reason: 'admin_opted_no_notify' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    // Debounce de 5 minutos para consolidar edições seguidas
    const scheduledFor = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const { data: pendingRow } = await supabaseClient
      .from('notification_queue')
      .select('id, payload')
      .eq('vaquejada_id', vaquejadaId)
      .eq('queue_type', 'event_changed_debounced')
      .eq('status', 'pending')
      .maybeSingle();

    if (pendingRow) {
      const mergedBefore = pendingRow.payload?.before || before;
      const mergedChanges = computeRelevantChanges(mergedBefore, after);
      await supabaseClient
        .from('notification_queue')
        .update({
          scheduled_for: scheduledFor,
          triggered_by: auth.userId,
          payload: { before: mergedBefore, after, changes: mergedChanges },
          updated_at: new Date().toISOString(),
        })
        .eq('id', pendingRow.id);
    } else {
      await supabaseClient.from('notification_queue').insert({
        queue_type: 'event_changed_debounced',
        vaquejada_id: vaquejadaId,
        triggered_by: auth.userId,
        scheduled_for: scheduledFor,
        payload: { before, after, changes },
        status: 'pending',
      });
    }

    return new Response(
      JSON.stringify({
        queued: true,
        scheduledFor,
        changesCount: Object.keys(changes).length,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: any) {
    console.error('[notify-vaquejada-change] Erro:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Erro ao agendar aviso de alteração.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
