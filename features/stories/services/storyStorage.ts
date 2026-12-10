import { supabase } from '../../../lib/supabase';
import { compressMediaImage, validateUploadBlob } from '../../../shared/media';

const BUCKET_NAME = 'vaquejadas';

export interface UploadedStoryAsset {
  storyId: string;
  storagePath: string;
  publicUrl: string;
}

function createStoryUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function uploadStoryMedia(
  userId: string,
  rawBlob: Blob,
  mediaType: 'image' | 'video',
  options?: {
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedStoryAsset> {
  const onProgress = options?.onProgress;
  const signal = options?.signal;

  if (signal?.aborted) {
    throw new Error('Publicação cancelada.');
  }

  onProgress?.(15);

  let uploadBlob: Blob = rawBlob;
  let ext = 'jpg';
  let contentType = 'image/jpeg';

  if (mediaType === 'image') {
    const compressed = await compressMediaImage(rawBlob, {
      maxLongestSide: 1920,
      quality: 0.8,
      maxFileSizeMB: 2.0,
    });
    uploadBlob = compressed.blob;
  } else {
    ext = 'mp4';
    contentType = rawBlob.type || 'video/mp4';
  }

  if (signal?.aborted) {
    throw new Error('Publicação cancelada.');
  }

  validateUploadBlob(uploadBlob);
  onProgress?.(45);

  const storyId = createStoryUuid();
  const storagePath = `stories/${userId}/${storyId}.${ext}`;
  const arrayBuffer = await uploadBlob.arrayBuffer();

  if (signal?.aborted) {
    throw new Error('Publicação cancelada.');
  }

  onProgress?.(65);

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, arrayBuffer, {
      cacheControl: '3600',
      upsert: false,
      contentType,
    });

  if (uploadError) {
    console.error('[storyStorage] Erro no upload para Storage:', uploadError);
    throw new Error('Falha ao enviar mídia do Story. Verifique sua conexão e tente novamente.');
  }

  if (signal?.aborted) {
    await removeStoryStorageObject(storagePath);
    throw new Error('Publicação cancelada.');
  }

  const { data: urlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
  if (!urlData?.publicUrl) {
    await removeStoryStorageObject(storagePath);
    throw new Error('Não foi possível gerar a URL pública do Story.');
  }

  onProgress?.(85);

  return {
    storyId,
    storagePath,
    publicUrl: urlData.publicUrl,
  };
}

export async function removeStoryStorageObject(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
  } catch (err) {
    console.warn('[storyStorage] Falha ao remover arquivo órfão:', storagePath, err);
  }
}

export function extractStoryStoragePath(publicUrl?: string): string | null {
  if (!publicUrl || !publicUrl.includes(`/storage/v1/object/public/${BUCKET_NAME}/`)) {
    return null;
  }
  const part = publicUrl.split(`/${BUCKET_NAME}/`)[1];
  return part ? part.split('?')[0] : null;
}
