import { useState, useEffect } from 'react';
import { EDITOR_FILTERS } from '../config/filters.config';
import { decodeCleanImage } from '../services/exifService';
import { renderFilterThumbnailDataUrl } from '../services/filterEngine';

export function useFilters(imageUri: string, sourceBlob?: Blob) {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [generatingThumbs, setGeneratingThumbs] = useState(false);

  useEffect(() => {
    if (!imageUri) return;
    let cancelled = false;

    const buildThumbs = async () => {
      setGeneratingThumbs(true);
      try {
        const decoded = await decodeCleanImage(imageUri, sourceBlob);
        try {
          if (cancelled) return;
          const size = 96;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const scale = Math.max(size / decoded.width, size / decoded.height);
          const drawW = decoded.width * scale;
          const drawH = decoded.height * scale;
          ctx.drawImage(
            decoded.bitmap,
            (size - drawW) / 2,
            (size - drawH) / 2,
            drawW,
            drawH
          );

          const map: Record<string, string> = {};
          for (const preset of EDITOR_FILTERS) {
            if (cancelled) return;
            map[preset.id] = renderFilterThumbnailDataUrl(canvas, preset.id);
          }

          if (!cancelled) {
            setThumbnails(map);
          }
        } finally {
          decoded.cleanup();
        }
      } catch (err) {
        console.warn('[useFilters] Falha ao gerar miniaturas de filtros:', err);
      } finally {
        if (!cancelled) setGeneratingThumbs(false);
      }
    };

    buildThumbs();
    return () => {
      cancelled = true;
    };
  }, [imageUri, sourceBlob]);

  return {
    filters: EDITOR_FILTERS,
    thumbnails,
    generatingThumbs,
  };
}
