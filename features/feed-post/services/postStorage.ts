import { supabase } from '../../../lib/supabase';
import { createLogger, MediaKind } from '../../../shared/media';

const logger = createLogger('postStorage');

export interface PostSignedUpload {
  storagePath: string;
  signedUrl: string;
  publicUrl: string;
}

export async function requestPostSignedUpload(params: {
  mimeType: string;
  sizeBytes: number;
  mediaType: MediaKind;
  durationSeconds?: number;
  variant?: 'main' | 'thumb';
}): Promise<PostSignedUpload> {
  const { data, error } = await supabase.functions.invoke('media-upload', {
    body: {
      action: 'sign',
      scope: 'post',
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      durationSeconds: params.durationSeconds ?? 0,
      variant: params.variant ?? 'main',
    },
  });

  if (error || !data?.signedUrl || !data?.storagePath) {
    logger.error('Falha ao obter URL assinada de post', error || data);
    throw new Error(
      (data as { error?: string } | null)?.error ||
        error?.message ||
        'Não foi possível iniciar o envio da publicação.'
    );
  }

  return {
    storagePath: String(data.storagePath),
    signedUrl: String(data.signedUrl),
    publicUrl: String(data.publicUrl),
  };
}

function putBlobXhr(
  signedUrl: string,
  blob: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const onAbort = () => {
      xhr.abort();
      reject(new Error('Publicação cancelada.'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Publicação cancelada.'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Falha ao enviar mídia (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Erro de conexão durante o envio. Tente novamente.'));
    };

    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    xhr.send(blob);
  });
}

export async function uploadPostBlobToSignedUrl(
  signedUrl: string,
  blob: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<void> {
  try {
    await putBlobXhr(signedUrl, blob, mimeType, onProgress, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    logger.warn('Tentando reenvio automático da mídia do post', err);
    await putBlobXhr(signedUrl, blob, mimeType, onProgress, signal);
  }
}

export async function abortPostStorageUploads(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await supabase.functions.invoke('media-upload', {
      body: { action: 'abort', paths },
    });
  } catch (err) {
    logger.warn('Erro ao limpar arquivos órfãos do post', err);
  }
}
