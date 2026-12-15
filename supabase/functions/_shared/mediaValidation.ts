import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.0';

export const VAQUEJADAS_BUCKET = 'vaquejadas';
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB (limite do plano Supabase Free)
export const STORY_MAX_SECONDS = 15;
export const FEED_MAX_VIDEO_SECONDS = 60;
export const FEED_MAX_ITEMS = 10;
export const MAX_CAPTION_CHARS = 2200;
export const MAX_METADATA_JSON_BYTES = 32 * 1024;

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
export const ALLOWED_FILTERS = new Set([
  'normal',
  'vivido',
  'pb',
  'sepia',
  'quente',
  'frio',
  'contraste',
]);

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

export function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function createServiceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );
}

export async function verifyAuthenticatedUser(
  req: Request,
  supabaseClient: ReturnType<typeof createServiceClient>
): Promise<{ userId: string; role: string } | Response> {
  const authHeader = req.headers.get('Authorization') || '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return jsonResponse({ error: 'Sessão expirada. Faça login novamente.' }, 401);
  }

  const { data: authData, error: authErr } = await supabaseClient.auth.getUser(jwt);
  if (authErr || !authData?.user?.id) {
    return jsonResponse({ error: 'Token inválido ou expirado.' }, 401);
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('id, role, is_blocked')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (profile?.is_blocked) {
    return jsonResponse({ error: 'Conta suspensa para publicações.' }, 403);
  }

  return { userId: authData.user.id, role: profile?.role || 'USER' };
}

/**
 * Detecta MIME real inspecionando os magic bytes do cabeçalho do arquivo.
 * Nunca confia na extensão nem no Content-Type enviado pelo cliente.
 */
export function detectMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // WebM / EBML: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video/webm';
  }

  // ISO Base Media (MP4 / QuickTime MOV): 'ftyp' nos bytes 4..7
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'qt  ') {
      return 'video/quicktime';
    }
    return 'video/mp4';
  }

  return null;
}

export function extForMime(mime: string): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'video/mp4':
      return 'mp4';
    case 'video/quicktime':
      return 'mov';
    case 'video/webm':
      return 'webm';
    default:
      return 'bin';
  }
}

export function extractStoragePathFromUrl(publicUrl?: string | null): string | null {
  if (!publicUrl || typeof publicUrl !== 'string') return null;
  const marker = `/object/public/${VAQUEJADAS_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const raw = publicUrl.slice(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function inspectUploadedObjectHeader(
  supabaseClient: ReturnType<typeof createServiceClient>,
  storagePath: string
): Promise<{ ok: true; detectedMime: string; sizeBytes: number } | { ok: false; reason: string }> {
  const folder = storagePath.slice(0, storagePath.lastIndexOf('/'));
  const fileName = storagePath.slice(storagePath.lastIndexOf('/') + 1);

  const { data: listed, error: listErr } = await supabaseClient.storage
    .from(VAQUEJADAS_BUCKET)
    .list(folder, { search: fileName, limit: 5 });

  if (listErr) {
    return { ok: false, reason: 'Falha ao localizar arquivo enviado no Storage.' };
  }

  const found = (listed || []).find((entry) => entry.name === fileName);
  if (!found) {
    return { ok: false, reason: 'Arquivo não encontrado no Storage.' };
  }

  const sizeBytes = Number(found.metadata?.size || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, reason: 'Arquivo vazio ou corrompido.' };
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: 'Arquivo excede o limite máximo de 50 MB.' };
  }

  const { data: signed, error: signErr } = await supabaseClient.storage
    .from(VAQUEJADAS_BUCKET)
    .createSignedUrl(storagePath, 60);

  if (signErr || !signed?.signedUrl) {
    return { ok: false, reason: 'Não foi possível validar o cabeçalho da mídia.' };
  }

  const rangeRes = await fetch(signed.signedUrl, {
    headers: { Range: 'bytes=0-63' },
  });
  if (!rangeRes.ok && rangeRes.status !== 206) {
    return { ok: false, reason: 'Não foi possível ler os bytes iniciais da mídia.' };
  }

  const buf = new Uint8Array(await rangeRes.arrayBuffer());
  const detectedMime = detectMimeFromMagicBytes(buf);
  if (!detectedMime) {
    return { ok: false, reason: 'Formato de arquivo não suportado ou corrompido.' };
  }

  return { ok: true, detectedMime, sizeBytes };
}

export interface StorageRemovalResult {
  removedPaths: string[];
  failedPaths: string[];
  removed: number;
  failed: number;
}

export async function removeStoragePathsSafely(
  supabaseClient: ReturnType<typeof createServiceClient>,
  paths: Array<string | null | undefined>
): Promise<StorageRemovalResult> {
  const cleanPaths = Array.from(
    new Set(paths.filter((p): p is string => typeof p === 'string' && p.trim().length > 0))
  );
  if (cleanPaths.length === 0) {
    return { removedPaths: [], failedPaths: [], removed: 0, failed: 0 };
  }

  const removedPaths: string[] = [];
  const failedPaths: string[] = [];
  const batchSize = 50;

  for (let i = 0; i < cleanPaths.length; i += batchSize) {
    const chunk = cleanPaths.slice(i, i + batchSize);
    const { error } = await supabaseClient.storage.from(VAQUEJADAS_BUCKET).remove(chunk);

    if (!error) {
      // Quando o arquivo já não existe no Storage, remove() retorna sem erro → idempotente
      removedPaths.push(...chunk);
      continue;
    }

    // Se o lote falhar, tenta item a item para isolar exatamente quais paths falharam
    for (const singlePath of chunk) {
      const { error: singleErr } = await supabaseClient.storage
        .from(VAQUEJADAS_BUCKET)
        .remove([singlePath]);
      if (singleErr) {
        failedPaths.push(singlePath);
      } else {
        removedPaths.push(singlePath);
      }
    }
  }

  return {
    removedPaths,
    failedPaths,
    removed: removedPaths.length,
    failed: failedPaths.length,
  };
}
