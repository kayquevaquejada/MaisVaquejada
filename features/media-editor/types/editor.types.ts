export type EditorMode = 'story' | 'feed';
export type FeedCropAspect = '1:1' | '4:5';
export type EditorTool = 'none' | 'filters' | 'text' | 'location' | 'crop';
export type TextAlignMode = 'left' | 'center' | 'right';
export type TextBackgroundStyle = 'none' | 'translucent' | 'solid';

export interface FilterParameters {
  brightness: number; // -0.5 .. +0.5 (0 = neutro)
  contrast: number;   // -0.5 .. +0.5 (0 = neutro)
  saturation: number; // -1.0 .. +1.0 (0 = neutro, -1 = P&B)
  warmth: number;     // -0.5 .. +0.5 (+ = quente/âmbar, - = frio/azul)
  sepia: number;      // 0 .. 1
  fade: number;       // 0 .. 0.4 (eleva pretos para efeito desbotado)
  vignette: number;   // 0 .. 0.7
  grain: number;      // 0 .. 0.25
  shadowBlue?: number;
  highlightWarm?: number;
}

export interface FilterPreset {
  id: string;
  name: string;
  params: FilterParameters;
}

export interface FontOption {
  id: string;
  label: string;
  fontFamily: string;
  weight: string;
  letterSpacing?: string;
}

export interface TextLayer {
  id: string;
  text: string;
  fontId: string;
  color: string;
  align: TextAlignMode;
  bgStyle: TextBackgroundStyle;
  /** Coordenada X relativa ao quadro (0..1, centro da caixa) */
  x: number;
  /** Coordenada Y relativa ao quadro (0..1, centro da caixa) */
  y: number;
  /** Fator de escala (1 = padrão; multiplicado pelo tamanho base proporcional ao quadro) */
  scale: number;
  /** Rotação em graus (-180..180) */
  rotation: number;
  /** Multiplicador opcional do slider de tamanho (0.6..2.2) */
  fontSizeFactor: number;
  zIndex: number;
}

export interface LocationPlace {
  id: string;
  name: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  source: 'vaquejada_park' | 'osm_nominatim' | 'manual';
  distanceKm?: number;
}

export interface LocationTag {
  id: string;
  label: string;
  name: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  /** Coordenada X relativa ao quadro (0..1) */
  x: number;
  /** Coordenada Y relativa ao quadro (0..1) */
  y: number;
  scale: number;
  rotation: number;
}

export interface EditorCropState {
  aspect: FeedCropAspect;
  zoom: number;
  offsetX: number; // relativo (-0.5..0.5)
  offsetY: number; // relativo (-0.5..0.5)
}

export interface EditorSnapshot {
  filterId: string;
  filterIntensity: number;
  textLayers: TextLayer[];
  locationTag: LocationTag | null;
  crop: EditorCropState;
}

export interface EditorInput {
  imageUri: string;
  blob?: Blob;
  mode: EditorMode;
}

export interface EditorResult {
  finalImageUri: string;
  finalBlob: Blob;
  width: number;
  height: number;
  mode: EditorMode;
  cropAspect: FeedCropAspect | '9:16';
  filterId: string;
  filterIntensity: number;
  location: LocationTag | null;
  textLayers: TextLayer[];
  metadata: {
    filterId: string;
    filterIntensity: number;
    cropAspect: FeedCropAspect | '9:16';
    textLayers: TextLayer[];
    location: LocationTag | null;
    renderedAt: string;
  };
}
