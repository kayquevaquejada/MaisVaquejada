import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  ALLOWED_FILTERS,
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  corsHeaders,
  createServiceClient,
  extractStoragePathFromUrl,
  FEED_MAX_ITEMS,
  FEED_MAX_VIDEO_SECONDS,
  inspectUploadedObjectHeader,
  jsonResponse,
  MAX_CAPTION_CHARS,
  MAX_METADATA_JSON_BYTES,
  removeStoragePathsSafely,
  VAQUEJADAS_BUCKET,
  verifyAuthenticatedUser,
} from '../_shared/mediaValidation.ts';

interface RawFeedMediaInput {
  storagePath?: string;
  thumbnailStoragePath?: string | null;
  mediaType?: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  order?: number;
  filterId?: string;
  overlays?: unknown[];
}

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
      const items: RawFeedMediaInput[] = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0 || items.length > FEED_MAX_ITEMS) {
        return jsonResponse(
          { error: `Envie entre 1 e ${FEED_MAX_ITEMS} mídias para publicar.` },
          400
        );
      }

      const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
      if (caption.length > MAX_CAPTION_CHARS) {
        return jsonResponse(
          { error: `A legenda deve ter no máximo ${MAX_CAPTION_CHARS} caracteres.` },
          400
        );
      }

      const allPaths: string[] = [];
      for (const item of items) {
        if (typeof item.storagePath === 'string' && item.storagePath) {
          allPaths.push(item.storagePath);
        }
        if (typeof item.thumbnailStoragePath === 'string' && item.thumbnailStoragePath) {
          allPaths.push(item.thumbnailStoragePath);
        }
      }

      const cleanupAll = () => removeStoragePathsSafely(supabaseClient, allPaths);

      const validatedMediaItems: Array<Record<string, unknown>> = [];

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        const storagePath = typeof item.storagePath === 'string' ? item.storagePath.trim() : '';
        if (!storagePath.startsWith(`posts/${caller.userId}/`)) {
          await cleanupAll();
          return jsonResponse({ error: 'Caminho de mídia inválido.' }, 403);
        }

        const declaredType = item.mediaType === 'video' ? 'video' : 'image';
        const filterId =
          typeof item.filterId === 'string' && ALLOWED_FILTERS.has(item.filterId)
            ? item.filterId
            : 'normal';
        const overlays = Array.isArray(item.overlays) ? item.overlays : [];
        if (new TextEncoder().encode(JSON.stringify(overlays)).byteLength > MAX_METADATA_JSON_BYTES) {
          await cleanupAll();
          return jsonResponse({ error: 'Camadas de texto excedem o limite permitido.' }, 400);
        }

        if (declaredType === 'video') {
          const duration = Number(item.durationSeconds || 0);
          if (!Number.isFinite(duration) || duration <= 0 || duration > FEED_MAX_VIDEO_SECONDS) {
            await cleanupAll();
            return jsonResponse(
              { error: `O vídeo pode ter no máximo ${FEED_MAX_VIDEO_SECONDS} segundos.` },
              400
            );
          }
        }

        const inspection = await inspectUploadedObjectHeader(supabaseClient, storagePath);
        if (!inspection.ok) {
          await cleanupAll();
          return jsonResponse({ error: inspection.reason }, 400);
        }

        const validMime =
          declaredType === 'image'
            ? ALLOWED_IMAGE_MIMES.has(inspection.detectedMime)
            : ALLOWED_VIDEO_MIMES.has(inspection.detectedMime);

        if (!validMime) {
          await cleanupAll();
          return jsonResponse({ error: 'Formato real de arquivo não compatível.' }, 400);
        }

        let thumbnailUrl: string | null = null;
        if (typeof item.thumbnailStoragePath === 'string' && item.thumbnailStoragePath.trim()) {
          const thumbPath = item.thumbnailStoragePath.trim();
          if (!thumbPath.startsWith(`posts/${caller.userId}/`)) {
            await cleanupAll();
            return jsonResponse({ error: 'Caminho de miniatura inválido.' }, 403);
          }
          const thumbInspect = await inspectUploadedObjectHeader(supabaseClient, thumbPath);
          if (!thumbInspect.ok || !ALLOWED_IMAGE_MIMES.has(thumbInspect.detectedMime)) {
            await cleanupAll();
            return jsonResponse({ error: 'Miniatura de vídeo inválida.' }, 400);
          }
          const { data: thumbPub } = supabaseClient.storage
            .from(VAQUEJADAS_BUCKET)
            .getPublicUrl(thumbPath);
          thumbnailUrl = thumbPub.publicUrl;
        }

        const { data: mediaPub } = supabaseClient.storage
          .from(VAQUEJADAS_BUCKET)
          .getPublicUrl(storagePath);

        validatedMediaItems.push({
          url: mediaPub.publicUrl,
          storagePath,
          thumbnailUrl,
          thumbnailStoragePath: item.thumbnailStoragePath || null,
          type: declaredType,
          aspectRatio: typeof item.aspectRatio === 'string' ? item.aspectRatio : '4:5',
          width: Number.isFinite(Number(item.width)) ? Math.round(Number(item.width)) : null,
          height: Number.isFinite(Number(item.height)) ? Math.round(Number(item.height)) : null,
          durationSeconds:
            declaredType === 'video' ? Number(Number(item.durationSeconds || 0).toFixed(2)) : null,
          order: idx,
          filterId,
          overlays,
          mimeType: inspection.detectedMime,
          sizeBytes: inspection.sizeBytes,
        });
      }

      const firstItem = validatedMediaItems[0];
      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : null;
      const locationLat = Number.isFinite(Number(body.locationLat)) ? Number(body.locationLat) : null;
      const locationLng = Number.isFinite(Number(body.locationLng)) ? Number(body.locationLng) : null;

      const { data: created, error: insertErr } = await supabaseClient
        .from('posts')
        .insert({
          user_id: caller.userId,
          media_url: String(firstItem.url),
          media_type: String(firstItem.type),
          caption,
          location: locationName,
          location_lat: locationLat,
          location_lng: locationLng,
          aspect_ratio: String(firstItem.aspectRatio || '4:5'),
          filter_id: String(firstItem.filterId || 'normal'),
          overlays_json: (firstItem.overlays as unknown[]) || [],
          media_items: validatedMediaItems,
          zoom: 1,
          offset_x: 0,
          offset_y: 0,
        })
        .select('*, profiles:user_id (id, username, name, avatar_url, role)')
        .single();

      if (insertErr || !created) {
        await cleanupAll();
        return jsonResponse(
          { error: 'Não foi possível criar sua publicação no banco. Tente novamente.' },
          500
        );
      }

      return jsonResponse({ post: created }, 201);
    }

    if (action === 'update') {
      const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
      if (!postId) {
        return jsonResponse({ error: 'postId obrigatório.' }, 400);
      }

      const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
      if (caption.length > MAX_CAPTION_CHARS) {
        return jsonResponse(
          { error: `A legenda deve ter no máximo ${MAX_CAPTION_CHARS} caracteres.` },
          400
        );
      }

      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : null;

      const { data: existing, error: fetchErr } = await supabaseClient
        .from('posts')
        .select('id, user_id')
        .eq('id', postId)
        .maybeSingle();

      if (fetchErr || !existing) {
        return jsonResponse({ error: 'Publicação não encontrada.' }, 404);
      }

      if (existing.user_id !== caller.userId) {
        return jsonResponse({ error: 'Você só pode editar suas próprias publicações.' }, 403);
      }

      const { data: updated, error: updateErr } = await supabaseClient
        .from('posts')
        .update({
          caption,
          location: locationName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', postId)
        .eq('user_id', caller.userId)
        .select('*, profiles:user_id (id, username, name, avatar_url, role)')
        .single();

      if (updateErr || !updated) {
        return jsonResponse({ error: 'Não foi possível atualizar a publicação.' }, 500);
      }

      return jsonResponse({ post: updated }, 200);
    }

    if (action === 'delete') {
      const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
      if (!postId) {
        return jsonResponse({ error: 'postId obrigatório.' }, 400);
      }

      const { data: existing, error: fetchErr } = await supabaseClient
        .from('posts')
        .select('id, user_id, media_url, media_items')
        .eq('id', postId)
        .maybeSingle();

      if (fetchErr || !existing) {
        return jsonResponse({ error: 'Publicação não encontrada.' }, 404);
      }

      const isAdmin = caller.role === 'ADMIN_MASTER' || caller.role === 'ADMIN';
      if (existing.user_id !== caller.userId && !isAdmin) {
        return jsonResponse({ error: 'Sem permissão para excluir esta publicação.' }, 403);
      }

      const pathsToRemove: Array<string | null> = [extractStoragePathFromUrl(existing.media_url)];
      if (Array.isArray(existing.media_items)) {
        for (const item of existing.media_items as Array<Record<string, unknown>>) {
          if (typeof item.storagePath === 'string') pathsToRemove.push(item.storagePath);
          if (typeof item.thumbnailStoragePath === 'string') pathsToRemove.push(item.thumbnailStoragePath);
          if (typeof item.url === 'string') pathsToRemove.push(extractStoragePathFromUrl(item.url));
          if (typeof item.thumbnailUrl === 'string') {
            pathsToRemove.push(extractStoragePathFromUrl(item.thumbnailUrl));
          }
        }
      }

      const storageResult = await removeStoragePathsSafely(supabaseClient, pathsToRemove);
      if (storageResult.failedPaths.length > 0) {
        return jsonResponse(
          { error: 'Não foi possível excluir agora. Tente novamente.' },
          500
        );
      }

      const { error: delErr } = await supabaseClient.from('posts').delete().eq('id', postId);
      if (delErr) {
        return jsonResponse({ error: 'Falha ao excluir publicação do banco.' }, 500);
      }

      return jsonResponse({ ok: true, deletedId: postId }, 200);
    }

    return jsonResponse({ error: 'Ação inválida.' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno em feed-posts-manage.';
    return jsonResponse({ error: message }, 500);
  }
});
