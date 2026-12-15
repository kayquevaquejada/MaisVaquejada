import { MAX_UPLOAD_BYTES } from '../../shared/media';

export const STORY_MAX_SECONDS = 15;
export const STORY_TTL_HOURS = 24;
export const STORY_TTL_MS = STORY_TTL_HOURS * 60 * 60 * 1000;
export const MAX_STORIES_PER_USER = 5;
export const STORY_MAX_FILE_BYTES = MAX_UPLOAD_BYTES;
export const STORY_MAX_IMAGE_SIDE_PX = 1920;
export const STORY_CAMERA_BITRATE_BPS = 2_500_000;
export const STORY_IMAGE_DURATION_MS = STORY_MAX_SECONDS * 1000;

export const STORY_VIDEO_TOO_LONG_MSG =
  'O vídeo do status pode ter no máximo 15 segundos.';
