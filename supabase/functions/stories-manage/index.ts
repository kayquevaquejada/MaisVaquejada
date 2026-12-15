import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  ALLOWED_FILTERS,
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  corsHeaders,
  createServiceClient,
  extractStoragePathFromUrl,
  inspectUploadedObjectHeader,
  jsonResponse,
  MAX_METADATA_JSON_BYTES,
  removeStoragePathsSafely,
  STORY_MAX_SECONDS,
  VAQUEJADAS_BUCKET,
  verifyAuthenticatedUser,
} from '../_shared/mediaValidation.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseClient = createServiceClient();

  try {
    const caller = await verifyAuthenticatedUser(req, supabaseClient);
    if (caller instanceof Response) return caller;

    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'publish') {
      const storagePath = typeof body.storagePath === 'string' ? body.storagePath.trim() : '';
      if (!storagePath.startsWith(`stories/${caller.userId}/`)) {
        return jsonResponse({ error: 'Caminho de upload inválido para este usuário.' }, 403);
      }

      const declaredType = body.mediaType === 'video' ? 'video' : 'image';
      const rawDuration = declaredType === 'video' ? Number(body.durationSeconds || 0) : 15;
      if (!Number.isFinite(rawDuration) || rawDuration <= 0 || rawDuration > STORY_MAX_SECONDS) {
        await removeStoragePathsSafely(supabaseClient, [storagePath]);
        return jsonResponse(
          { error: 'O vídeo do status pode ter no máximo 15 segundos.' },
          400
        );
      }

      const filterId =
        typeof body.filterId === 'string' && ALLOWED_FILTERS.has(body.filterId)
          ? body.filterId
          : 'normal';

      const overlays = Array.isArray(body.overlays) ? body.overlays : [];
      const overlaysStr = JSON.stringify(overlays);
      if (new TextEncoder().encode(overlaysStr).byteLength > MAX_METADATA_JSON_BYTES) {
        await removeStoragePathsSafely(supabaseClient, [storagePath]);
        return jsonResponse({ error: 'Metadados de edição excedem o limite permitido.' }, 400);
      }

      const inspection = await inspectUploadedObjectHeader(supabaseClient, storagePath);
      if (!inspection.ok) {
        await removeStoragePathsSafely(supabaseClient, [storagePath]);
        return jsonResponse({ error: inspection.reason }, 400);
      }

      const isImage = ALLOWED_IMAGE_MIMES.has(inspection.detectedMime);
      const isVideo = ALLOWED_VIDEO_MIMES.has(inspection.detectedMime);
      if ((declaredType === 'image' && !isImage) || (declaredType === 'video' && !isVideo)) {
        await removeStoragePathsSafely(supabaseClient, [storagePath]);
        return jsonResponse({ error: 'Tipo real do arquivo não corresponde ao enviado.' }, 400);
      }

      const { data: pub } = supabaseClient.storage
        .from(VAQUEJADAS_BUCKET)
        .getPublicUrl(storagePath);

      const width = Number.isFinite(Number(body.width)) ? Math.round(Number(body.width)) : null;
      const height = Number.isFinite(Number(body.height)) ? Math.round(Number(body.height)) : null;
      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : null;
      const locationLat = Number.isFinite(Number(body.locationLat)) ? Number(body.locationLat) : null;
      const locationLng = Number.isFinite(Number(body.locationLng)) ? Number(body.locationLng) : null;

      const { data: inserted, error: insertErr } = await supabaseClient
        .from('stories')
        .insert({
          user_id: caller.userId,
          media_url: pub.publicUrl,
          media_type: declaredType,
          duration_seconds: declaredType === 'video' ? Number(rawDuration.toFixed(2)) : STORY_MAX_SECONDS,
          width,
          height,
          storage_path: storagePath,
          location_name: locationName,
          location_lat: locationLat,
          location_lng: locationLng,
          filter_id: filterId,
          overlays_json: overlays,
          media_metadata: {
            mimeType: inspection.detectedMime,
            sizeBytes: inspection.sizeBytes,
          },
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          is_active: true,
        })
        .select('*, profiles:user_id (id, username, name, avatar_url)')
        .single();

      if (insertErr || !inserted) {
        await removeStoragePathsSafely(supabaseClient, [storagePath]);
        return jsonResponse(
          { error: 'Não foi possível registrar seu status no banco. Tente novamente.' },
          500
        );
      }

      return jsonResponse({ story: inserted }, 201);
    }

    if (action === 'delete') {
      const storyId = typeof body.storyId === 'string' ? body.storyId.trim() : '';
      if (!storyId) {
        return jsonResponse({ error: 'storyId é obrigatório.' }, 400);
      }

      const { data: existing, error: fetchErr } = await supabaseClient
        .from('stories')
        .select('id, user_id, storage_path, media_url')
        .eq('id', storyId)
        .maybeSingle();

      if (fetchErr || !existing) {
        return jsonResponse({ error: 'Status não encontrado.' }, 404);
      }

      if (existing.user_id !== caller.userId) {
        return jsonResponse({ error: 'Você só pode excluir os seus próprios status.' }, 403);
      }

      const pathToRemove = existing.storage_path || extractStoragePathFromUrl(existing.media_url);
      const storageResult = await removeStoragePathsSafely(supabaseClient, [pathToRemove]);

      if (storageResult.failedPaths.length > 0) {
        // Oculta na hora e delega exclusão definitiva para a próxima execução do cron
        const { error: hideErr } = await supabaseClient
          .from('stories')
          .update({ is_active: false })
          .eq('id', storyId)
          .eq('user_id', caller.userId);

        if (hideErr) {
          return jsonResponse({ error: 'Erro ao ocultar status para remoção.' }, 500);
        }

        return jsonResponse(
          { ok: true, deletedId: storyId, pendingStorageCleanup: true },
          200
        );
      }

      const { error: deleteErr } = await supabaseClient
        .from('stories')
        .delete()
        .eq('id', storyId)
        .eq('user_id', caller.userId);

      if (deleteErr) {
        return jsonResponse({ error: 'Erro ao excluir status.' }, 500);
      }

      return jsonResponse({ ok: true, deletedId: storyId }, 200);
    }

    return jsonResponse({ error: 'Ação inválida.' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno em stories-manage.';
    return jsonResponse({ error: message }, 500);
  }
});
