import {
  EditedMediaResult,
  processAndBurnPhoto,
  validateOverlaysPayload,
  validateSizeBytes,
} from '../../../shared/media';
import { STORY_MAX_FILE_BYTES, STORY_MAX_IMAGE_SIDE_PX, STORY_MAX_SECONDS } from '../constants';

export async function prepareStoryMediaForUpload(
  edited: EditedMediaResult
): Promise<EditedMediaResult> {
  validateOverlaysPayload(edited.overlays);

  if (edited.mediaType === 'video') {
    validateSizeBytes(edited.blob.size, STORY_MAX_FILE_BYTES);
    return {
      ...edited,
      durationSeconds: Math.min(STORY_MAX_SECONDS, Math.max(0.5, edited.durationSeconds)),
    };
  }

  // Se já veio processada do MediaEditor em JPEG dentro do limite, reaproveita sem reencodar duas vezes
  if (edited.blob.type === 'image/jpeg' && edited.blob.size <= STORY_MAX_FILE_BYTES) {
    return edited;
  }

  const recompressed = await processAndBurnPhoto({
    sourceBlob: edited.blob,
    aspectRatio: '9:16',
    maxLongEdgePx: STORY_MAX_IMAGE_SIDE_PX,
    quality: 0.84,
    filterId: edited.filterId,
    overlays: edited.overlays,
  });

  validateSizeBytes(recompressed.blob.size, STORY_MAX_FILE_BYTES);

  const previewUrl = URL.createObjectURL(recompressed.blob);
  return {
    ...edited,
    blob: recompressed.blob,
    previewUrl,
    width: recompressed.width,
    height: recompressed.height,
    durationSeconds: STORY_MAX_SECONDS,
  };
}
