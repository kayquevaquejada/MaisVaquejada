import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  corsHeaders,
  createServiceClient,
  extractStoragePathFromUrl,
  jsonResponse,
  removeStoragePathsSafely,
} from '../_shared/mediaValidation.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const cronSecret = Deno.env.get('CRON_SECRET') || '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const providedSecret = req.headers.get('x-cron-secret') || '';
    const authHeader = req.headers.get('Authorization') || '';

    const authorized =
      (cronSecret && providedSecret === cronSecret) ||
      (serviceKey && authHeader === `Bearer ${serviceKey}`);

    if (!authorized) {
      return jsonResponse({ error: 'Acesso não autorizado à rotina de limpeza.' }, 401);
    }

    const nowIso = new Date().toISOString();
    const { data: expiredStories, error: queryErr } = await supabaseClient
      .from('stories')
      .select('id, storage_path, media_url')
      .or(`expires_at.lte.${nowIso},is_active.eq.false`)
      .limit(200);

    if (queryErr) {
      return jsonResponse({ error: 'Falha ao consultar stories expirados.' }, 500);
    }

    const rows = expiredStories || [];
    if (rows.length === 0) {
      return jsonResponse({ ok: true, deletedStories: 0, deletedFiles: 0 }, 200);
    }

    const rowsWithPath = rows.map((row) => ({
      id: row.id as string,
      path: row.storage_path || extractStoragePathFromUrl(row.media_url),
    }));

    const storageSummary = await removeStoragePathsSafely(
      supabaseClient,
      rowsWithPath.map((r) => r.path)
    );

    const failedSet = new Set(storageSummary.failedPaths);
    const removableIds = rowsWithPath
      .filter((r) => !r.path || !failedSet.has(r.path))
      .map((r) => r.id);
    const pendingIds = rowsWithPath
      .filter((r) => r.path && failedSet.has(r.path))
      .map((r) => r.id);

    if (removableIds.length > 0) {
      const { error: deleteErr } = await supabaseClient
        .from('stories')
        .delete()
        .in('id', removableIds);

      if (deleteErr) {
        return jsonResponse({ error: 'Falha ao remover stories expirados do banco.' }, 500);
      }
    }

    const notes =
      pendingIds.length > 0
        ? `Limpeza automática idempotente (24h). Pendentes por falha no Storage: ${pendingIds.join(', ')}`
        : 'Limpeza automática idempotente (24h)';

    await supabaseClient.from('story_cleanup_logs').insert({
      deleted_stories_count: removableIds.length,
      deleted_files_count: storageSummary.removed,
      failed_files_count: storageSummary.failed,
      deleted_story_ids: removableIds,
      notes,
    });

    return jsonResponse(
      {
        ok: true,
        deletedStories: removableIds.length,
        pendingStoryIds: pendingIds,
        deletedFiles: storageSummary.removed,
        failedFiles: storageSummary.failed,
      },
      200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno em stories-cleanup.';
    return jsonResponse({ error: message }, 500);
  }
});
