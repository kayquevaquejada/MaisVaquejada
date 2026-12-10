import { getFontOptionById } from '../config/fonts.config';
import {
  EditorCropState,
  EditorMode,
  EditorResult,
  LocationTag,
  TextLayer,
} from '../types/editor.types';
import { decodeCleanImage, exportCanvasWithoutExif } from './exifService';
import { applyFilterToCanvas } from './filterEngine';

export interface RenderFinalImageInput {
  imageUri: string;
  sourceBlob?: Blob;
  mode: EditorMode;
  crop: EditorCropState;
  filterId: string;
  filterIntensity: number;
  textLayers: TextLayer[];
  locationTag: LocationTag | null;
}

function getOutputDimensions(
  mode: EditorMode,
  crop: EditorCropState
): { width: number; height: number; cropAspect: '9:16' | '1:1' | '4:5' } {
  if (mode === 'story') {
    return { width: 1080, height: 1920, cropAspect: '9:16' };
  }
  if (crop.aspect === '1:1') {
    return { width: 1440, height: 1440, cropAspect: '1:1' };
  }
  return { width: 1152, height: 1440, cropAspect: '4:5' };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      result.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) result.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) result.push(currentLine);
  }
  return result.length > 0 ? result : [''];
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  canvasWidth: number,
  canvasHeight: number
) {
  const font = getFontOptionById(layer.fontId);
  const baseFontPx = canvasWidth * 0.068;
  const fontSize = Math.max(18, Math.round(baseFontPx * layer.fontSizeFactor * layer.scale));
  const lineHeight = fontSize * 1.24;
  const maxBoxWidth = canvasWidth * 0.82;

  ctx.save();
  ctx.translate(layer.x * canvasWidth, layer.y * canvasHeight);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  ctx.font = `${font.weight} ${fontSize}px ${font.fontFamily}`;
  ctx.textBaseline = 'middle';

  const lines = wrapTextLines(ctx, layer.text, maxBoxWidth);
  const lineWidths = lines.map((l) => ctx.measureText(l).width);
  const blockWidth = Math.min(maxBoxWidth, Math.max(40, ...lineWidths));
  const blockHeight = lines.length * lineHeight;

  const padX = fontSize * 0.45;
  const padY = fontSize * 0.28;

  if (layer.bgStyle !== 'none') {
    const isLightText =
      layer.color.toUpperCase() === '#FFFFFF' || layer.color.toUpperCase() === '#FACC15' || layer.color.toUpperCase() === '#ECA413';
    if (layer.bgStyle === 'solid') {
      ctx.fillStyle = isLightText ? 'rgba(15, 10, 5, 0.92)' : 'rgba(255, 255, 255, 0.94)';
    } else {
      ctx.fillStyle = 'rgba(15, 10, 5, 0.56)';
    }
    drawRoundedRectPath(
      ctx,
      -blockWidth / 2 - padX,
      -blockHeight / 2 - padY,
      blockWidth + padX * 2,
      blockHeight + padY * 2,
      fontSize * 0.36
    );
    ctx.fill();
  }

  ctx.fillStyle = layer.color;
  ctx.textAlign = layer.align;

  if (layer.bgStyle === 'none') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.max(4, fontSize * 0.16);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, fontSize * 0.06);
    ctx.lineWidth = Math.max(1.5, fontSize * 0.06);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  }

  const startY = -((lines.length - 1) * lineHeight) / 2;
  const xPos =
    layer.align === 'left'
      ? -blockWidth / 2
      : layer.align === 'right'
        ? blockWidth / 2
        : 0;

  lines.forEach((line, idx) => {
    const yPos = startY + idx * lineHeight;
    if (layer.bgStyle === 'none') {
      ctx.strokeText(line, xPos, yPos);
    }
    ctx.fillText(line, xPos, yPos);
  });

  ctx.restore();
}

