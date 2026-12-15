import {
  ACCEPTED_IMAGE_MIMES,
  ACCEPTED_VIDEO_MIMES,
  MAX_METADATA_JSON_BYTES,
  MAX_UPLOAD_BYTES,
} from './constants';
import { MediaKind, MediaOverlayLayer } from './types';

export interface ValidatedMediaMeta {
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSeconds: number;
}

export function detectClientMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video/webm';
  }
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'heic' || brand === 'heix' || brand === 'mif1') return 'image/heic';
    if (brand === 'qt  ') return 'video/quicktime';
    return 'video/mp4';
  }
  return null;
}

export async function readBlobHeaderBytes(blob: Blob, count = 32): Promise<Uint8Array> {
  const slice = blob.slice(0, count);
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}

export function inferMediaKind(mimeType: string, fileName?: string): MediaKind | null {
  const mime = mimeType.toLowerCase().trim();
  if (ACCEPTED_IMAGE_MIMES.includes(mime) || mime.startsWith('image/')) return 'image';
  if (ACCEPTED_VIDEO_MIMES.includes(mime) || mime.startsWith('video/')) return 'video';
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  if (['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)) return 'image';
  if (['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return 'video';
  return null;
}

export function validateSizeBytes(sizeBytes: number, maxBytes = MAX_UPLOAD_BYTES): void {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new Error('O arquivo selecionado está vazio ou corrompido.');
  }
  if (sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`O arquivo excede o limite de ${maxMb} MB. Escolha uma mídia menor.`);
  }
}

export function validateOverlaysPayload(overlays: MediaOverlayLayer[]): void {
  const serialized = JSON.stringify(overlays);
  const bytes = new TextEncoder().encode(serialized).byteLength;
  if (bytes > MAX_METADATA_JSON_BYTES) {
    throw new Error('Existem muitos textos/camadas nesta mídia. Remova alguns itens.');
  }
}

export function readVideoMetadataFromUrl(
  objectUrl: string
): Promise<{ width: number; height: number; durationSeconds: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Não foi possível ler os dados do vídeo. O arquivo pode estar corrompido.'));
    }, 10000);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      const duration = Number(video.duration);
      const width = video.videoWidth || 1080;
      const height = video.videoHeight || 1920;
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Vídeo inválido ou sem trilha reproduzível.'));
        return;
      }
      resolve({ width, height, durationSeconds: duration });
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Formato de vídeo não suportado ou arquivo corrompido.'));
    };

    video.src = objectUrl;
  });
}

export function readImageDimensionsFromUrl(
  objectUrl: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      reject(new Error('Tempo esgotado ao carregar a imagem.'));
    }, 10000);

    img.onload = () => {
      window.clearTimeout(timer);
      const width = img.naturalWidth || 1080;
      const height = img.naturalHeight || 1080;
      resolve({ width, height });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Não foi possível abrir a imagem. Formato inválido ou corrompido.'));
    };
    img.src = objectUrl;
  });
}
