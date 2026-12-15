import { supabase } from '../../../lib/supabase';
import { createLogger, MediaKind } from '../../../shared/media';

const logger = createLogger('storyStorage');

export interface SignedUploadTarget {
  storagePath: string;
  signedUrl: string;
  publicUrl: string;
}

export async function requestStorySignedUpload(params: {
  mimeType: string;
  sizeBytes: number;
  mediaType: MediaKind;
  durationSeconds: number;
}): Promise<SignedUploadTarget> {
  const { data, error } = await supabase.functions.invoke('media-upload', {
    body: {
      action: 'sign',
      scope: 'story',
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      durationSeconds: params.durationSeconds,
    },
  });

  if (error || !data?.signedUrl || !data?.storagePath) {
    logger.error('Falha ao obter URL assinada do Story', error || data);
    throw new Error(
      (data as { error?: string } | null)?.error ||
        error?.message ||
        'Não foi possível iniciar o envio do status.'
    );
  }

  return {
    storagePath: String(data.storagePath),
    signedUrl: String(data.signedUrl),
    publicUrl: String(data.publicUrl),
  };
}

function uploadWithXhr(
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
      reject(new Error('Envio cancelado pelo usuário.'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Envio cancelado pelo usuário.'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 92));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(94);
        resolve();
      } else {
        reject(new Error(`Falha ao enviar arquivo (código ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Conexão perdida durante o envio. Tente novamente.'));
    };

    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    xhr.send(blob);
  });
}

export async function uploadBlobToSignedUrl(
  signedUrl: string,
  blob: Blob,
  mimeType: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<void> {
  try {
    await uploadWithXhr(signedUrl, blob, mimeType, onProgress, signal);
  } catch (firstErr) {
    if (signal?.aborted) throw firstErr;
    // Retentativa automática única em queda momentânea de rede
    logger.warn('Tentando reenvio automático após erro de upload', firstErr);
    await uploadWithXhr(signedUrl, blob, mimeType, onProgress, signal);
  }
}

export async function abortStoryStorageUpload(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await supabase.functions.invoke('media-upload', {
      body: { action: 'abort', paths },
    });
  } catch (err) {
    logger.warn('Não foi possível limpar arquivo órfão do Story', err);
  }
}
