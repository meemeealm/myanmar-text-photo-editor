import type { TextBlendMode, TextLayer } from '../types/editor';

export const BLEND_MODE_OPTIONS: Array<{ id: TextBlendMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'hard-light', label: 'Hard Light' },
  { id: 'difference', label: 'Difference' },
];

export function toCanvasCompositeOperation(
  mode: TextBlendMode | undefined
): GlobalCompositeOperation {
  if (!mode || mode === 'normal') return 'source-over';
  return mode;
}

// Segment Burmese Unicode text into syllable clusters so stacked consonants (ပတ်ဆင့်),
// kinzi (င်္), medials, and vowel signs are never broken apart along curves.
export function segmentMyanmarSyllables(text: string): string[] {
  if (!text) return [];
  let rawClusters: string[];

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('my', { granularity: 'grapheme' });
    rawClusters = Array.from(segmenter.segment(text), (s) => s.segment);
  } else {
    rawClusters = Array.from(text);
  }

  const merged: string[] = [];
  for (let i = 0; i < rawClusters.length; i++) {
    const cluster = rawClusters[i];
    // Merge Virama (\u1039) stacks and Myanmar combining marks with adjacent base consonant
    if (
      merged.length > 0 &&
      (merged[merged.length - 1].endsWith('\u1039') ||
        /^[\u102B-\u103E\u1056-\u1059\u105E-\u1060\u1062-\u1064\u1067-\u106D\u1071-\u1074\u1082-\u108D\u108F\u109A-\u109D\u200C\u200D]+$/.test(
          cluster
        ))
    ) {
      merged[merged.length - 1] += cluster;
    } else {
      merged.push(cluster);
    }
  }

  return merged;
}

let measureCanvas: HTMLCanvasElement | null = null;

export function measureSingleLineTextWidth(
  text: string,
  layer: Pick<
    TextLayer,
    'fontSize' | 'fontWeight' | 'fontStyle' | 'letterSpacing' | 'wordSpacing'
  >,
  fontFamily: string
): number {
  if (typeof document === 'undefined') {
    return Math.max(layer.fontSize * 2, text.length * layer.fontSize * 0.55);
  }
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) {
    return Math.max(layer.fontSize * 2, text.length * layer.fontSize * 0.55);
  }

  ctx.save();
  ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px ${fontFamily}`;
  const ctxAny = ctx as CanvasRenderingContext2D & {
    letterSpacing?: string;
    wordSpacing?: string;
  };
  if ('letterSpacing' in ctxAny) {
    ctxAny.letterSpacing = `${layer.letterSpacing}px`;
  }
  if ('wordSpacing' in ctxAny) {
    ctxAny.wordSpacing = `${layer.wordSpacing}px`;
  }
  const measured = ctx.measureText(text).width;
  ctx.restore();

  return Math.max(layer.fontSize * 0.8, measured);
}

export interface CurvedArcGeometry {
  text: string;
  textWidth: number;
  radius: number;
  effectiveTheta: number;
  sagitta: number;
  isUpward: boolean;
  cx: number;
  cy: number;
  boxWidth: number;
  boxHeight: number;
  svgPathD: string;
}

export function computeCurvedArcGeometry(
  layer: Pick<
    TextLayer,
    | 'text'
    | 'fontSize'
    | 'fontWeight'
    | 'fontStyle'
    | 'letterSpacing'
    | 'wordSpacing'
    | 'curveAmount'
  >,
  fontFamily: string
): CurvedArcGeometry {
  const cleanText = (layer.text || ' ').replace(/\n+/g, ' ').trimEnd() || ' ';
  const textWidth = measureSingleLineTextWidth(cleanText, layer, fontFamily);

  const absCurve = Math.max(1, Math.min(100, Math.abs(layer.curveAmount || 0)));
  const targetTheta = (absCurve / 100) * Math.PI * 1.75;
  const radius = Math.max(layer.fontSize * 1.15, textWidth / Math.max(0.03, targetTheta));
  const effectiveTheta = Math.min(Math.PI * 1.85, textWidth / radius);
  const sagitta = radius * (1 - Math.cos(Math.min(Math.PI, effectiveTheta / 2)));
  const isUpward = (layer.curveAmount || 0) >= 0;

  const cx = 0;
  const cy = isUpward ? radius - sagitta / 2 : -(radius - sagitta / 2);

  const horizontalSpan =
    effectiveTheta >= Math.PI
      ? radius * 2
      : 2 * radius * Math.sin(effectiveTheta / 2);
  const boxWidth = Math.max(layer.fontSize * 2, horizontalSpan + layer.fontSize * 1.4);
  const boxHeight = Math.max(layer.fontSize * 1.6, sagitta + layer.fontSize * 1.5);

  const pathTheta = Math.min(Math.PI * 1.94, Math.max(effectiveTheta * 1.35, 0.5));
  const halfPath = pathTheta / 2;

  let svgPathD: string;
  if (isUpward) {
    const aStart = -Math.PI / 2 - halfPath;
    const aMid = -Math.PI / 2;
    const aEnd = -Math.PI / 2 + halfPath;
    const x1 = cx + radius * Math.cos(aStart);
    const y1 = cy + radius * Math.sin(aStart);
    const x2 = cx + radius * Math.cos(aMid);
    const y2 = cy + radius * Math.sin(aMid);
    const x3 = cx + radius * Math.cos(aEnd);
    const y3 = cy + radius * Math.sin(aEnd);
    svgPathD = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(
      2
    )} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(
      2
    )} 0 0 1 ${x3.toFixed(2)} ${y3.toFixed(2)}`;
  } else {
    const aStart = Math.PI / 2 + halfPath;
    const aMid = Math.PI / 2;
    const aEnd = Math.PI / 2 - halfPath;
    const x1 = cx + radius * Math.cos(aStart);
    const y1 = cy + radius * Math.sin(aStart);
    const x2 = cx + radius * Math.cos(aMid);
    const y2 = cy + radius * Math.sin(aMid);
    const x3 = cx + radius * Math.cos(aEnd);
    const y3 = cy + radius * Math.sin(aEnd);
    svgPathD = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(
      2
    )} 0 0 0 ${x2.toFixed(2)} ${y2.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(
      2
    )} 0 0 0 ${x3.toFixed(2)} ${y3.toFixed(2)}`;
  }

  return {
    text: cleanText,
    textWidth,
    radius,
    effectiveTheta,
    sagitta,
    isUpward,
    cx,
    cy,
    boxWidth,
    boxHeight,
    svgPathD,
  };
}
