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
  STORY_MAX_FILE_BYTES,
  STORY_MAX_SECONDS,
  STORY_VIDEO_TOO_LONG_MSG,
} from '../constants';

export interface StoryValidationResult {
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSeconds: number;
}

export function validateStoryDuration(mediaType: MediaKind, durationSeconds: number): void {
  if (mediaType !== 'video') return;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error('Vídeo do status inválido ou sem duração detectável.');
  }
  if (durationSeconds > STORY_MAX_SECONDS) {
    throw new Error(STORY_VIDEO_TOO_LONG_MSG);
  }
}

export async function validateStoryMediaFile(
  file: Blob,
  fileName?: string
): Promise<StoryValidationResult> {
  validateSizeBytes(file.size, STORY_MAX_FILE_BYTES);

  const headerBytes = await readBlobHeaderBytes(file, 32);
  const magicMime = detectClientMimeFromBytes(headerBytes);
  const declaredMime = file.type || magicMime || '';
  const kind = inferMediaKind(declaredMime, fileName);
  if (!kind) {
    throw new Error('Formato não suportado para Status. Use foto ou vídeo MP4/MOV/WebM.');
  }

  const effectiveMime =
    magicMime && (magicMime.startsWith('image/') || magicMime.startsWith('video/'))
      ? magicMime
      : declaredMime || (kind === 'video' ? 'video/mp4' : 'image/jpeg');

  const objectUrl = URL.createObjectURL(file);
  try {
    if (kind === 'video') {
      const meta = await readVideoMetadataFromUrl(objectUrl);
      validateStoryDuration('video', meta.durationSeconds);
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
      durationSeconds: STORY_MAX_SECONDS,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
