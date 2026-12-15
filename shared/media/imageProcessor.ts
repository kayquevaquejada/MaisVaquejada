import { getFilterCss } from './constants';
import {
  CropAspectRatio,
  LocationOverlayLayer,
  MediaFilterId,
  MediaOverlayLayer,
  TextOverlayLayer,
} from './types';

export interface ProcessPhotoOptions {
  sourceBlob: Blob;
  aspectRatio: CropAspectRatio;
  maxLongEdgePx: number;
  quality?: number;
  cropZoom?: number;
  cropOffsetX?: number; // -1..1 relativo
  cropOffsetY?: number; // -1..1 relativo
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
}

export interface ProcessedPhotoOutput {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Lê orientação EXIF básica (tags 1..8) de JPEGs caso createImageBitmap não normalize.
 */
async function readJpegExifOrientation(blob: Blob): Promise<number> {
  try {
    const slice = blob.slice(0, 65536);
    const view = new DataView(await slice.arrayBuffer());
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return 1;

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        if (view.getUint32(offset + 2, false) !== 0x45786966) return 1;
        const tiffOffset = offset + 8;
        const little = view.getUint16(tiffOffset, false) === 0x4949;
        const ifdOffset = tiffOffset + view.getUint32(tiffOffset + 4, little);
        const entries = view.getUint16(ifdOffset, little);
        for (let i = 0; i < entries; i++) {
          const entryOffset = ifdOffset + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          if (view.getUint16(entryOffset, little) === 0x0112) {
            return view.getUint16(entryOffset + 8, little);
          }
        }
        return 1;
      }
      if ((marker & 0xff00) !== 0xff00) break;
      offset += view.getUint16(offset, false);
    }
  } catch {
    return 1;
  }
  return 1;
}

