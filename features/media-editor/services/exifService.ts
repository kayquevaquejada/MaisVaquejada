export interface DecodedCleanImage {
  bitmap: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}

/**
 * Decodifica uma imagem (Blob ou URI) e prepara desenho limpo em Canvas,
 * garantindo que nenhum metadado EXIF (como GPS da câmera) sobreviva no arquivo final.
 */
export async function decodeCleanImage(
  imageUri: string,
  sourceBlob?: Blob
): Promise<DecodedCleanImage> {
  let blob = sourceBlob;
  if (!blob) {
    const response = await fetch(imageUri);
    if (!response.ok) {
      throw new Error(`Não foi possível carregar a imagem para edição (status ${response.status}).`);
    }
    blob = await response.blob();
  }

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return {
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => {
        if (typeof bitmap.close === 'function') bitmap.close();
      },
    };
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao decodificar imagem no editor.'));
      el.src = objectUrl;
    });
    return {
      bitmap: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Re-encoda um canvas em JPEG limpo (sem EXIF/GPS).
 */
export async function exportCanvasWithoutExif(
  canvas: HTMLCanvasElement,
  quality: number = 0.85
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Não foi possível gerar a imagem final.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}
