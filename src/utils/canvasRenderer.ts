import {
  buildLayerFontFamily,
  ensureFontLoaded,
  resolveLayerFonts,
} from '../services/fontService';
import type {
  BackgroundConfig,
  BorderConfig,
  DecorativeLayer,
  ExportOptions,
  FontItem,
  TextLayer,
  WatermarkConfig,
} from '../types/editor';
import {
  computeCurvedArcGeometry,
  segmentMyanmarSyllables,
  toCanvasCompositeOperation,
} from './curvedText';
import {
  createGifStreamEncoder,
  decodeGifFrames,
  getGifFrameAtTime,
  isGifSource,
  type DecodedGif,
} from './gifCodec';
import { buildShapePaths, getShapeCatalogItem } from './shapeRenderer';

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  let r = 0;
  let g = 0;
  let b = 0;

  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }

  return `rgba(${Number.isNaN(r) ? 0 : r}, ${Number.isNaN(g) ? 0 : g}, ${Number.isNaN(b) ? 0 : b}, ${alpha})`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load background image for export'));
    img.src = url;
  });
}

// Segment Burmese text into word/syllable units without ever breaking Unicode clusters
function segmentMyanmarText(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('my', { granularity: 'word' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  // Fallback: split only on whitespace so clusters stay intact
  return text.split(/(\s+)/).filter(Boolean);
}

function wrapParagraph(
  ctx: CanvasRenderingContext2D,
  paragraph: string,
  maxWidth: number
): string[] {
  if (!paragraph) return [''];
  const tokens = segmentMyanmarText(paragraph);
  const lines: string[] = [];
  let currentLine = '';

  for (const token of tokens) {
    const testLine = currentLine + token;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && currentLine.length > 0 && !/^\s+$/.test(token)) {
      lines.push(currentLine.replace(/\s+$/, ''));
      currentLine = token.replace(/^\s+/, '');
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine.length > 0 || lines.length === 0) {
    lines.push(currentLine.replace(/\s+$/, ''));
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function getExportDimensions(
  background: BackgroundConfig,
  scale: ExportOptions['scale']
): { width: number; height: number; multiplier: number } {
  if (scale === 'original' && background.mode === 'image' && background.imageNaturalWidth && background.imageNaturalHeight) {
    return {
      width: background.imageNaturalWidth,
      height: background.imageNaturalHeight,
      multiplier: background.imageNaturalWidth / background.canvasWidth,
    };
  }
  const multiplier = scale === '2x' ? 2 : 1;
  return {
    width: Math.round(background.canvasWidth * multiplier),
    height: Math.round(background.canvasHeight * multiplier),
    multiplier,
  };
}

export function getGifExportDimensions(
  background: BackgroundConfig,
  maxSide = 720
): { width: number; height: number; multiplier: number } {
  const cw = background.canvasWidth;
  const ch = background.canvasHeight;
  const longest = Math.max(cw, ch, 1);
  const clampedMax = Math.max(120, Math.min(maxSide, longest));
  const multiplier = clampedMax / longest;
  return {
    width: Math.max(1, Math.round(cw * multiplier)),
    height: Math.max(1, Math.round(ch * multiplier)),
    multiplier,
  };
}

export function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6 && clean.length !== 3) return true;
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55;
}

function interpolateHexColor(hexA: string, hexB: string, tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw));
  const parse = (hex: string) => {
    const clean = hex.replace('#', '').trim();
    const full =
      clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean.padEnd(6, '0');
    return [
      parseInt(full.slice(0, 2), 16) || 0,
      parseInt(full.slice(2, 4), 16) || 0,
      parseInt(full.slice(4, 6), 16) || 0,
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

function renderSingleTextLayer(
  targetCtx: CanvasRenderingContext2D,
  layer: TextLayer,
  fonts: FontItem[]
) {
  const fontFamily = buildLayerFontFamily(layer, fonts);

  targetCtx.save();
  targetCtx.translate(layer.x, layer.y);
  targetCtx.rotate((layer.rotation * Math.PI) / 180);

  const fontDecl = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px ${fontFamily}`;
  targetCtx.font = fontDecl;
  targetCtx.textBaseline = 'middle';

  const ctxAny = targetCtx as CanvasRenderingContext2D & {
    letterSpacing?: string;
    wordSpacing?: string;
  };
  if ('letterSpacing' in ctxAny) {
    ctxAny.letterSpacing = `${layer.letterSpacing}px`;
  }
  if ('wordSpacing' in ctxAny) {
    ctxAny.wordSpacing = `${layer.wordSpacing}px`;
  }

  const applyShadow = () => {
    if (layer.shadowEnabled) {
      targetCtx.shadowColor = hexToRgba(layer.shadowColor, layer.shadowOpacity);
      targetCtx.shadowBlur = layer.shadowBlur;
      targetCtx.shadowOffsetX = layer.shadowOffsetX;
      targetCtx.shadowOffsetY = layer.shadowOffsetY;
    } else {
      targetCtx.shadowColor = 'transparent';
      targetCtx.shadowBlur = 0;
      targetCtx.shadowOffsetX = 0;
      targetCtx.shadowOffsetY = 0;
    }
  };

  const extrudeDepth = Math.max(1, Math.min(32, Math.round(layer.extrudeDepth ?? 10)));
  const extrudeEnabled = Boolean(layer.extrudeEnabled && extrudeDepth > 0);
  const extrudeRad = (((layer.extrudeAngle ?? 135) - 90) * Math.PI) / 180;
  const extrudeUx = Math.cos(extrudeRad);
  const extrudeUy = Math.sin(extrudeRad);
  const extrudeColor = layer.extrudeColor || '#4C1D95';

  // Curved / Arc Text Path
  if (layer.curveEnabled && layer.curveAmount !== 0) {
    const arcGeo = computeCurvedArcGeometry(layer, fontFamily);
    const syllables = segmentMyanmarSyllables(arcGeo.text);
    const rawWidths = syllables.map((s) => targetCtx.measureText(s).width);
    const rawSum = rawWidths.reduce((acc, w) => acc + w, 0);
    const scale = rawSum > 0 ? arcGeo.textWidth / rawSum : 1;

    let cursor = -arcGeo.textWidth / 2;
    const placements = syllables.map((syl, idx) => {
      const adv = rawWidths[idx] * scale;
      const centerOffset = cursor + adv / 2;
      cursor += adv;
      const deltaAngle = centerOffset / arcGeo.radius;
      const angle = arcGeo.isUpward
        ? -Math.PI / 2 + deltaAngle
        : Math.PI / 2 - deltaAngle;
      const px = arcGeo.cx + arcGeo.radius * Math.cos(angle);
      const py = arcGeo.cy + arcGeo.radius * Math.sin(angle);
      const rot = arcGeo.isUpward ? angle + Math.PI / 2 : angle - Math.PI / 2;
      return { syl, px, py, rot };
    });

    targetCtx.textAlign = 'center';

    // Pass 0: 2.5D Layered Extrude behind curved stroke & fill
    if (extrudeEnabled) {
      for (let step = extrudeDepth; step >= 1; step--) {
        const ox = step * extrudeUx;
        const oy = step * extrudeUy;
        targetCtx.save();
        if (step === extrudeDepth) {
          applyShadow();
        }
        targetCtx.translate(ox, oy);
        if (layer.strokeEnabled && layer.strokeWidth > 0) {
          targetCtx.strokeStyle = extrudeColor;
          targetCtx.lineWidth = layer.strokeWidth * 2;
          targetCtx.lineJoin = 'round';
          targetCtx.miterLimit = 2;
          for (const item of placements) {
            targetCtx.save();
            targetCtx.translate(item.px, item.py);
            targetCtx.rotate(item.rot);
            targetCtx.strokeText(item.syl, 0, 0);
            targetCtx.restore();
          }
        }
        targetCtx.fillStyle = extrudeColor;
        for (const item of placements) {
          targetCtx.save();
          targetCtx.translate(item.px, item.py);
          targetCtx.rotate(item.rot);
          targetCtx.fillText(item.syl, 0, 0);
          targetCtx.restore();
        }
        targetCtx.restore();
      }
    }

    // Pass 1: Stroke all Myanmar syllables
    if (layer.strokeEnabled && layer.strokeWidth > 0) {
      targetCtx.save();
      if (!extrudeEnabled) {
        applyShadow();
      }
      targetCtx.strokeStyle = layer.strokeColor;
      targetCtx.lineWidth = layer.strokeWidth * 2;
      targetCtx.lineJoin = 'round';
      targetCtx.miterLimit = 2;
      for (const item of placements) {
        targetCtx.save();
        targetCtx.translate(item.px, item.py);
        targetCtx.rotate(item.rot);
        targetCtx.strokeText(item.syl, 0, 0);
        targetCtx.restore();
      }
      targetCtx.restore();
    }

    // Pass 2: Fill all Myanmar syllables on top
    const gradRad = ((layer.gradientAngle - 90) * Math.PI) / 180;
    const gradHalfSpan = Math.max(arcGeo.boxWidth / 2, arcGeo.boxHeight / 2, 1);

    targetCtx.save();
    if (!extrudeEnabled && (!layer.strokeEnabled || layer.strokeWidth <= 0)) {
      applyShadow();
    }
    for (const item of placements) {
      targetCtx.save();
      targetCtx.translate(item.px, item.py);
      targetCtx.rotate(item.rot);
      if (layer.fillType === 'gradient') {
        const proj = item.px * Math.cos(gradRad) + item.py * Math.sin(gradRad);
        const t = (proj / gradHalfSpan + 1) / 2;
        targetCtx.fillStyle = interpolateHexColor(
          layer.gradientColors[0],
          layer.gradientColors[1],
          t
        );
      } else {
        targetCtx.fillStyle = layer.color;
      }
      targetCtx.fillText(item.syl, 0, 0);
      targetCtx.restore();
    }
    targetCtx.restore();

    targetCtx.restore();
    return;
  }

  // Straight Text Layout
  const paragraphs = (layer.text || '').split('\n');
  const wrappedLines: string[] = [];
  for (const p of paragraphs) {
    wrappedLines.push(...wrapParagraph(targetCtx, p, layer.width));
  }

  const linePx = layer.fontSize * layer.lineHeight;
  const totalHeight = wrappedLines.length * linePx;
  const startY = -totalHeight / 2 + linePx / 2;

  if (layer.boxEnabled && wrappedLines.length > 0) {
    let maxMeasuredLineWidth = 0;
    for (const line of wrappedLines) {
      const w = targetCtx.measureText(line).width;
      if (w > maxMeasuredLineWidth) maxMeasuredLineWidth = w;
    }
    const boxW =
      Math.min(layer.width, Math.max(maxMeasuredLineWidth, 24)) + layer.boxPaddingX * 2;
    const boxH = totalHeight + layer.boxPaddingY * 2;
    const boxLeft =
      layer.textAlign === 'center'
        ? -boxW / 2
        : layer.textAlign === 'left'
        ? -layer.width / 2 - layer.boxPaddingX
        : layer.width / 2 + layer.boxPaddingX - boxW;
    const boxTop = -totalHeight / 2 - layer.boxPaddingY;
    const bw = layer.boxBorderEnabled ? Math.max(0, layer.boxBorderWidth ?? 3) : 0;

    targetCtx.save();
    if (layer.boxShadowEnabled) {
      targetCtx.fillStyle = layer.boxShadowColor || '#09090B';
      drawRoundedRect(
        targetCtx,
        boxLeft - bw + (layer.boxShadowOffsetX ?? 8),
        boxTop - bw + (layer.boxShadowOffsetY ?? 8),
        boxW + bw * 2,
        boxH + bw * 2,
        layer.boxRadius
      );
      targetCtx.fill();
    }

    targetCtx.fillStyle = hexToRgba(layer.boxColor, layer.boxOpacity);
    drawRoundedRect(
      targetCtx,
      boxLeft,
      boxTop,
      boxW,
      boxH,
      Math.max(0, layer.boxRadius - bw)
    );
    targetCtx.fill();

    if (bw > 0) {
      targetCtx.strokeStyle = layer.boxBorderColor || '#09090B';
      targetCtx.lineWidth = bw;
      drawRoundedRect(
        targetCtx,
        boxLeft - bw / 2,
        boxTop - bw / 2,
        boxW + bw,
        boxH + bw,
        Math.max(0, layer.boxRadius - bw / 2)
      );
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  targetCtx.textAlign = layer.textAlign;
  const anchorX =
    layer.textAlign === 'left'
      ? -layer.width / 2
      : layer.textAlign === 'right'
      ? layer.width / 2
      : 0;

  let fillStyle: string | CanvasGradient = layer.color;
  if (layer.fillType === 'gradient') {
    const rad = ((layer.gradientAngle - 90) * Math.PI) / 180;
    const halfSpan = Math.max(layer.width / 2, totalHeight / 2);
    const dx = Math.cos(rad) * halfSpan;
    const dy = Math.sin(rad) * halfSpan;
    const textGrad = targetCtx.createLinearGradient(-dx, -dy, dx, dy);
    textGrad.addColorStop(0, layer.gradientColors[0]);
    textGrad.addColorStop(1, layer.gradientColors[1]);
    fillStyle = textGrad;
  }

  // Pass 0: 2.5D Layered Extrude behind stroke & fill
  if (extrudeEnabled) {
    for (let step = extrudeDepth; step >= 1; step--) {
      const ox = step * extrudeUx;
      const oy = step * extrudeUy;
      targetCtx.save();
      if (step === extrudeDepth) {
        applyShadow();
      }
      targetCtx.translate(ox, oy);
      if (layer.strokeEnabled && layer.strokeWidth > 0) {
        targetCtx.strokeStyle = extrudeColor;
        targetCtx.lineWidth = layer.strokeWidth * 2;
        targetCtx.lineJoin = 'round';
        targetCtx.miterLimit = 2;
        wrappedLines.forEach((line, idx) => {
          const yPos = startY + idx * linePx;
          targetCtx.strokeText(line, anchorX, yPos);
        });
      }
      targetCtx.fillStyle = extrudeColor;
      wrappedLines.forEach((line, idx) => {
        const yPos = startY + idx * linePx;
        targetCtx.fillText(line, anchorX, yPos);
      });
      targetCtx.restore();
    }
  }

  if (layer.strokeEnabled && layer.strokeWidth > 0) {
    targetCtx.save();
    if (!extrudeEnabled) {
      applyShadow();
    }
    targetCtx.strokeStyle = layer.strokeColor;
    targetCtx.lineWidth = layer.strokeWidth * 2;
    targetCtx.lineJoin = 'round';
    targetCtx.miterLimit = 2;
    wrappedLines.forEach((line, idx) => {
      const yPos = startY + idx * linePx;
      targetCtx.strokeText(line, anchorX, yPos);
    });
    targetCtx.restore();
  }

  targetCtx.save();
  if (!extrudeEnabled && (!layer.strokeEnabled || layer.strokeWidth <= 0)) {
    applyShadow();
  }
  targetCtx.fillStyle = fillStyle;
  wrappedLines.forEach((line, idx) => {
    const yPos = startY + idx * linePx;
    targetCtx.fillText(line, anchorX, yPos);
  });
  targetCtx.restore();

  targetCtx.restore();
}

function renderSingleDecoration(
  targetCtx: CanvasRenderingContext2D,
  shape: DecorativeLayer
) {
  const meta = getShapeCatalogItem(shape.kind);
  const paths = buildShapePaths(
    shape.kind,
    shape.width,
    shape.height,
    shape.cornerRadius
  );
  if (paths.length === 0) return;

  targetCtx.save();
  targetCtx.translate(shape.x, shape.y);
  targetCtx.rotate((shape.rotation * Math.PI) / 180);
  targetCtx.scale(shape.flipX ? -1 : 1, shape.flipY ? -1 : 1);

  const applyShadow = () => {
    if (shape.shadowEnabled) {
      targetCtx.shadowColor = hexToRgba(shape.shadowColor, shape.shadowOpacity);
      targetCtx.shadowBlur = shape.shadowBlur;
      targetCtx.shadowOffsetX = shape.shadowOffsetX;
      targetCtx.shadowOffsetY = shape.shadowOffsetY;
    } else {
      targetCtx.shadowColor = 'transparent';
      targetCtx.shadowBlur = 0;
      targetCtx.shadowOffsetX = 0;
      targetCtx.shadowOffsetY = 0;
    }
  };

  const canFill = !meta.strokeOnly && shape.fillEnabled;

  if (canFill) {
    targetCtx.save();
    applyShadow();
    if (shape.fillType === 'gradient') {
      const rad = ((shape.gradientAngle - 90) * Math.PI) / 180;
      const halfSpan = Math.max(shape.width / 2, shape.height / 2, 1);
      const dx = Math.cos(rad) * halfSpan;
      const dy = Math.sin(rad) * halfSpan;
      const grad = targetCtx.createLinearGradient(-dx, -dy, dx, dy);
      grad.addColorStop(0, shape.gradientColors[0]);
      grad.addColorStop(1, shape.gradientColors[1]);
      targetCtx.fillStyle = grad;
    } else {
      targetCtx.fillStyle = shape.color;
    }
    for (const d of paths) {
      targetCtx.fill(new Path2D(d));
    }
    targetCtx.restore();
  }

  if (shape.strokeEnabled && shape.strokeWidth > 0) {
    targetCtx.save();
    if (!canFill) {
      applyShadow();
    }
    targetCtx.strokeStyle = shape.strokeColor;
    targetCtx.lineWidth = shape.strokeWidth;
    targetCtx.lineJoin = 'round';
    targetCtx.lineCap = meta.strokeOnly ? 'square' : 'round';
    for (const d of paths) {
      targetCtx.stroke(new Path2D(d));
    }
    targetCtx.restore();
  }

  targetCtx.restore();
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  cw: number,
  ch: number,
  fit: 'cover' | 'contain'
) {
  const imgRatio = srcHeight > 0 ? srcWidth / srcHeight : 1;
  const canvasRatio = ch > 0 ? cw / ch : 1;

  let drawW = cw;
  let drawH = ch;
  let drawX = 0;
  let drawY = 0;

  if (fit === 'cover') {
    if (imgRatio > canvasRatio) {
      drawH = ch;
      drawW = ch * imgRatio;
      drawX = (cw - drawW) / 2;
    } else {
      drawW = cw;
      drawH = cw / imgRatio;
      drawY = (ch - drawH) / 2;
    }
  } else {
    if (imgRatio > canvasRatio) {
      drawW = cw;
      drawH = cw / imgRatio;
      drawY = (ch - drawH) / 2;
    } else {
      drawH = ch;
      drawW = ch * imgRatio;
      drawX = (cw - drawW) / 2;
    }
  }
  ctx.drawImage(source, drawX, drawY, drawW, drawH);
}

function drawWatermarkImageSource(
  ctx: CanvasRenderingContext2D,
  watermark: WatermarkConfig,
  source: CanvasImageSource,
  natW: number,
  natH: number,
  cw: number,
  ch: number
) {
  const aspect = natW > 0 && natH > 0 ? natW / natH : 1;
  const imgW = aspect >= 1 ? watermark.imageSize : watermark.imageSize * aspect;
  const imgH = aspect >= 1 ? watermark.imageSize / aspect : watermark.imageSize;

  const pad =
    watermark.style === 'plain'
      ? 0
      : Math.max(8, Math.round(Math.min(imgW, imgH) * 0.16));

  const boxW = imgW + pad * 2;
  const boxH = imgH + pad * 2;

  const isTop = watermark.position.startsWith('top-');
  const isLeft = watermark.position.endsWith('-left');
  const isRight = watermark.position.endsWith('-right');

  const boxX = isLeft
    ? watermark.margin
    : isRight
    ? cw - watermark.margin - boxW
    : (cw - boxW) / 2;
  const boxY = isTop ? watermark.margin : ch - watermark.margin - boxH;

  ctx.save();
  ctx.globalAlpha = watermark.opacity;

  if (watermark.style === 'badge') {
    ctx.fillStyle = hexToRgba(watermark.color, 0.85);
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 12);
    ctx.fill();
    ctx.strokeStyle = isLightHex(watermark.color)
      ? 'rgba(0, 0, 0, 0.12)'
      : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (watermark.style === 'seal') {
    ctx.strokeStyle = watermark.color;
    ctx.lineWidth = Math.max(1.5, watermark.imageSize * 0.018);
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 4);
    ctx.stroke();
    const innerGap = Math.max(4, watermark.imageSize * 0.032);
    if (boxW > innerGap * 2 && boxH > innerGap * 2) {
      ctx.lineWidth = Math.max(1, watermark.imageSize * 0.009);
      drawRoundedRect(
        ctx,
        boxX + innerGap,
        boxY + innerGap,
        boxW - innerGap * 2,
        boxH - innerGap * 2,
        2
      );
      ctx.stroke();
    }
  }

  ctx.drawImage(source, boxX + pad, boxY + pad, imgW, imgH);
  ctx.restore();
}

export type ExportProgressCallback = (
  current: number,
  total: number,
  stage: string
) => void;

export async function renderCompositionToBlob(
  background: BackgroundConfig,
  layers: TextLayer[],
  fonts: FontItem[],
  options: ExportOptions,
  border?: BorderConfig,
  watermark?: WatermarkConfig,
  decorations: DecorativeLayer[] = [],
  onProgress?: ExportProgressCallback
): Promise<Blob> {
  // 1. Ensure all active layer fonts (plus watermark font) are loaded and document.fonts is ready
  const visibleLayers = layers.filter((l) => l.visible);
  const fontPromises: Promise<boolean>[] = [];
  for (const layer of visibleLayers) {
    const { myanmarFont, englishFont } = resolveLayerFonts(layer, fonts);
    if (myanmarFont) fontPromises.push(ensureFontLoaded(myanmarFont));
    if (englishFont && englishFont.id !== myanmarFont?.id) {
      fontPromises.push(ensureFontLoaded(englishFont));
    }
  }
  if (watermark?.enabled && watermark.mode === 'text') {
    const wmFont = fonts.find((f) => f.id === watermark.fontId);
    if (wmFont) fontPromises.push(ensureFontLoaded(wmFont));
  }
  await Promise.all(fontPromises);
  await document.fonts.ready;

  // 2. Initialize offscreen canvas at target resolution
  const isGifExport = options.format === 'gif';
  const { width, height, multiplier } = isGifExport
    ? getGifExportDimensions(background, options.gifMaxSize ?? 720)
    : getExportDimensions(background, options.scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: isGifExport });
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  const cw = background.canvasWidth;
  const ch = background.canvasHeight;

  // Preload static/animated media assets once
  let staticBgImg: HTMLImageElement | null = null;
  let animatedBgGif: DecodedGif | null = null;
  if (background.mode === 'image' && background.imageUrl) {
    if (isGifExport && isGifSource(background.imageUrl, background.imageName)) {
      animatedBgGif = await decodeGifFrames(background.imageUrl);
    } else {
      staticBgImg = await loadImage(background.imageUrl);
    }
  }

  let staticWmImg: HTMLImageElement | null = null;
  let animatedWmGif: DecodedGif | null = null;
  if (watermark?.enabled && watermark.mode === 'image' && watermark.imageUrl) {
    if (isGifExport && isGifSource(watermark.imageUrl, watermark.imageName)) {
      animatedWmGif = await decodeGifFrames(watermark.imageUrl);
    } else {
      staticWmImg = await loadImage(watermark.imageUrl);
    }
  }

  // Reusable scratch canvas for blend modes
  const visibleDecorations = decorations.filter((d) => d.visible);
  const behindDecorations = visibleDecorations.filter((d) => d.placement === 'behind');
  const frontDecorations = visibleDecorations.filter((d) => d.placement !== 'behind');
  let scratchCanvas: HTMLCanvasElement | null = null;

  const drawFrameScene = (
    bgOverride?: { source: CanvasImageSource; width: number; height: number } | null,
    wmOverride?: { source: CanvasImageSource; width: number; height: number } | null
  ) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.scale(multiplier, multiplier);

    // Draw Background
    if (background.mode === 'transparent') {
      if (options.format === 'jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cw, ch);
      }
    } else if (background.mode === 'solid') {
      ctx.fillStyle = background.solidColor;
      ctx.fillRect(0, 0, cw, ch);
    } else if (background.mode === 'gradient') {
      const { type, angle, stops } = background.gradient;
      if (type === 'radial') {
        const r = Math.hypot(cw, ch) / 2;
        const grad = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, r);
        grad.addColorStop(0, stops[0]);
        grad.addColorStop(1, stops[1]);
        ctx.fillStyle = grad;
      } else {
        const rad = ((angle - 90) * Math.PI) / 180;
        const len = Math.abs(cw * Math.cos(rad)) + Math.abs(ch * Math.sin(rad));
        const dx = (Math.cos(rad) * len) / 2;
        const dy = (Math.sin(rad) * len) / 2;
        const grad = ctx.createLinearGradient(
          cw / 2 - dx,
          ch / 2 - dy,
          cw / 2 + dx,
          ch / 2 + dy
        );
        grad.addColorStop(0, stops[0]);
        grad.addColorStop(1, stops[1]);
        ctx.fillStyle = grad;
      }
      ctx.fillRect(0, 0, cw, ch);
    } else if (background.mode === 'image') {
      ctx.fillStyle = background.solidColor || '#121214';
      ctx.fillRect(0, 0, cw, ch);
      if (bgOverride) {
        drawImageFitted(
          ctx,
          bgOverride.source,
          bgOverride.width,
          bgOverride.height,
          cw,
          ch,
          background.imageFit
        );
      } else if (staticBgImg) {
        drawImageFitted(
          ctx,
          staticBgImg,
          staticBgImg.naturalWidth,
          staticBgImg.naturalHeight,
          cw,
          ch,
          background.imageFit
        );
      }
    }

    const drawDecorationWithBlend = (shape: DecorativeLayer) => {
      const blend = shape.blendMode || 'normal';
      if (blend === 'normal') {
        ctx.save();
        ctx.globalAlpha = shape.opacity;
        renderSingleDecoration(ctx, shape);
        ctx.restore();
      } else {
        if (!scratchCanvas) {
          scratchCanvas = document.createElement('canvas');
          scratchCanvas.width = width;
          scratchCanvas.height = height;
        }
        const sCtx = scratchCanvas.getContext('2d');
        if (sCtx) {
          sCtx.save();
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          sCtx.clearRect(0, 0, width, height);
          sCtx.scale(multiplier, multiplier);
          renderSingleDecoration(sCtx, shape);
          sCtx.restore();

          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = shape.opacity;
          ctx.globalCompositeOperation = toCanvasCompositeOperation(blend);
          ctx.drawImage(scratchCanvas, 0, 0);
          ctx.restore();
        }
      }
    };

    for (const shape of behindDecorations) {
      drawDecorationWithBlend(shape);
    }

    for (const layer of visibleLayers) {
      const blend = layer.blendMode || 'normal';
      if (blend === 'normal') {
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        renderSingleTextLayer(ctx, layer, fonts);
        ctx.restore();
      } else {
        if (!scratchCanvas) {
          scratchCanvas = document.createElement('canvas');
          scratchCanvas.width = width;
          scratchCanvas.height = height;
        }
        const sCtx = scratchCanvas.getContext('2d');
        if (sCtx) {
          sCtx.save();
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          sCtx.clearRect(0, 0, width, height);
          sCtx.scale(multiplier, multiplier);
          renderSingleTextLayer(sCtx, layer, fonts);
          sCtx.restore();

          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = layer.opacity;
          ctx.globalCompositeOperation = toCanvasCompositeOperation(blend);
          ctx.drawImage(scratchCanvas, 0, 0);
          ctx.restore();
        }
      }
    }

    for (const shape of frontDecorations) {
      drawDecorationWithBlend(shape);
    }

    // Draw Canvas Border if enabled
    if (border?.enabled) {
      const bx = border.inset;
      const by = border.inset;
      const bw = Math.max(20, cw - border.inset * 2);
      const bh = Math.max(20, ch - border.inset * 2);

      ctx.save();
      ctx.strokeStyle = hexToRgba(border.color, border.opacity);
      ctx.lineWidth = border.thickness;

      if (border.style === 'single') {
        drawRoundedRect(ctx, bx, by, bw, bh, border.radius);
        ctx.stroke();
      } else if (border.style === 'double') {
        drawRoundedRect(ctx, bx, by, bw, bh, border.radius);
        ctx.stroke();

        const gap = Math.max(6, border.thickness + 6);
        const iw = bw - gap * 2;
        const ih = bh - gap * 2;
        if (iw > 10 && ih > 10) {
          ctx.lineWidth = Math.max(1, border.thickness * 0.45);
          drawRoundedRect(
            ctx,
            bx + gap,
            by + gap,
            iw,
            ih,
            Math.max(0, border.radius - gap)
          );
          ctx.stroke();
        }
      } else if (border.style === 'corners') {
        const arm = Math.max(36, Math.min(120, Math.min(bw, bh) * 0.14));
        ctx.lineCap = 'square';
        ctx.beginPath();
        ctx.moveTo(bx, by + arm);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + arm, by);
        ctx.moveTo(bx + bw - arm, by);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + arm);
        ctx.moveTo(bx + bw, by + bh - arm);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx + bw - arm, by + bh);
        ctx.moveTo(bx + arm, by + bh);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx, by + bh - arm);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Watermark Stamp (Text or Uploaded Logo) if enabled
    if (watermark?.enabled && watermark.mode === 'image' && watermark.imageUrl) {
      if (wmOverride) {
        drawWatermarkImageSource(
          ctx,
          watermark,
          wmOverride.source,
          watermark.imageNaturalWidth || wmOverride.width,
          watermark.imageNaturalHeight || wmOverride.height,
          cw,
          ch
        );
      } else if (staticWmImg) {
        drawWatermarkImageSource(
          ctx,
          watermark,
          staticWmImg,
          watermark.imageNaturalWidth || staticWmImg.naturalWidth || watermark.imageSize,
          watermark.imageNaturalHeight || staticWmImg.naturalHeight || watermark.imageSize,
          cw,
          ch
        );
      }
    } else if (watermark?.enabled && watermark.mode === 'text' && watermark.text.trim().length > 0) {
      const wmFont = fonts.find((f) => f.id === watermark.fontId);
      const wmFamily = wmFont
        ? `"${wmFont.family}", "Noto Sans Myanmar", sans-serif`
        : '"Plus Jakarta Sans", "Noto Sans Myanmar", sans-serif';

      ctx.save();
      ctx.globalAlpha = watermark.opacity;
      ctx.font = `600 ${watermark.fontSize}px ${wmFamily}`;
      ctx.textBaseline = 'middle';

      const textW = ctx.measureText(watermark.text).width;
      const textH = watermark.fontSize * 1.45;
      const padX =
        watermark.style === 'plain'
          ? 0
          : watermark.style === 'badge'
          ? Math.round(watermark.fontSize * 0.85)
          : Math.round(watermark.fontSize * 0.75);
      const padY =
        watermark.style === 'plain'
          ? 0
          : watermark.style === 'badge'
          ? Math.round(watermark.fontSize * 0.36)
          : Math.round(watermark.fontSize * 0.34);

      const boxW = textW + padX * 2;
      const boxH = textH + padY * 2;

      const isTop = watermark.position.startsWith('top-');
      const isLeft = watermark.position.endsWith('-left');
      const isRight = watermark.position.endsWith('-right');

      const boxX = isLeft
        ? watermark.margin
        : isRight
        ? cw - watermark.margin - boxW
        : (cw - boxW) / 2;
      const boxY = isTop ? watermark.margin : ch - watermark.margin - boxH;

      if (watermark.style === 'badge') {
        const lightInk = isLightHex(watermark.color);
        ctx.fillStyle = lightInk ? 'rgba(18, 18, 20, 0.48)' : 'rgba(255, 255, 255, 0.72)';
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 999);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(watermark.color, 0.35);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (watermark.style === 'seal') {
        ctx.strokeStyle = watermark.color;
        ctx.lineWidth = Math.max(1.5, watermark.fontSize * 0.08);
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 3);
        ctx.stroke();
        const innerGap = Math.max(3, watermark.fontSize * 0.14);
        if (boxW > innerGap * 2 && boxH > innerGap * 2) {
          ctx.lineWidth = Math.max(1, watermark.fontSize * 0.04);
          drawRoundedRect(
            ctx,
            boxX + innerGap,
            boxY + innerGap,
            boxW - innerGap * 2,
            boxH - innerGap * 2,
            2
          );
          ctx.stroke();
        }
      }

      ctx.fillStyle = watermark.color;
      ctx.textAlign = 'center';
      if (watermark.style === 'plain') {
        ctx.shadowColor = isLightHex(watermark.color)
          ? 'rgba(0, 0, 0, 0.45)'
          : 'rgba(255, 255, 255, 0.35)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
      }
      ctx.fillText(watermark.text, boxX + boxW / 2, boxY + boxH / 2);
      ctx.restore();
    }

    ctx.restore();
  };

  // GIF Export (animated if background or watermark GIF has multiple frames, static otherwise)
  if (isGifExport) {
    const encoder = createGifStreamEncoder({
      width,
      height,
      transparent: background.mode === 'transparent',
      repeat: 0,
    });

    const primaryAnimated =
      animatedBgGif && animatedBgGif.frames.length > 1
        ? animatedBgGif
        : animatedWmGif && animatedWmGif.frames.length > 1
        ? animatedWmGif
        : null;

    if (primaryAnimated) {
      const totalFrames = primaryAnimated.frames.length;
      const bgIsDriver = Boolean(animatedBgGif && animatedBgGif.frames.length > 1);
      let elapsedMs = 0;

      for (let i = 0; i < totalFrames; i++) {
        onProgress?.(i + 1, totalFrames, `Encoding frame ${i + 1} / ${totalFrames}`);
        const driverFrame = primaryAnimated.frames[i];
        const bgFrame = bgIsDriver
          ? driverFrame.canvas
          : animatedBgGif
          ? getGifFrameAtTime(animatedBgGif, elapsedMs)
          : null;
        const wmFrame = !bgIsDriver && animatedWmGif
          ? driverFrame.canvas
          : animatedWmGif
          ? getGifFrameAtTime(animatedWmGif, elapsedMs)
          : null;

        drawFrameScene(
          bgFrame && animatedBgGif
            ? { source: bgFrame, width: animatedBgGif.width, height: animatedBgGif.height }
            : null,
          wmFrame && animatedWmGif
            ? { source: wmFrame, width: animatedWmGif.width, height: animatedWmGif.height }
            : null
        );
        const frameData = ctx.getImageData(0, 0, width, height);
        encoder.addFrame(frameData.data, driverFrame.delay);
        elapsedMs += driverFrame.delay;

        // Keep mobile/desktop UI responsive during multi-frame encoding
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } else {
      onProgress?.(1, 1, 'Encoding GIF...');
      drawFrameScene(
        animatedBgGif
          ? {
              source: animatedBgGif.frames[0].canvas,
              width: animatedBgGif.width,
              height: animatedBgGif.height,
            }
          : null,
        animatedWmGif
          ? {
              source: animatedWmGif.frames[0].canvas,
              width: animatedWmGif.width,
              height: animatedWmGif.height,
            }
          : null
      );
      const frameData = ctx.getImageData(0, 0, width, height);
      encoder.addFrame(frameData.data, 100);
    }

    return encoder.finish();
  }

  // Static PNG / JPEG Export
  drawFrameScene();

  const mimeType = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = options.format === 'jpeg' ? options.jpegQuality : undefined;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image blob'));
      },
      mimeType,
      quality
    );
  });
}
