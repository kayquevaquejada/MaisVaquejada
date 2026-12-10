export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB

export interface CompressOptions {
  maxLongestSide?: number;
  quality?: number;
  maxFileSizeMB?: number;
}

export interface CompressedImageResult {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Redimensiona e comprime uma imagem mantendo a proporção pelo maior lado,
 * liberando recursos de memória ao concluir.
 */
export async function compressMediaImage(
  file: Blob,
  options: CompressOptions = {}
): Promise<CompressedImageResult> {
  const { maxLongestSide = 1920, quality = 0.8, maxFileSizeMB = 2.0 } = options;

  let objectUrl: string | null = null;
  let bitmap: ImageBitmap | null = null;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawSource = bitmap;
    } else {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada.'));
        el.src = objectUrl!;
      });
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawSource = img;
    }

    let targetWidth = sourceWidth;
    let targetHeight = sourceHeight;
    const longestSide = Math.max(sourceWidth, sourceHeight);

    if (longestSide > maxLongestSide && longestSide > 0) {
      const ratio = maxLongestSide / longestSide;
      targetWidth = Math.max(1, Math.round(sourceWidth * ratio));
      targetHeight = Math.max(1, Math.round(sourceHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Falha ao preparar canvas de compressão.');
    }

    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

    const maxBytes = maxFileSizeMB * 1024 * 1024;
    let currentQuality = quality;
    let outputBlob = await canvasToJpegBlob(canvas, currentQuality);

    while (outputBlob.size > maxBytes && currentQuality > 0.4) {
      currentQuality = Math.max(0.4, Number((currentQuality - 0.1).toFixed(2)));
      outputBlob = await canvasToJpegBlob(canvas, currentQuality);
    }

    return {
      blob: outputBlob,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Falha ao gerar arquivo JPEG comprimido.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

export async function readMediaUriAsBlob(uri: string): Promise<Blob> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`Não foi possível ler a mídia selecionada (status ${response.status}).`);
  }
  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error('O arquivo de mídia selecionado está vazio.');
  }
  return blob;
}

export function validateUploadBlob(blob: Blob): void {
  if (!blob || blob.size === 0) {
    throw new Error('Arquivo de imagem inválido ou vazio.');
  }
  if (blob.size > MAX_MEDIA_BYTES) {
    throw new Error('A imagem excede o limite máximo de 10 MB.');
  }
  if (blob.type && !blob.type.startsWith('image/') && !blob.type.startsWith('video/')) {
    throw new Error('Formato de arquivo não suportado. Envie uma imagem JPEG, PNG ou WebP.');
  }
}
