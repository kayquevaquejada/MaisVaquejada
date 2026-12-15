import { MAX_UPLOAD_BYTES } from '../../shared/media';

export const FEED_MAX_ITEMS = 10;
export const FEED_MAX_VIDEO_SECONDS = 60;
export const FEED_MAX_FILE_BYTES = MAX_UPLOAD_BYTES;
export const FEED_MAX_IMAGE_SIDE_PX = 1440;
export const FEED_MAX_CAPTION_CHARS = 2200;

export const FEED_VIDEO_TOO_LONG_MSG =
  'Cada vídeo da publicação pode ter no máximo 60 segundos.';
export const FEED_MAX_ITEMS_MSG =
  'Você pode selecionar no máximo 10 mídias por publicação.';
