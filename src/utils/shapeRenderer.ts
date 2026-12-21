import type { DecorativeLayer, DecorativeShapeKind } from '../types/editor';

export type ShapeCategory = 'quotes' | 'dividers' | 'shapes';

export interface ShapeCatalogItem {
  kind: DecorativeShapeKind;
  name: string;
  category: ShapeCategory;
  defaultWidth: number;
  defaultHeight: number;
  defaultFillEnabled: boolean;
  defaultStrokeEnabled: boolean;
  defaultStrokeWidth: number;
  defaultCornerRadius: number;
  defaultColor: string;
  defaultStrokeColor: string;
  defaultPlacement: 'behind' | 'front';
  supportsRadius?: boolean;
  strokeOnly?: boolean;
}

export const SHAPE_CATALOG: ShapeCatalogItem[] = [
  // Burmese & Editorial Quote Marks
  {
    kind: 'guillemet-open',
    name: 'Burmese Quote «',
    category: 'quotes',
    defaultWidth: 110,
    defaultHeight: 96,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#FDE68A',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },
  {
    kind: 'guillemet-close',
    name: 'Burmese Quote »',
    category: 'quotes',
    defaultWidth: 110,
    defaultHeight: 96,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#FDE68A',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },
  {
    kind: 'quote-open',
    name: 'Editorial Quote ❝',
    category: 'quotes',
    defaultWidth: 116,
    defaultHeight: 96,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },
  {
    kind: 'quote-close',
    name: 'Editorial Quote ❞',
    category: 'quotes',
    defaultWidth: 116,
    defaultHeight: 96,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },

  // Dividers & Myanmar Ornaments
  {
    kind: 'burmese-poudma',
    name: 'Poud-Ma ။ Divider',
    category: 'dividers',
    defaultWidth: 380,
    defaultHeight: 44,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 2,
    defaultCornerRadius: 0,
    defaultColor: '#FDE68A',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },
  {
    kind: 'kanote-divider',
    name: 'Kanote Lotus Rule',
    category: 'dividers',
    defaultWidth: 420,
    defaultHeight: 54,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 2,
    defaultCornerRadius: 0,
    defaultColor: '#FDE68A',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'front',
  },
  {
    kind: 'accent-line',
    name: 'Accent Bar',
    category: 'dividers',
    defaultWidth: 260,
    defaultHeight: 8,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 2,
    defaultCornerRadius: 4,
    defaultColor: '#7C3AED',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'front',
    supportsRadius: true,
  },
  {
    kind: 'bracket',
    name: 'Corner Bracket',
    category: 'dividers',
    defaultWidth: 110,
    defaultHeight: 110,
    defaultFillEnabled: false,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 6,
    defaultCornerRadius: 0,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#FDE68A',
    defaultPlacement: 'front',
    strokeOnly: true,
  },

  // Decorative Backdrop & Frame Shapes
  {
    kind: 'pill',
    name: 'Capsule Pill',
    category: 'shapes',
    defaultWidth: 520,
    defaultHeight: 140,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 70,
    defaultColor: '#7C3AED',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'behind',
  },
  {
    kind: 'rounded-rect',
    name: 'Card Block',
    category: 'shapes',
    defaultWidth: 640,
    defaultHeight: 360,
    defaultFillEnabled: true,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 2,
    defaultCornerRadius: 28,
    defaultColor: '#18181B',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'behind',
    supportsRadius: true,
  },
  {
    kind: 'square-block',
    name: 'Square Block',
    category: 'shapes',
    defaultWidth: 580,
    defaultHeight: 300,
    defaultFillEnabled: true,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 5,
    defaultCornerRadius: 0,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'behind',
  },
  {
    kind: 'speech-bubble',
    name: 'Speech Bubble',
    category: 'shapes',
    defaultWidth: 460,
    defaultHeight: 280,
    defaultFillEnabled: true,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 5,
    defaultCornerRadius: 28,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'behind',
    supportsRadius: true,
  },
  {
    kind: 'thought-bubble',
    name: 'Thought Cloud',
    category: 'shapes',
    defaultWidth: 440,
    defaultHeight: 280,
    defaultFillEnabled: true,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 5,
    defaultCornerRadius: 0,
    defaultColor: '#FFFFFF',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'behind',
  },
  {
    kind: 'comic-burst',
    name: 'Comic Burst',
    category: 'shapes',
    defaultWidth: 360,
    defaultHeight: 280,
    defaultFillEnabled: true,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 5,
    defaultCornerRadius: 0,
    defaultColor: '#FACC15',
    defaultStrokeColor: '#09090B',
    defaultPlacement: 'behind',
  },
  {
    kind: 'arch',
    name: 'Bagan Arch',
    category: 'shapes',
    defaultWidth: 460,
    defaultHeight: 580,
    defaultFillEnabled: false,
    defaultStrokeEnabled: true,
    defaultStrokeWidth: 4,
    defaultCornerRadius: 0,
    defaultColor: '#4C1D95',
    defaultStrokeColor: '#FDE68A',
    defaultPlacement: 'behind',
  },
  {
    kind: 'circle',
    name: 'Circle / Halo',
    category: 'shapes',
    defaultWidth: 320,
    defaultHeight: 320,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 4,
    defaultCornerRadius: 0,
    defaultColor: '#7C3AED',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'behind',
  },
  {
    kind: 'diamond',
    name: 'Diamond',
    category: 'shapes',
    defaultWidth: 220,
    defaultHeight: 220,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#7C3AED',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'behind',
  },
  {
    kind: 'starburst',
    name: 'Seal Starburst',
    category: 'shapes',
    defaultWidth: 220,
    defaultHeight: 220,
    defaultFillEnabled: true,
    defaultStrokeEnabled: false,
    defaultStrokeWidth: 3,
    defaultCornerRadius: 0,
    defaultColor: '#7C3AED',
    defaultStrokeColor: '#FFFFFF',
    defaultPlacement: 'behind',
  },
];

export function getShapeCatalogItem(kind: DecorativeShapeKind): ShapeCatalogItem {
  return SHAPE_CATALOG.find((item) => item.kind === kind) || SHAPE_CATALOG[0];
}

export function createDefaultDecoration(
  kind: DecorativeShapeKind,
  partial?: Partial<DecorativeLayer>
): DecorativeLayer {
  const meta = getShapeCatalogItem(kind);
  const isComicOrSquare =
    kind === 'speech-bubble' ||
    kind === 'thought-bubble' ||
    kind === 'comic-burst' ||
    kind === 'square-block';
  return {
    id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: meta.name,
    kind,
    x: 540,
    y: 540,
    width: meta.defaultWidth,
    height: meta.defaultHeight,
    rotation: 0,
    placement: meta.defaultPlacement,
    cornerRadius: meta.defaultCornerRadius,
    flipX: false,
    flipY: false,
    fillEnabled: meta.defaultFillEnabled,
    fillType: 'solid',
    color: meta.defaultColor,
    gradientColors: ['#A78BFA', '#6D28D9'],
    gradientAngle: 135,
    strokeEnabled: meta.defaultStrokeEnabled,
    strokeColor: meta.defaultStrokeColor,
    strokeWidth: meta.defaultStrokeWidth,
    opacity: isComicOrSquare ? 1 : meta.defaultPlacement === 'behind' ? 0.85 : 0.95,
    blendMode: 'normal',
    shadowEnabled: isComicOrSquare,
    shadowColor: isComicOrSquare ? '#09090B' : '#000000',
    shadowBlur: isComicOrSquare ? 0 : 16,
    shadowOffsetX: isComicOrSquare ? 8 : 0,
    shadowOffsetY: isComicOrSquare ? 8 : 6,
    shadowOpacity: isComicOrSquare ? 1 : 0.45,
    visible: true,
    locked: false,
    ...partial,
  };
}

function mapNormalizedPath(
  points: Array<[number, number]>,
  width: number,
  height: number
): string {
  const hw = width / 2;
  const hh = height / 2;
  return points
    .map(([nx, ny], idx) => {
      const px = ((nx / 100) * width - hw).toFixed(2);
      const py = ((ny / 100) * height - hh).toFixed(2);
      return `${idx === 0 ? 'M' : 'L'} ${px} ${py}`;
    })
    .join(' ') + ' Z';
}

function buildRoundedRectPath(w: number, h: number, radius: number): string {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.max(0, Math.min(radius, hw, hh));
  if (r <= 0.5) {
    return `M ${-hw} ${-hh} L ${hw} ${-hh} L ${hw} ${hh} L ${-hw} ${hh} Z`;
  }
  return [
    `M ${-hw + r} ${-hh}`,
    `L ${hw - r} ${-hh}`,
    `Q ${hw} ${-hh} ${hw} ${-hh + r}`,
    `L ${hw} ${hh - r}`,
    `Q ${hw} ${hh} ${hw - r} ${hh}`,
    `L ${-hw + r} ${hh}`,
    `Q ${-hw} ${hh} ${-hw} ${hh - r}`,
    `L ${-hw} ${-hh + r}`,
    `Q ${-hw} ${-hh} ${-hw + r} ${-hh}`,
    'Z',
  ].join(' ');
}

function scaleCoordX(nx: number, w: number): string {
  return ((nx / 100) * w - w / 2).toFixed(2);
}

function scaleCoordY(ny: number, h: number): string {
  return ((ny / 100) * h - h / 2).toFixed(2);
}

function buildCommaQuotePath(offsetX: number, w: number, h: number, flip180 = false): string {
  const tx = (nx: number) => scaleCoordX(flip180 ? 100 - (nx + offsetX) : nx + offsetX, w);
  const ty = (ny: number) => scaleCoordY(flip180 ? 100 - ny : ny, h);

  return [
    `M ${tx(6)} ${ty(66)}`,
    `C ${tx(6)} ${ty(42)} ${tx(16)} ${ty(22)} ${tx(33)} ${ty(14)}`,
    `L ${tx(41)} ${ty(22)}`,
    `C ${tx(29)} ${ty(30)} ${tx(25)} ${ty(40)} ${tx(25)} ${ty(50)}`,
    `C ${tx(35)} ${ty(51)} ${tx(42)} ${ty(58)} ${tx(42)} ${ty(68)}`,
    `C ${tx(42)} ${ty(78)} ${tx(34)} ${ty(86)} ${tx(24)} ${ty(86)}`,
    `C ${tx(13)} ${ty(86)} ${tx(6)} ${ty(77)} ${tx(6)} ${ty(66)}`,
    'Z',
  ].join(' ');
}

/**
 * Generates exact SVG path strings centered at (0, 0) within [-w/2..w/2, -h/2..h/2].
 * Used identically by CanvasStage (<svg><path/></svg>) and Canvas 2D export (new Path2D(d)).
 */
export function buildShapePaths(
  kind: DecorativeShapeKind,
  width: number,
  height: number,
  cornerRadius = 24
): string[] {
  const w = Math.max(8, width);
  const h = Math.max(8, height);
  const hw = w / 2;
  const hh = h / 2;

  switch (kind) {
    case 'guillemet-open': {
      return [
        mapNormalizedPath(
          [
            [8, 50],
            [42, 16],
            [51, 24],
            [25, 50],
            [51, 76],
            [42, 84],
          ],
          w,
          h
        ),
        mapNormalizedPath(
          [
            [44, 50],
            [78, 16],
            [87, 24],
            [61, 50],
            [87, 76],
            [78, 84],
          ],
          w,
          h
        ),
      ];
    }

    case 'guillemet-close': {
      return [
        mapNormalizedPath(
          [
            [13, 24],
            [22, 16],
            [56, 50],
            [22, 84],
            [13, 76],
            [39, 50],
          ],
          w,
          h
        ),
        mapNormalizedPath(
          [
            [49, 24],
            [58, 16],
            [92, 50],
            [58, 84],
            [49, 76],
            [75, 50],
          ],
          w,
          h
        ),
      ];
    }

    case 'quote-open':
      return [
        buildCommaQuotePath(0, w, h, false),
        buildCommaQuotePath(50, w, h, false),
      ];

    case 'quote-close':
      return [
        buildCommaQuotePath(0, w, h, true),
        buildCommaQuotePath(50, w, h, true),
      ];

    case 'burmese-poudma': {
      const barH = Math.max(12, h * 0.86);
      const barW = Math.max(3, Math.min(w * 0.045, barH * 0.17));
      const barGap = barW * 1.1;
      const barR = barW / 2;
      const ruleT = Math.max(2, Math.min(5, h * 0.09));
      const innerSpan = barGap + barW * 2.2;
      const tipSize = Math.max(3.5, ruleT * 1.6);

      const leftBar = (() => {
        const cx = -(barGap / 2 + barW / 2);
        const x0 = cx - barW / 2;
        const y0 = -barH / 2;
        return [
          `M ${x0 + barR} ${y0}`,
          `A ${barR} ${barR} 0 0 1 ${x0 + barW} ${y0 + barR}`,
          `L ${x0 + barW} ${y0 + barH - barR}`,
          `A ${barR} ${barR} 0 0 1 ${x0} ${y0 + barH - barR}`,
          `L ${x0} ${y0 + barR}`,
          `A ${barR} ${barR} 0 0 1 ${x0 + barR} ${y0}`,
          'Z',
        ].join(' ');
      })();

      const rightBar = (() => {
        const cx = barGap / 2 + barW / 2;
        const x0 = cx - barW / 2;
        const y0 = -barH / 2;
        return [
          `M ${x0 + barR} ${y0}`,
          `A ${barR} ${barR} 0 0 1 ${x0 + barW} ${y0 + barR}`,
          `L ${x0 + barW} ${y0 + barH - barR}`,
          `A ${barR} ${barR} 0 0 1 ${x0} ${y0 + barH - barR}`,
          `L ${x0} ${y0 + barR}`,
          `A ${barR} ${barR} 0 0 1 ${x0 + barR} ${y0}`,
          'Z',
        ].join(' ');
      })();

      const paths = [leftBar, rightBar];
      if (hw > innerSpan + tipSize * 2) {
        const leftWing = [
          `M ${-hw} 0`,
          `L ${-hw + tipSize} ${-tipSize}`,
          `L ${-hw + tipSize * 1.8} ${-ruleT / 2}`,
          `L ${-innerSpan} ${-ruleT / 2}`,
          `L ${-innerSpan} ${ruleT / 2}`,
          `L ${-hw + tipSize * 1.8} ${ruleT / 2}`,
          `L ${-hw + tipSize} ${tipSize}`,
          'Z',
        ].join(' ');
        const rightWing = [
          `M ${hw} 0`,
          `L ${hw - tipSize} ${-tipSize}`,
          `L ${hw - tipSize * 1.8} ${-ruleT / 2}`,
          `L ${innerSpan} ${-ruleT / 2}`,
          `L ${innerSpan} ${ruleT / 2}`,
          `L ${hw - tipSize * 1.8} ${ruleT / 2}`,
          `L ${hw - tipSize} ${tipSize}`,
          'Z',
        ].join(' ');
        paths.push(leftWing, rightWing);
      }
      return paths;
    }

    case 'kanote-divider': {
      const ch = Math.max(12, h * 0.88);
      const cw = Math.min(w * 0.42, ch * 1.85);
      const rT = Math.max(2, Math.min(5, h * 0.08));

      // Central lotus bud
      const centerPetal = [
        `M 0 ${-ch * 0.5}`,
        `Q ${cw * 0.26} ${-ch * 0.14} ${cw * 0.16} 0`,
        `Q ${cw * 0.26} ${ch * 0.14} 0 ${ch * 0.5}`,
        `Q ${-cw * 0.26} ${ch * 0.14} ${-cw * 0.16} 0`,
        `Q ${-cw * 0.26} ${-ch * 0.14} 0 ${-ch * 0.5}`,
        'Z',
      ].join(' ');

      // Symmetrical side kanote petals
      const leftPetal = [
        `M ${-cw * 0.2} 0`,
        `Q ${-cw * 0.34} ${-ch * 0.44} ${-cw * 0.54} ${-ch * 0.18}`,
        `Q ${-cw * 0.42} 0 ${-cw * 0.2} 0`,
        `Q ${-cw * 0.42} 0 ${-cw * 0.54} ${ch * 0.18}`,
        `Q ${-cw * 0.34} ${ch * 0.44} ${-cw * 0.2} 0`,
        'Z',
      ].join(' ');

      const rightPetal = [
        `M ${cw * 0.2} 0`,
        `Q ${cw * 0.34} ${-ch * 0.44} ${cw * 0.54} ${-ch * 0.18}`,
        `Q ${cw * 0.42} 0 ${cw * 0.2} 0`,
        `Q ${cw * 0.42} 0 ${cw * 0.54} ${ch * 0.18}`,
        `Q ${cw * 0.34} ${ch * 0.44} ${cw * 0.2} 0`,
        'Z',
      ].join(' ');

      const paths = [centerPetal, leftPetal, rightPetal];
      const wingStart = cw * 0.58;
      if (hw > wingStart + 12) {
        paths.push(
          `M ${-hw} 0 L ${-wingStart} ${-rT / 2} L ${-wingStart} ${rT / 2} Z`,
          `M ${hw} 0 L ${wingStart} ${-rT / 2} L ${wingStart} ${rT / 2} Z`
        );
      }
      return paths;
    }

    case 'pill':
      return [buildRoundedRectPath(w, h, Math.min(hw, hh))];

    case 'rounded-rect':
      return [buildRoundedRectPath(w, h, cornerRadius)];

    case 'square-block':
      return [buildRoundedRectPath(w, h, 0)];

    case 'speech-bubble': {
      const tailH = Math.max(12, Math.min(h * 0.24, 52));
      const bodyBottom = hh - tailH;
      const bodyH = Math.max(16, bodyBottom - -hh);
      const r = Math.max(0, Math.min(cornerRadius, hw * 0.45, bodyH * 0.45));
      const tailJoinLeft = Math.max(-hw + r + 4, -hw * 0.44);
      const tailJoinRight = Math.min(hw - r - 4, Math.max(tailJoinLeft + 14, -hw * 0.14));
      const tailTipX = -hw * 0.52;
      const tailTipY = hh;
      return [
        [
          `M ${(-hw + r).toFixed(2)} ${(-hh).toFixed(2)}`,
          `L ${(hw - r).toFixed(2)} ${(-hh).toFixed(2)}`,
          `Q ${hw.toFixed(2)} ${(-hh).toFixed(2)} ${hw.toFixed(2)} ${(-hh + r).toFixed(2)}`,
          `L ${hw.toFixed(2)} ${(bodyBottom - r).toFixed(2)}`,
          `Q ${hw.toFixed(2)} ${bodyBottom.toFixed(2)} ${(hw - r).toFixed(2)} ${bodyBottom.toFixed(2)}`,
          `L ${tailJoinRight.toFixed(2)} ${bodyBottom.toFixed(2)}`,
          `L ${tailTipX.toFixed(2)} ${tailTipY.toFixed(2)}`,
          `L ${tailJoinLeft.toFixed(2)} ${bodyBottom.toFixed(2)}`,
          `L ${(-hw + r).toFixed(2)} ${bodyBottom.toFixed(2)}`,
          `Q ${(-hw).toFixed(2)} ${bodyBottom.toFixed(2)} ${(-hw).toFixed(2)} ${(bodyBottom - r).toFixed(2)}`,
          `L ${(-hw).toFixed(2)} ${(-hh + r).toFixed(2)}`,
          `Q ${(-hw).toFixed(2)} ${(-hh).toFixed(2)} ${(-hw + r).toFixed(2)} ${(-hh).toFixed(2)}`,
          'Z',
        ].join(' '),
      ];
    }

    case 'thought-bubble': {
      const cloudCy = -hh * 0.14;
      const cloudRx = hw * 0.82;
      const cloudRy = hh * 0.66;
      const puffs = 10;
      const cloudSegments: string[] = [];
      for (let i = 0; i < puffs; i++) {
        const a0 = (i / puffs) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 1) / puffs) * Math.PI * 2 - Math.PI / 2;
        const aMid = (a0 + a1) / 2;
        const x0 = Math.cos(a0) * cloudRx * 0.88;
        const y0 = cloudCy + Math.sin(a0) * cloudRy * 0.88;
        const ctrlX = Math.cos(aMid) * cloudRx * 1.18;
        const ctrlY = cloudCy + Math.sin(aMid) * cloudRy * 1.18;
        const x1 = Math.cos(a1) * cloudRx * 0.88;
        const y1 = cloudCy + Math.sin(a1) * cloudRy * 0.88;
        if (i === 0) {
          cloudSegments.push(`M ${x0.toFixed(2)} ${y0.toFixed(2)}`);
        }
        cloudSegments.push(`Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`);
      }
      cloudSegments.push('Z');

      const circlePath = (cx: number, cy: number, r: number) =>
        `M ${(cx - r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx + r).toFixed(2)} ${cy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(cx - r).toFixed(2)} ${cy.toFixed(2)} Z`;

      const dot1R = Math.max(4, Math.min(w, h) * 0.068);
      const dot2R = Math.max(2.5, Math.min(w, h) * 0.042);
      const dot1 = circlePath(-hw * 0.34, hh * 0.66, dot1R);
      const dot2 = circlePath(-hw * 0.5, hh * 0.88, dot2R);

      return [cloudSegments.join(' '), dot1, dot2];
    }

    case 'comic-burst': {
      const spikes = 12;
      const total = spikes * 2;
      const verts: string[] = [];
      for (let i = 0; i < total; i++) {
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const isOuter = i % 2 === 0;
        const jitter = isOuter ? (i % 4 === 0 ? 1 : 0.9) : i % 4 === 1 ? 0.56 : 0.62;
        const px = (Math.cos(angle) * hw * jitter).toFixed(2);
        const py = (Math.sin(angle) * hh * jitter).toFixed(2);
        verts.push(`${i === 0 ? 'M' : 'L'} ${px} ${py}`);
      }
      return [`${verts.join(' ')} Z`];
    }

    case 'accent-line':
      return [buildRoundedRectPath(w, h, Math.min(cornerRadius, hh))];

    case 'arch': {
      const rx = hw;
      const ry = Math.min(hw, h * 0.62);
      return [
        [
          `M ${-hw} ${hh}`,
          `L ${-hw} ${-hh + ry}`,
          `A ${rx} ${ry} 0 0 1 ${hw} ${-hh + ry}`,
          `L ${hw} ${hh}`,
          'Z',
        ].join(' '),
      ];
    }

    case 'circle':
      return [`M ${-hw} 0 A ${hw} ${hh} 0 1 0 ${hw} 0 A ${hw} ${hh} 0 1 0 ${-hw} 0 Z`];

    case 'diamond':
      return [`M 0 ${-hh} L ${hw} 0 L 0 ${hh} L ${-hw} 0 Z`];

    case 'starburst': {
      const points = 16;
      const total = points * 2;
      const verts: string[] = [];
      for (let i = 0; i < total; i++) {
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const mult = i % 2 === 0 ? 1 : 0.82;
        const px = (Math.cos(angle) * hw * mult).toFixed(2);
        const py = (Math.sin(angle) * hh * mult).toFixed(2);
        verts.push(`${i === 0 ? 'M' : 'L'} ${px} ${py}`);
      }
      return [`${verts.join(' ')} Z`];
    }

    case 'bracket':
      return [`M ${-hw} ${hh} L ${-hw} ${-hh} L ${hw} ${-hh}`];

    default:
      return [buildRoundedRectPath(w, h, cornerRadius)];
  }
}
