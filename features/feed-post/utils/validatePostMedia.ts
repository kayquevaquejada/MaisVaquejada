import {
  detectClientMimeFromBytes,
  inferMediaKind,
  MediaKind,
  readBlobHeaderBytes,
  readImageDimensionsFromUrl,
  readVideoMetadataFromUrl,
  validateSizeBytes,
} from '../../../shared/media';
import {
  FEED_MAX_FILE_BYTES,
  FEED_MAX_ITEMS,
  FEED_MAX_ITEMS_MSG,
  FEED_MAX_VIDEO_SECONDS,
  FEED_VIDEO_TOO_LONG_MSG,
} from '../constants';

export interface ValidatedFeedMediaMeta {
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSeconds: number;
}

export function validateFeedSelectionCount(count: number): void {
  if (count <= 0) {
    throw new Error('Selecione ao menos 1 foto ou vídeo para publicar.');
  }
  if (count > FEED_MAX_ITEMS) {
    throw new Error(FEED_MAX_ITEMS_MSG);
  }
}

export function validateFeedVideoDuration(durationSeconds: number): void {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error('Vídeo inválido ou corrompido.');
  }
  if (durationSeconds > FEED_MAX_VIDEO_SECONDS) {
    throw new Error(FEED_VIDEO_TOO_LONG_MSG);
  }
}

export async function validateFeedMediaFile(
  file: Blob,
  fileName?: string
): Promise<ValidatedFeedMediaMeta> {
  validateSizeBytes(file.size, FEED_MAX_FILE_BYTES);

  const headerBytes = await readBlobHeaderBytes(file, 32);
  const magicMime = detectClientMimeFromBytes(headerBytes);
  const declaredMime = file.type || magicMime || '';
  const kind = inferMediaKind(declaredMime, fileName);
  if (!kind) {
    throw new Error('Formato não suportado. Use imagem (JPG/PNG/WebP/HEIC) ou vídeo MP4/MOV.');
  }

  const effectiveMime =
    magicMime && (magicMime.startsWith('image/') || magicMime.startsWith('video/'))
      ? magicMime
      : declaredMime || (kind === 'video' ? 'video/mp4' : 'image/jpeg');

  const objectUrl = URL.createObjectURL(file);
  try {
    if (kind === 'video') {
      const meta = await readVideoMetadataFromUrl(objectUrl);
      validateFeedVideoDuration(meta.durationSeconds);
      return {
        kind: 'video',
        mimeType: effectiveMime,
        sizeBytes: file.size,
        width: meta.width,
        height: meta.height,
        durationSeconds: Number(meta.durationSeconds.toFixed(2)),
      };
    }

    const dims = await readImageDimensionsFromUrl(objectUrl);
    return {
      kind: 'image',
      mimeType: effectiveMime,
      sizeBytes: file.size,
      width: dims.width,
      height: dims.height,
      durationSeconds: 0,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