function drawLocationSticker(
  ctx: CanvasRenderingContext2D,
  tag: LocationTag,
  canvasWidth: number,
  canvasHeight: number
) {
  const fontSize = Math.max(18, Math.round(canvasWidth * 0.036 * tag.scale));
  const pinRadius = fontSize * 0.36;
  const padX = fontSize * 0.75;
  const padY = fontSize * 0.52;
  const gap = fontSize * 0.45;

  ctx.save();
  ctx.translate(tag.x * canvasWidth, tag.y * canvasHeight);
  ctx.rotate((tag.rotation * Math.PI) / 180);

  ctx.font = `800 ${fontSize}px "Outfit", sans-serif`;
  const maxLabelW = canvasWidth * 0.78;
  let label = tag.label.toUpperCase();
  while (label.length > 6 && ctx.measureText(label).width > maxLabelW) {
    label = `${label.slice(0, -4)}...`;
  }

  const textWidth = ctx.measureText(label).width;
  const iconSpace = pinRadius * 2 + gap;
  const pillW = textWidth + iconSpace + padX * 2;
  const pillH = fontSize + padY * 2;

  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = 'rgba(18, 13, 8, 0.82)';
  drawRoundedRectPath(ctx, -pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(2, fontSize * 0.08);
  ctx.strokeStyle = 'rgba(236, 164, 19, 0.75)';
  ctx.stroke();

  // Ícone de pin dourado desenhado vetorialmente no Canvas
  const pinX = -pillW / 2 + padX + pinRadius;
  const pinY = -pinRadius * 0.15;
  ctx.fillStyle = '#ECA413';
  ctx.beginPath();
  ctx.arc(pinX, pinY, pinRadius, Math.PI, 0, false);
  ctx.lineTo(pinX, pinY + pinRadius * 1.65);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#120D08';
  ctx.beginPath();
  ctx.arc(pinX, pinY, pinRadius * 0.38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, -pillW / 2 + padX + iconSpace, 1);

  ctx.restore();
}

export async function renderFinalEditedImage(
  input: RenderFinalImageInput
): Promise<EditorResult> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Segue mesmo se fonts.ready não estiver disponível
    }
  }

  const decoded = await decodeCleanImage(input.imageUri, input.sourceBlob);
  try {
    const { width: outW, height: outH, cropAspect } = getOutputDimensions(
      input.mode,
      input.crop
    );

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Falha ao inicializar motor de renderização de imagem.');
    }

    // Fundo escuro base
    ctx.fillStyle = '#0F0A05';
    ctx.fillRect(0, 0, outW, outH);

    // Enquadramento (cover) + zoom + pan relativo (no modo feed)
    const baseScale = Math.max(outW / decoded.width, outH / decoded.height);
    const zoom = input.mode === 'feed' ? Math.max(1, input.crop.zoom) : 1;
    const drawW = decoded.width * baseScale * zoom;
    const drawH = decoded.height * baseScale * zoom;
    const offsetX = input.mode === 'feed' ? input.crop.offsetX * outW : 0;
    const offsetY = input.mode === 'feed' ? input.crop.offsetY * outH : 0;
    const drawX = (outW - drawW) / 2 + offsetX;
    const drawY = (outH - drawH) / 2 + offsetY;

    ctx.drawImage(decoded.bitmap, drawX, drawY, drawW, drawH);

    // Filtro não-destrutivo aplicado em resolução cheia sobre os pixels
    applyFilterToCanvas(ctx, outW, outH, input.filterId, input.filterIntensity);

    // Textos ordenados por zIndex
    const sortedTexts = [...input.textLayers].sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of sortedTexts) {
      drawTextLayer(ctx, layer, outW, outH);
    }

    // Etiqueta de localização (única)
    if (input.locationTag) {
      drawLocationSticker(ctx, input.locationTag, outW, outH);
    }

    // Exporta JPEG limpo sem metadados EXIF/GPS
    const finalBlob = await exportCanvasWithoutExif(canvas, 0.85);
    const finalImageUri = URL.createObjectURL(finalBlob);

    return {
      finalImageUri,
      finalBlob,
      width: outW,
      height: outH,
      mode: input.mode,
      cropAspect,
      filterId: input.filterId,
      filterIntensity: input.filterIntensity,
      location: input.locationTag,
      textLayers: sortedTexts,
      metadata: {
        filterId: input.filterId,
        filterIntensity: input.filterIntensity,
        cropAspect,
        textLayers: sortedTexts,
        location: input.locationTag,
        renderedAt: new Date().toISOString(),
      },
    };
  } finally {
    decoded.cleanup();
  }
}
