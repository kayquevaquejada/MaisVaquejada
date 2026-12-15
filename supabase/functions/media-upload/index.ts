import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  corsHeaders,
  createServiceClient,
  extForMime,
  FEED_MAX_VIDEO_SECONDS,
  jsonResponse,
  MAX_UPLOAD_BYTES,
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
    const action = typeof body.action === 'string' ? body.action : 'sign';

    if (action === 'abort') {
      const rawPaths: unknown[] = Array.isArray(body.paths) ? body.paths : [];
      const ownPaths = rawPaths.filter(
        (p): p is string =>
          typeof p === 'string' &&
          (p.startsWith(`stories/${caller.userId}/`) || p.startsWith(`posts/${caller.userId}/`))
      );
      const result = await removeStoragePathsSafely(supabaseClient, ownPaths);
      return jsonResponse({ ok: true, ...result }, 200);
    }

    if (action !== 'sign') {
      return jsonResponse({ error: 'Ação inválida para upload.' }, 400);
    }

    const scope = body.scope === 'story' ? 'stories' : body.scope === 'post' ? 'posts' : null;
    if (!scope) {
      return jsonResponse({ error: 'Escopo de upload inválido.' }, 400);
    }

    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase().trim() : '';
    const isImage = ALLOWED_IMAGE_MIMES.has(mimeType);
    const isVideo = ALLOWED_VIDEO_MIMES.has(mimeType);
    if (!isImage && !isVideo) {
      return jsonResponse({ error: 'Formato de mídia não suportado.' }, 400);
    }

    const sizeBytes = Number(body.sizeBytes || 0);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      return jsonResponse({ error: 'Tamanho de arquivo inválido.' }, 400);
    }
    if (sizeBytes > MAX_UPLOAD_BYTES) {
      return jsonResponse(
        { error: 'O arquivo excede o limite de 50 MB suportado pelo servidor.' },
        400
      );
    }

    if (isVideo) {
      const duration = Number(body.durationSeconds || 0);
      const maxSeconds = scope === 'stories' ? STORY_MAX_SECONDS : FEED_MAX_VIDEO_SECONDS;
      if (!Number.isFinite(duration) || duration <= 0) {
        return jsonResponse({ error: 'Duração do vídeo inválida.' }, 400);
      }
      if (duration > maxSeconds) {
        return jsonResponse(
          {
            error:
              scope === 'stories'
                ? 'O vídeo do status pode ter no máximo 15 segundos.'
                : 'O vídeo do feed pode ter no máximo 60 segundos.',
          },
          400
        );
      }
    }

    const serverFileId = crypto.randomUUID();
    const ext = extForMime(mimeType);
    const suffix = body.variant === 'thumb' ? '_thumb' : '';
    const storagePath = `${scope}/${caller.userId}/${serverFileId}${suffix}.${ext}`;

    const { data: signedData, error: signErr } = await supabaseClient.storage
      .from(VAQUEJADAS_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (signErr || !signedData?.signedUrl || !signedData?.token) {
      return jsonResponse(
        { error: 'Não foi possível preparar a URL assinada para envio.' },
        500
      );
    }

    const { data: pub } = supabaseClient.storage
      .from(VAQUEJADAS_BUCKET)
      .getPublicUrl(storagePath);

    return jsonResponse(
      {
        storagePath,
        signedUrl: signedData.signedUrl,
        token: signedData.token,
        publicUrl: pub.publicUrl,
      },
      200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno ao assinar upload.';
    return jsonResponse({ error: message }, 500);
  }
});
