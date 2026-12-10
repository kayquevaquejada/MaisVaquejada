import { getFilterPresetById } from '../config/filters.config';
import { FilterParameters } from '../types/editor.types';

export function scaleFilterParams(
  params: FilterParameters,
  intensityPct: number
): FilterParameters {
  const factor = Math.max(0, Math.min(100, intensityPct)) / 100;
  return {
    brightness: params.brightness * factor,
    contrast: params.contrast * factor,
    saturation: params.saturation * factor,
    warmth: params.warmth * factor,
    sepia: params.sepia * factor,
    fade: params.fade * factor,
    vignette: params.vignette * factor,
    grain: params.grain * factor,
    shadowBlue: (params.shadowBlue || 0) * factor,
    highlightWarm: (params.highlightWarm || 0) * factor,
  };
}

/**
 * CSS filter para pré-visualização instantânea a 60fps no editor.
 */
export function buildPreviewCssFilter(filterId: string, intensityPct: number): string {
  if (filterId === 'original' || intensityPct <= 0) return 'none';
  const preset = getFilterPresetById(filterId);
  const p = scaleFilterParams(preset.params, intensityPct);

  const brightness = 1 + p.brightness + p.fade * 0.25;
  const contrast = 1 + p.contrast - p.fade * 0.25;
  const saturate = Math.max(0, 1 + p.saturation);
  const sepia = Math.max(0, Math.min(1, p.sepia + Math.max(0, p.warmth) * 0.35));
  const hueRotate = p.warmth < 0 ? p.warmth * 35 : -p.warmth * 8;

  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hueRotate.toFixed(1)}deg)`;
}

/**
 * Aplica os parâmetros do filtro diretamente sobre os pixels (ImageData),
 * garantindo resultado idêntico em iOS WKWebView, Android e Web.
 */
export function applyFilterToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filterId: string,
  intensityPct: number
): void {
  if (filterId === 'original' || intensityPct <= 0) return;

  const preset = getFilterPresetById(filterId);
  const p = scaleFilterParams(preset.params, intensityPct);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const brightnessOffset = p.brightness * 255;
  const contrastFactor = Math.pow(1 + p.contrast, 2);
  const satFactor = Math.max(0, 1 + p.saturation);
  const warmthShift = p.warmth * 36;
  const fadeLift = p.fade * 52;
  const sepiaAmount = Math.max(0, Math.min(1, p.sepia));
  const shadowBlue = (p.shadowBlue || 0) * 32;
  const highlightWarm = (p.highlightWarm || 0) * 28;
  const grainAmp = p.grain * 38;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 1. Brilho
    r += brightnessOffset;
    g += brightnessOffset;
    b += brightnessOffset;

    // 2. Contraste em torno do ponto médio 128
    r = (r - 128) * contrastFactor + 128;
    g = (g - 128) * contrastFactor + 128;
    b = (b - 128) * contrastFactor + 128;

    // 3. Saturação (luminância Rec. 709)
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = lum + (r - lum) * satFactor;
    g = lum + (g - lum) * satFactor;
    b = lum + (b - lum) * satFactor;

    // 4. Sepia / Couro
    if (sepiaAmount > 0) {
      const sr = r * 0.393 + g * 0.769 + b * 0.189;
      const sg = r * 0.349 + g * 0.686 + b * 0.168;
      const sb = r * 0.272 + g * 0.534 + b * 0.131;
      r = r + (sr - r) * sepiaAmount;
      g = g + (sg - g) * sepiaAmount;
      b = b + (sb - b) * sepiaAmount;
    }

    // 5. Temperatura (quente/frio) + split toning leve (Cinema/Noite/Pôr do sol)
    r += warmthShift;
    g += warmthShift * 0.25;
    b -= warmthShift;

    const normalizedLum = Math.max(0, Math.min(1, lum / 255));
    if (shadowBlue > 0 && normalizedLum < 0.5) {
      const w = (0.5 - normalizedLum) * 2;
      b += shadowBlue * w;
      r -= shadowBlue * 0.3 * w;
    }
    if (highlightWarm > 0 && normalizedLum > 0.5) {
      const w = (normalizedLum - 0.5) * 2;
      r += highlightWarm * w;
      g += highlightWarm * 0.45 * w;
    }

    // 6. Fade (eleva os pretos para visual vintage/suave/poeira)
    if (fadeLift > 0) {
      r = r + fadeLift * (1 - Math.max(0, Math.min(255, r)) / 255);
      g = g + fadeLift * (1 - Math.max(0, Math.min(255, g)) / 255);
      b = b + fadeLift * (1 - Math.max(0, Math.min(255, b)) / 255);
    }

    // 7. Grão discreto
    if (grainAmp > 0) {
      const noise = (Math.random() - 0.5) * grainAmp;
      r += noise;
      g += noise;
      b += noise;
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  ctx.putImageData(imageData, 0, 0);

  // 8. Vinheta radial suave
  if (p.vignette > 0) {
    const cx = width / 2;
    const cy = height / 2;
    const innerR = Math.min(width, height) * 0.35;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(10,7,4,${Math.min(0.75, p.vignette).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * Gera uma miniatura em resolução reduzida com o filtro já aplicado.
 */
export function renderFilterThumbnailDataUrl(
  sourceCanvas: HTMLCanvasElement,
  filterId: string
): string {
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = sourceCanvas.width;
  thumbCanvas.height = sourceCanvas.height;
  const ctx = thumbCanvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(sourceCanvas, 0, 0);
  applyFilterToCanvas(ctx, thumbCanvas.width, thumbCanvas.height, filterId, 100);
  return thumbCanvas.toDataURL('image/jpeg', 0.72);
}
