import { MediaFilterDefinition, MediaFilterId } from './types';

export const MB_BYTES = 1024 * 1024;
export const MAX_UPLOAD_BYTES = 50 * MB_BYTES; // Teto do plano Free do Supabase
export const MAX_METADATA_JSON_BYTES = 32 * 1024;
export const MAX_TEXT_LAYERS = 10;
export const MAX_TEXT_CHARS = 150;
export const MIN_TOUCH_TARGET_PX = 44;

export const SAFE_TEXT_BOUNDS = {
  minX: 0.12,
  maxX: 0.88,
  minY: 0.18,
  maxY: 0.80,
} as const;

export const ACCEPTED_IMAGE_MIMES: ReadonlyArray<string> = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export const ACCEPTED_VIDEO_MIMES: ReadonlyArray<string> = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
];

export const MEDIA_FILTERS: ReadonlyArray<MediaFilterDefinition> = [
  { id: 'normal', name: 'Normal', cssFilter: 'none' },
  {
    id: 'vivido',
    name: 'Vívido',
    cssFilter: 'saturate(1.38) contrast(1.08) brightness(1.03)',
  },
  {
    id: 'pb',
    name: 'P&B',
    cssFilter: 'grayscale(1) contrast(1.18)',
  },
  {
    id: 'sepia',
    name: 'Sépia',
    cssFilter: 'sepia(0.68) contrast(1.06) brightness(0.98)',
  },
  {
    id: 'quente',
    name: 'Quente',
    cssFilter: 'sepia(0.24) saturate(1.26) brightness(1.04)',
  },
  {
    id: 'frio',
    name: 'Frio',
    cssFilter: 'hue-rotate(190deg) saturate(0.85) brightness(1.02)',
  },
  {
    id: 'contraste',
    name: 'Contraste',
    cssFilter: 'contrast(1.32) saturate(1.12)',
  },
];

export function getFilterCss(filterId: MediaFilterId): string {
  return MEDIA_FILTERS.find((item) => item.id === filterId)?.cssFilter || 'none';
}

export const EDITOR_TEXT_PALETTE: ReadonlyArray<string> = [
  '#FFFFFF',
  '#ECA413',
  '#0F0A05',
  '#F59E0B',
  '#EF4444',
  '#22C55E',
  '#38BDF8',
  '#EC4899',
];

export const HAPTIC_PATTERNS = {
  shutter: 20,
  recordStart: 35,
  recordStop: [25, 40, 25] as number[],
  publish: 30,
};

export function triggerHaptic(kind: keyof typeof HAPTIC_PATTERNS): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[kind]);
    }
  } catch {
    // Dispositivo sem suporte a vibração
  }
}
