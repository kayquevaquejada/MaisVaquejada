import { supabase } from '../../../lib/supabase';
import { compressMediaImage, validateUploadBlob } from '../../../shared/media';

const BUCKET_NAME = 'vaquejadas';

export interface UploadedPostAsset {
  postId: string;
  storagePath: string;
  publicUrl: string;
}

function createPostUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function uploadPostMedia(
  userId: string,
  rawBlob: Blob,
  mediaType: 'image' | 'video',
  options?: {
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedPostAsset> {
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
      maxLongestSide: 1440,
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

  const postId = createPostUuid();
  const storagePath = `posts/${userId}/${postId}.${ext}`;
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
    console.error('[postStorage] Erro no upload da postagem:', uploadError);
    throw new Error('Falha ao enviar a foto para o servidor. Tente novamente.');
  }

  if (signal?.aborted) {
    await removePostStorageObject(storagePath);
    throw new Error('Publicação cancelada.');
  }

  const { data: urlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
  if (!urlData?.publicUrl) {
    await removePostStorageObject(storagePath);
    throw new Error('Falha ao gerar URL pública da publicação.');
  }

  onProgress?.(85);

  return {
    postId,
    storagePath,
    publicUrl: urlData.publicUrl,
  };
}

export async function removePostStorageObject(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
  } catch (err) {
    console.warn('[postStorage] Falha ao limpar arquivo órfão:', storagePath, err);
  }
}
