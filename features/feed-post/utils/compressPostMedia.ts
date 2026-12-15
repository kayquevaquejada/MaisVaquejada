import {
  generateVideoThumbnailBlob,
  processAndBurnPhoto,
  validateOverlaysPayload,
  validateSizeBytes,
} from '../../../shared/media';
import { FEED_MAX_FILE_BYTES, FEED_MAX_IMAGE_SIDE_PX } from '../constants';
import { FeedMediaDraft, PreparedFeedMedia } from '../types/post.types';

export async function prepareFeedDraftItems(
  drafts: FeedMediaDraft[]
): Promise<PreparedFeedMedia[]> {
  const prepared: PreparedFeedMedia[] = [];

  for (let i = 0; i < drafts.length; i++) {
    const item = drafts[i];
    validateOverlaysPayload(item.overlays);

    if (item.mediaType === 'video') {
      validateSizeBytes(item.sourceBlob.size, FEED_MAX_FILE_BYTES);
      let thumb: Blob | null = null;
      try {
        thumb = await generateVideoThumbnailBlob(item.sourcePreviewUrl);
      } catch {
        thumb = null;
      }

      prepared.push({
        blob: item.sourceBlob,
        thumbnailBlob: thumb,
        mediaType: 'video',
        aspectRatio: item.aspectRatio,
        width: item.width,
        height: item.height,
        durationSeconds: item.durationSeconds,
        order: i,
        filterId: item.filterId,
        overlays: item.overlays,
      });
      continue;
    }

    if (item.editedBlob && item.editedBlob.type === 'image/jpeg' && item.editedBlob.size <= FEED_MAX_FILE_BYTES) {
      prepared.push({
        blob: item.editedBlob,
        thumbnailBlob: null,
        mediaType: 'image',
        aspectRatio: item.aspectRatio,
        width: item.width,
        height: item.height,
        durationSeconds: 0,
        order: i,
        filterId: 'normal',
        overlays: [],
      });
      continue;
    }

    const processed = await processAndBurnPhoto({
      sourceBlob: item.sourceBlob,
      aspectRatio: item.aspectRatio,
      maxLongEdgePx: FEED_MAX_IMAGE_SIDE_PX,
      quality: 0.85,
      filterId: item.filterId,
      overlays: item.overlays,
    });
    validateSizeBytes(processed.blob.size, FEED_MAX_FILE_BYTES);

    prepared.push({
      blob: processed.blob,
      thumbnailBlob: null,
      mediaType: 'image',
      aspectRatio: item.aspectRatio,
      width: processed.width,
      height: processed.height,
      durationSeconds: 0,
      order: i,
      filterId: 'normal',
      overlays: [],
    });
  }

  return prepared;
}
