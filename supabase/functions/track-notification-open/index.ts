import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { corsHeaders, createServiceClient } from '../_shared/pushSender.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const body = await req.json().catch(() => ({}));
    const { logId, vaquejadaId, type } = body;

    let targetLogId = logId;
    if (!targetLogId && vaquejadaId) {
      let query = supabaseClient
        .from('notification_logs')
        .select('id, opened')
        .eq('vaquejada_id', vaquejadaId)
        .order('sent_at', { ascending: false })
        .limit(1);

      if (type) query = query.eq('type', type);
      const { data: latest } = await query.maybeSingle();
      targetLogId = latest?.id;
    }

    if (!targetLogId) {
      return new Response(JSON.stringify({ ok: false, reason: 'log_not_found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    const { data: row } = await supabaseClient
      .from('notification_logs')
      .select('id, opened')
      .eq('id', targetLogId)
      .maybeSingle();

    if (row) {
      await supabaseClient
        .from('notification_logs')
        .update({ opened: (row.opened || 0) + 1 })
        .eq('id', row.id);
    }

    return new Response(JSON.stringify({ ok: true, logId: targetLogId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (err: any) {
    console.error('[track-notification-open] Erro:', err);
    return new Response(JSON.stringify({ ok: false, error: err?.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