async function decodeNormalizedImage(
  blob: Blob
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  // Navegadores modernos respeitam EXIF em createImageBitmap({ imageOrientation: 'from-image' })
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexto Canvas 2D indisponível.');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return { canvas, width: canvas.width, height: canvas.height };
    } catch {
      // Fallback para HTMLImageElement + correção EXIF manual
    }
  }

  const orientation = await readJpegExifOrientation(blob);
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao decodificar imagem.'));
      el.src = url;
    });

    const swap = orientation >= 5 && orientation <= 8;
    const width = swap ? img.naturalHeight : img.naturalWidth;
    const height = swap ? img.naturalWidth : img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto Canvas 2D indisponível.');

    ctx.save();
    switch (orientation) {
      case 2:
        ctx.transform(-1, 0, 0, 1, width, 0);
        break;
      case 3:
        ctx.transform(-1, 0, 0, -1, width, height);
        break;
      case 4:
        ctx.transform(1, 0, 0, -1, 0, height);
        break;
      case 5:
        ctx.transform(0, 1, 1, 0, 0, 0);
        break;
      case 6:
        ctx.transform(0, 1, -1, 0, width, 0);
        break;
      case 7:
        ctx.transform(0, -1, -1, 0, width, height);
        break;
      case 8:
        ctx.transform(0, -1, 1, 0, 0, height);
        break;
      default:
        break;
    }
    ctx.drawImage(img, 0, 0);
    ctx.restore();
    return { canvas, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function resolveTargetDimensions(
  srcW: number,
  srcH: number,
  aspect: CropAspectRatio,
  maxLongEdge: number
): { targetW: number; targetH: number; targetRatio: number } {
  const ratio =
    aspect === '1:1'
      ? 1
      : aspect === '4:5'
        ? 4 / 5
        : aspect === '9:16'
          ? 9 / 16
          : srcW / Math.max(1, srcH);

  let targetW: number;
  let targetH: number;
  if (ratio >= 1) {
    targetW = Math.min(maxLongEdge, Math.max(720, srcW));
    targetH = Math.round(targetW / ratio);
  } else {
    targetH = Math.min(maxLongEdge, Math.max(900, srcH));
    targetW = Math.round(targetH * ratio);
  }

  return {
    targetW: Math.max(320, targetW),
    targetH: Math.max(320, targetH),
    targetRatio: ratio,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  layer: TextOverlayLayer,
  canvasW: number,
  canvasH: number
): void {
  const scaleFactor = canvasW / 390;
  const fontSize = Math.round(layer.fontSizePx * layer.scale * scaleFactor);
  const cx = layer.x * canvasW;
  const cy = layer.y * canvasH;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotationDeg * Math.PI) / 180);
  ctx.font = `800 ${fontSize}px Outfit, system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = layer.align;

  const lines = layer.text.split('\n').slice(0, 6);
  const lineHeight = fontSize * 1.24;
  const maxWidth = lines.reduce((acc, line) => Math.max(acc, ctx.measureText(line).width), 0);
  const blockH = lines.length * lineHeight;
  const padX = fontSize * 0.55;
  const padY = fontSize * 0.35;

  if (layer.backgroundStyle !== 'none' && maxWidth > 0) {
    const boxW = maxWidth + padX * 2;
    const boxH = blockH + padY * 2;
    const boxX =
      layer.align === 'left' ? -padX : layer.align === 'right' ? -boxW + padX : -boxW / 2;
    const boxY = -boxH / 2;
    ctx.fillStyle =
      layer.backgroundStyle === 'solid'
        ? layer.color === '#0F0A05'
          ? 'rgba(255,255,255,0.92)'
          : 'rgba(15,10,5,0.88)'
        : 'rgba(15,10,5,0.52)';
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, fontSize * 0.4);
    ctx.fill();
  }

  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = fontSize * 0.25;
  ctx.shadowOffsetY = fontSize * 0.08;
  ctx.fillStyle = layer.color;

  const startY = -((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 0, startY + idx * lineHeight);
  });

  ctx.restore();
}

function drawLocationOverlay(
  ctx: CanvasRenderingContext2D,
  layer: LocationOverlayLayer,
  canvasW: number,
  canvasH: number
): void {
  const scaleFactor = canvasW / 390;
  const fontSize = Math.round(13 * layer.scale * scaleFactor);
  const cx = layer.x * canvasW;
  const cy = layer.y * canvasH;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.font = `900 ${fontSize}px Outfit, system-ui, -apple-system, sans-serif`;
  const text = `📍 ${layer.label.toUpperCase()}`;
  const metrics = ctx.measureText(text);
  const padX = fontSize * 0.9;
  const padY = fontSize * 0.55;
  const boxW = metrics.width + padX * 2;
  const boxH = fontSize + padY * 2;

  ctx.fillStyle = 'rgba(15,10,5,0.72)';
  drawRoundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, boxH / 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1, scaleFactor);
  ctx.strokeStyle = 'rgba(236,164,19,0.55)';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

export async function processAndBurnPhoto(
  options: ProcessPhotoOptions
): Promise<ProcessedPhotoOutput> {
  const decoded = await decodeNormalizedImage(options.sourceBlob);
  const { targetW, targetH, targetRatio } = resolveTargetDimensions(
    decoded.width,
    decoded.height,
    options.aspectRatio,
    options.maxLongEdgePx
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas 2D indisponível.');

  // Fundo escuro padrão do app para modos sem preenchimento total
  ctx.fillStyle = '#0F0A05';
  ctx.fillRect(0, 0, targetW, targetH);

  const srcRatio = decoded.width / Math.max(1, decoded.height);
  const zoom = Math.max(1, Math.min(3, options.cropZoom ?? 1));

  let drawW: number;
  let drawH: number;
  if (srcRatio > targetRatio) {
    drawH = targetH * zoom;
    drawW = drawH * srcRatio;
  } else {
    drawW = targetW * zoom;
    drawH = drawW / Math.max(0.01, srcRatio);
  }

  const maxPanX = Math.max(0, (drawW - targetW) / 2);
  const maxPanY = Math.max(0, (drawH - targetH) / 2);
  const offsetX = Math.max(-1, Math.min(1, options.cropOffsetX ?? 0)) * maxPanX;
  const offsetY = Math.max(-1, Math.min(1, options.cropOffsetY ?? 0)) * maxPanY;

  const dx = (targetW - drawW) / 2 + offsetX;
  const dy = (targetH - drawH) / 2 + offsetY;

  ctx.save();
  const cssFilter = getFilterCss(options.filterId);
  if (cssFilter !== 'none' && 'filter' in ctx) {
    ctx.filter = cssFilter;
  }
  ctx.drawImage(decoded.canvas, dx, dy, drawW, drawH);
  ctx.restore();

  // Queima textos e etiqueta de local por cima (coordenadas relativas 0..1)
  for (const layer of options.overlays) {
    if (layer.kind === 'text') {
      drawTextOverlay(ctx, layer, targetW, targetH);
    } else if (layer.kind === 'location') {
      drawLocationOverlay(ctx, layer, targetW, targetH);
    }
  }

  // Re-exporta como JPEG limpo (remove qualquer dado EXIF GPS automaticamente)
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Não foi possível comprimir a imagem final.'))),
      'image/jpeg',
      options.quality ?? 0.84
    );
  });

  // Libera memória de canvas temporário
  decoded.canvas.width = 0;
  decoded.canvas.height = 0;

  return {
    blob: jpegBlob,
    width: targetW,
    height: targetH,
  };
}

export async function generateVideoThumbnailBlob(videoUrl: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';

    const cleanup = () => {
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Tempo esgotado ao gerar miniatura do vídeo.'));
    }, 8000);

    const captureFrame = () => {
      try {
        window.clearTimeout(timer);
        const canvas = document.createElement('canvas');
        const w = Math.min(720, video.videoWidth || 480);
        const ratio = (video.videoHeight || 640) / Math.max(1, video.videoWidth || 480);
        canvas.width = w;
        canvas.height = Math.round(w * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas indisponível.');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            if (blob) resolve(blob);
            else reject(new Error('Falha ao exportar miniatura do vídeo.'));
          },
          'image/jpeg',
          0.75
        );
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Falha ao capturar frame do vídeo.'));
      }
    };

    video.onloadeddata = () => {
      const seekTarget = Math.min(0.4, (video.duration || 1) * 0.25);
      if (seekTarget > 0) {
        video.currentTime = seekTarget;
      } else {
        captureFrame();
      }
    };
    video.onseeked = captureFrame;
    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Não foi possível gerar a miniatura deste vídeo.'));
    };
    video.src = videoUrl;
  });
}
