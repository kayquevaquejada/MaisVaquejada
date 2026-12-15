export type MediaKind = 'image' | 'video';

export type MediaFilterId =
  | 'normal'
  | 'vivido'
  | 'pb'
  | 'sepia'
  | 'quente'
  | 'frio'
  | 'contraste';

export type CropAspectRatio = '1:1' | '4:5' | '9:16' | 'original';

export type TextAlignment = 'left' | 'center' | 'right';

export interface TextOverlayLayer {
  id: string;
  kind: 'text';
  text: string;
  color: string;
  backgroundStyle: 'none' | 'translucent' | 'solid';
  fontSizePx: number;
  align: TextAlignment;
  x: number; // Coordenada relativa normalizada (0..1)
  y: number; // Coordenada relativa normalizada (0..1)
  scale: number;
  rotationDeg: number;
}

export interface LocationOverlayLayer {
  id: string;
  kind: 'location';
  label: string;
  city?: string;
  state?: string;
  latitude: number | null;
  longitude: number | null;
  x: number;
  y: number;
  scale: number;
}

export type MediaOverlayLayer = TextOverlayLayer | LocationOverlayLayer;

export interface SelectedLocation {
  label: string;
  city?: string;
  state?: string;
  latitude: number | null;
  longitude: number | null;
}

export interface MediaFilterDefinition {
  id: MediaFilterId;
  name: string;
  cssFilter: string;
}

export type MediaPermissionKind = 'camera' | 'microphone' | 'photos' | 'location';

export type MediaPermissionStatus =
  | 'undecided'
  | 'granted'
  | 'limited'
  | 'denied'
  | 'restricted';

export interface EditedMediaResult {
  blob: Blob;
  previewUrl: string;
  mediaType: MediaKind;
  width: number;
  height: number;
  durationSeconds: number;
  aspectRatio: CropAspectRatio;
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
  location: SelectedLocation | null;
}
