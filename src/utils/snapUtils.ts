import type {
  DecorativeLayer,
  DistributeAction,
  GridConfig,
  LayerAlignAction,
  LayerBounds,
  SelectionItemRef,
  TextLayer,
} from '../types/editor';

export interface VisualRect {
  left: number;
  right: number;
  centerX: number;
  top: number;
  bottom: number;
  centerY: number;
  width: number;
  height: number;
}

export function getVisualRect(
  layer: TextLayer,
  measured?: LayerBounds
): VisualRect {
  const estHeight = Math.max(
    layer.fontSize * layer.lineHeight,
    (layer.text.split('\n').length || 1) * layer.fontSize * layer.lineHeight
  );
  const w = measured?.width ?? layer.width;
  const h = measured?.height ?? estHeight;

  let left: number;
  if (layer.textAlign === 'left') {
    left = layer.x - layer.width / 2;
  } else if (layer.textAlign === 'right') {
    left = layer.x + layer.width / 2 - w;
  } else {
    left = layer.x - w / 2;
  }

  const right = left + w;
  const centerX = left + w / 2;
  const top = layer.y - h / 2;
  const bottom = layer.y + h / 2;
  const centerY = layer.y;

  return { left, right, centerX, top, bottom, centerY, width: w, height: h };
}

export function getDecorationRect(shape: DecorativeLayer): VisualRect {
  const w = shape.width;
  const h = shape.height;
  return {
    left: shape.x - w / 2,
    right: shape.x + w / 2,
    centerX: shape.x,
    top: shape.y - h / 2,
    bottom: shape.y + h / 2,
    centerY: shape.y,
    width: w,
    height: h,
  };
}

export function rectsIntersect(a: VisualRect, b: VisualRect): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function getCombinedRect(rects: VisualRect[]): VisualRect | null {
  if (rects.length === 0) return null;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const r of rects) {
    if (r.left < left) left = r.left;
    if (r.right > right) right = r.right;
    if (r.top < top) top = r.top;
    if (r.bottom > bottom) bottom = r.bottom;
  }
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return {
    left,
    right,
    centerX: left + width / 2,
    top,
    bottom,
    centerY: top + height / 2,
    width,
    height,
  };
}

export interface SnapGuideLine {
  orientation: 'vertical' | 'horizontal';
  position: number;
  kind: 'canvas-center' | 'layer' | 'grid';
  spanStart?: number;
  spanEnd?: number;
}

function snapRectToTargets(args: {
  movingRect: VisualRect;
  proposedX: number;
  proposedY: number;
  canvasWidth: number;
  canvasHeight: number;
  targetRects: VisualRect[];
  grid: GridConfig;
  threshold: number;
}): {
  x: number;
  y: number;
  dxSnap: number;
  dySnap: number;
  guides: SnapGuideLine[];
} {
  const {
    movingRect,
    proposedX,
    proposedY,
    canvasWidth,
    canvasHeight,
    targetRects,
    grid,
    threshold,
  } = args;

  let bestXDelta: number | null = null;
  let bestXDist = threshold;
  let bestXGuide: SnapGuideLine | null = null;

  let bestYDelta: number | null = null;
  let bestYDist = threshold;
  let bestYGuide: SnapGuideLine | null = null;

  const trySnapX = (
    targetPos: number,
    sourcePos: number,
    kind: SnapGuideLine['kind'],
    spanStart?: number,
    spanEnd?: number
  ) => {
    const dist = Math.abs(targetPos - sourcePos);
    if (dist < bestXDist) {
      bestXDist = dist;
      bestXDelta = targetPos - sourcePos;
      bestXGuide = {
        orientation: 'vertical',
        position: targetPos,
        kind,
        spanStart,
        spanEnd,
      };
    }
  };

  const trySnapY = (
    targetPos: number,
    sourcePos: number,
    kind: SnapGuideLine['kind'],
    spanStart?: number,
    spanEnd?: number
  ) => {
    const dist = Math.abs(targetPos - sourcePos);
    if (dist < bestYDist) {
      bestYDist = dist;
      bestYDelta = targetPos - sourcePos;
      bestYGuide = {
        orientation: 'horizontal',
        position: targetPos,
        kind,
        spanStart,
        spanEnd,
      };
    }
  };

  // 1. Canvas Center Snap
  trySnapX(canvasWidth / 2, movingRect.centerX, 'canvas-center', 0, canvasHeight);
  trySnapY(canvasHeight / 2, movingRect.centerY, 'canvas-center', 0, canvasWidth);

  // 2. Grid & Safe Margin Snap
  if (grid.enabled && grid.snapToGrid) {
    for (let c = 1; c < grid.columns; c++) {
      const gx = (c / grid.columns) * canvasWidth;
      trySnapX(gx, movingRect.centerX, 'grid', 0, canvasHeight);
      trySnapX(gx, movingRect.left, 'grid', 0, canvasHeight);
      trySnapX(gx, movingRect.right, 'grid', 0, canvasHeight);
    }
    for (let r = 1; r < grid.rows; r++) {
      const gy = (r / grid.rows) * canvasHeight;
      trySnapY(gy, movingRect.centerY, 'grid', 0, canvasWidth);
      trySnapY(gy, movingRect.top, 'grid', 0, canvasWidth);
      trySnapY(gy, movingRect.bottom, 'grid', 0, canvasWidth);
    }

    if (grid.showSafeMargin) {
      const pad = Math.round((Math.min(canvasWidth, canvasHeight) * grid.safeMarginPercent) / 100);
      trySnapX(pad, movingRect.left, 'grid', 0, canvasHeight);
      trySnapX(canvasWidth - pad, movingRect.right, 'grid', 0, canvasHeight);
      trySnapY(pad, movingRect.top, 'grid', 0, canvasWidth);
      trySnapY(canvasHeight - pad, movingRect.bottom, 'grid', 0, canvasWidth);
    }
  }

  // 3. Layer-to-Layer Snapping
  if (grid.snapToLayers) {
    for (const otherRect of targetRects) {
      const spanMinY = Math.min(movingRect.top, otherRect.top) - 16;
      const spanMaxY = Math.max(movingRect.bottom, otherRect.bottom) + 16;
      const spanMinX = Math.min(movingRect.left, otherRect.left) - 16;
      const spanMaxX = Math.max(movingRect.right, otherRect.right) + 16;

      trySnapX(otherRect.centerX, movingRect.centerX, 'layer', spanMinY, spanMaxY);
      trySnapX(otherRect.left, movingRect.left, 'layer', spanMinY, spanMaxY);
      trySnapX(otherRect.right, movingRect.right, 'layer', spanMinY, spanMaxY);
      trySnapX(otherRect.left, movingRect.right, 'layer', spanMinY, spanMaxY);
      trySnapX(otherRect.right, movingRect.left, 'layer', spanMinY, spanMaxY);

      trySnapY(otherRect.centerY, movingRect.centerY, 'layer', spanMinX, spanMaxX);
      trySnapY(otherRect.top, movingRect.top, 'layer', spanMinX, spanMaxX);
      trySnapY(otherRect.bottom, movingRect.bottom, 'layer', spanMinX, spanMaxX);
      trySnapY(otherRect.top, movingRect.bottom, 'layer', spanMinX, spanMaxX);
      trySnapY(otherRect.bottom, movingRect.top, 'layer', spanMinX, spanMaxX);
    }
  }

  const dxSnap = bestXDelta ?? 0;
  const dySnap = bestYDelta ?? 0;
  const finalX = proposedX + dxSnap;
  const finalY = proposedY + dySnap;

  const guides: SnapGuideLine[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    x: Math.round(finalX),
    y: Math.round(finalY),
    dxSnap,
    dySnap,
    guides,
  };
}

export function computeSnappedPosition(args: {
  layer: TextLayer;
  proposedX: number;
  proposedY: number;
  canvasWidth: number;
  canvasHeight: number;
  otherLayers: TextLayer[];
  decorations?: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
  grid: GridConfig;
  threshold: number;
}): {
  x: number;
  y: number;
  guides: SnapGuideLine[];
} {
  const {
    layer,
    proposedX,
    proposedY,
    canvasWidth,
    canvasHeight,
    otherLayers,
    decorations = [],
    measuredBounds,
    grid,
    threshold,
  } = args;

  const movingLayer: TextLayer = { ...layer, x: proposedX, y: proposedY };
  const movingRect = getVisualRect(movingLayer, measuredBounds.get(layer.id));

  const targetRects: VisualRect[] = [
    ...otherLayers
      .filter((o) => o.visible && o.id !== layer.id)
      .map((o) => getVisualRect(o, measuredBounds.get(o.id))),
    ...decorations.filter((d) => d.visible).map((d) => getDecorationRect(d)),
  ];

  const res = snapRectToTargets({
    movingRect,
    proposedX,
    proposedY,
    canvasWidth,
    canvasHeight,
    targetRects,
    grid,
    threshold,
  });

  return { x: res.x, y: res.y, guides: res.guides };
}

export function computeSnappedDecorationPosition(args: {
  shape: DecorativeLayer;
  proposedX: number;
  proposedY: number;
  canvasWidth: number;
  canvasHeight: number;
  layers: TextLayer[];
  otherDecorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
  grid: GridConfig;
  threshold: number;
}): {
  x: number;
  y: number;
  guides: SnapGuideLine[];
} {
  const {
    shape,
    proposedX,
    proposedY,
    canvasWidth,
    canvasHeight,
    layers,
    otherDecorations,
    measuredBounds,
    grid,
    threshold,
  } = args;

  const movingRect = getDecorationRect({ ...shape, x: proposedX, y: proposedY });

  const targetRects: VisualRect[] = [
    ...layers
      .filter((l) => l.visible)
      .map((l) => getVisualRect(l, measuredBounds.get(l.id))),
    ...otherDecorations
      .filter((d) => d.visible && d.id !== shape.id)
      .map((d) => getDecorationRect(d)),
  ];

  const res = snapRectToTargets({
    movingRect,
    proposedX,
    proposedY,
    canvasWidth,
    canvasHeight,
    targetRects,
    grid,
    threshold,
  });

  return { x: res.x, y: res.y, guides: res.guides };
}

export function computeSnappedGroupDelta(args: {
  selectedItems: SelectionItemRef[];
  proposedDx: number;
  proposedDy: number;
  origPositions: Map<string, { x: number; y: number }>;
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
  canvasWidth: number;
  canvasHeight: number;
  grid: GridConfig;
  threshold: number;
}): {
  dx: number;
  dy: number;
  guides: SnapGuideLine[];
} {
  const {
    selectedItems,
    proposedDx,
    proposedDy,
    origPositions,
    layers,
    decorations,
    measuredBounds,
    canvasWidth,
    canvasHeight,
    grid,
    threshold,
  } = args;

  const selectedKeys = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
  const movingRects: VisualRect[] = [];
  const targetRects: VisualRect[] = [];

  for (const layer of layers) {
    if (!layer.visible) continue;
    const key = `text:${layer.id}`;
    if (selectedKeys.has(key)) {
      if (!layer.locked) {
        const orig = origPositions.get(key) ?? { x: layer.x, y: layer.y };
        movingRects.push(
          getVisualRect(
            { ...layer, x: orig.x + proposedDx, y: orig.y + proposedDy },
            measuredBounds.get(layer.id)
          )
        );
      }
    } else {
      targetRects.push(getVisualRect(layer, measuredBounds.get(layer.id)));
    }
  }

  for (const shape of decorations) {
    if (!shape.visible) continue;
    const key = `shape:${shape.id}`;
    if (selectedKeys.has(key)) {
      if (!shape.locked) {
        const orig = origPositions.get(key) ?? { x: shape.x, y: shape.y };
        movingRects.push(
          getDecorationRect({
            ...shape,
            x: orig.x + proposedDx,
            y: orig.y + proposedDy,
          })
        );
      }
    } else {
      targetRects.push(getDecorationRect(shape));
    }
  }

  const groupRect = getCombinedRect(movingRects);
  if (!groupRect) {
    return { dx: Math.round(proposedDx), dy: Math.round(proposedDy), guides: [] };
  }

  const res = snapRectToTargets({
    movingRect: groupRect,
    proposedX: proposedDx,
    proposedY: proposedDy,
    canvasWidth,
    canvasHeight,
    targetRects,
    grid,
    threshold,
  });

  return {
    dx: Math.round(proposedDx + res.dxSnap),
    dy: Math.round(proposedDy + res.dySnap),
    guides: res.guides,
  };
}

export function computeAlignedPosition(args: {
  layer: TextLayer;
  action: LayerAlignAction;
  canvasWidth: number;
  canvasHeight: number;
  measured?: LayerBounds;
  safeMarginPx?: number;
}): { x: number; y: number } {
  const { layer, action, canvasWidth, canvasHeight, measured, safeMarginPx = 0 } = args;
  const rect = getVisualRect(layer, measured);

  let nextX = layer.x;
  let nextY = layer.y;

  const leftToAnchor = layer.x - rect.left;
  const rightToAnchor = layer.x - rect.right;
  const centerToAnchor = layer.x - rect.centerX;

  switch (action) {
    case 'left':
      nextX = safeMarginPx + leftToAnchor;
      break;
    case 'center-h':
      nextX = canvasWidth / 2 + centerToAnchor;
      break;
    case 'right':
      nextX = canvasWidth - safeMarginPx + rightToAnchor;
      break;
    case 'top':
      nextY = safeMarginPx + rect.height / 2;
      break;
    case 'middle-v':
      nextY = canvasHeight / 2;
      break;
    case 'bottom':
      nextY = canvasHeight - safeMarginPx - rect.height / 2;
      break;
  }

  return {
    x: Math.round(nextX),
    y: Math.round(nextY),
  };
}

export function computeAlignedDecorationPosition(args: {
  shape: DecorativeLayer;
  action: LayerAlignAction;
  canvasWidth: number;
  canvasHeight: number;
  safeMarginPx?: number;
}): { x: number; y: number } {
  const { shape, action, canvasWidth, canvasHeight, safeMarginPx = 0 } = args;
  let nextX = shape.x;
  let nextY = shape.y;

  switch (action) {
    case 'left':
      nextX = safeMarginPx + shape.width / 2;
      break;
    case 'center-h':
      nextX = canvasWidth / 2;
      break;
    case 'right':
      nextX = canvasWidth - safeMarginPx - shape.width / 2;
      break;
    case 'top':
      nextY = safeMarginPx + shape.height / 2;
      break;
    case 'middle-v':
      nextY = canvasHeight / 2;
      break;
    case 'bottom':
      nextY = canvasHeight - safeMarginPx - shape.height / 2;
      break;
  }

  return {
    x: Math.round(nextX),
    y: Math.round(nextY),
  };
}

interface ResolvedSelectionItem {
  kind: 'text' | 'shape';
  id: string;
  x: number;
  y: number;
  rect: VisualRect;
  offsetX: number;
  offsetY: number;
}

function resolveUnlockedItems(args: {
  selectedItems: SelectionItemRef[];
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
}): ResolvedSelectionItem[] {
  const { selectedItems, layers, decorations, measuredBounds } = args;
  const resolved: ResolvedSelectionItem[] = [];
  const seen = new Set<string>();

  for (const ref of selectedItems) {
    const key = `${ref.kind}:${ref.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (ref.kind === 'text') {
      const l = layers.find((item) => item.id === ref.id);
      if (!l || l.locked) continue;
      const rect = getVisualRect(l, measuredBounds.get(l.id));
      resolved.push({
        kind: 'text',
        id: l.id,
        x: l.x,
        y: l.y,
        rect,
        offsetX: rect.centerX - l.x,
        offsetY: rect.centerY - l.y,
      });
    } else {
      const d = decorations.find((item) => item.id === ref.id);
      if (!d || d.locked) continue;
      const rect = getDecorationRect(d);
      resolved.push({
        kind: 'shape',
        id: d.id,
        x: d.x,
        y: d.y,
        rect,
        offsetX: 0,
        offsetY: 0,
      });
    }
  }

  return resolved;
}

export function computeAlignedMultiPositions(args: {
  selectedItems: SelectionItemRef[];
  action: LayerAlignAction;
  target: 'selection' | 'canvas';
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
  canvasWidth: number;
  canvasHeight: number;
  safeMarginPx?: number;
}): Map<string, { x: number; y: number }> {
  const {
    selectedItems,
    action,
    target,
    layers,
    decorations,
    measuredBounds,
    canvasWidth,
    canvasHeight,
    safeMarginPx = 0,
  } = args;

  const resolved = resolveUnlockedItems({
    selectedItems,
    layers,
    decorations,
    measuredBounds,
  });
  const updates = new Map<string, { x: number; y: number }>();
  if (resolved.length === 0) return updates;

  const bounds =
    target === 'selection'
      ? getCombinedRect(resolved.map((r) => r.rect))
      : {
          left: safeMarginPx,
          right: canvasWidth - safeMarginPx,
          centerX: canvasWidth / 2,
          top: safeMarginPx,
          bottom: canvasHeight - safeMarginPx,
          centerY: canvasHeight / 2,
          width: canvasWidth - safeMarginPx * 2,
          height: canvasHeight - safeMarginPx * 2,
        };

  if (!bounds) return updates;

  for (const item of resolved) {
    let nextX = item.x;
    let nextY = item.y;

    switch (action) {
      case 'left':
        nextX = bounds.left + item.rect.width / 2 - item.offsetX;
        break;
      case 'center-h':
        nextX = bounds.centerX - item.offsetX;
        break;
      case 'right':
        nextX = bounds.right - item.rect.width / 2 - item.offsetX;
        break;
      case 'top':
        nextY = bounds.top + item.rect.height / 2 - item.offsetY;
        break;
      case 'middle-v':
        nextY = bounds.centerY - item.offsetY;
        break;
      case 'bottom':
        nextY = bounds.bottom - item.rect.height / 2 - item.offsetY;
        break;
    }

    updates.set(`${item.kind}:${item.id}`, {
      x: Math.round(nextX),
      y: Math.round(nextY),
    });
  }

  return updates;
}

export function computeDistributedPositions(args: {
  selectedItems: SelectionItemRef[];
  action: DistributeAction;
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
}): Map<string, { x: number; y: number }> {
  const { selectedItems, action, layers, decorations, measuredBounds } = args;
  const resolved = resolveUnlockedItems({
    selectedItems,
    layers,
    decorations,
    measuredBounds,
  });
  const updates = new Map<string, { x: number; y: number }>();
  if (resolved.length < 3) return updates;

  const isHorizontal = action === 'space-h' || action === 'center-h';
  const sorted = [...resolved].sort((a, b) =>
    isHorizontal ? a.rect.centerX - b.rect.centerX : a.rect.centerY - b.rect.centerY
  );

  if (action === 'space-h') {
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const totalSpan = last.rect.right - first.rect.left;
    const sumWidths = sorted.reduce((acc, item) => acc + item.rect.width, 0);
    const gap = (totalSpan - sumWidths) / (sorted.length - 1);

    let cursor = first.rect.left;
    for (const item of sorted) {
      const nextX = cursor + item.rect.width / 2 - item.offsetX;
      updates.set(`${item.kind}:${item.id}`, {
        x: Math.round(nextX),
        y: item.y,
      });
      cursor += item.rect.width + gap;
    }
  } else if (action === 'space-v') {
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const totalSpan = last.rect.bottom - first.rect.top;
    const sumHeights = sorted.reduce((acc, item) => acc + item.rect.height, 0);
    const gap = (totalSpan - sumHeights) / (sorted.length - 1);

    let cursor = first.rect.top;
    for (const item of sorted) {
      const nextY = cursor + item.rect.height / 2 - item.offsetY;
      updates.set(`${item.kind}:${item.id}`, {
        x: item.x,
        y: Math.round(nextY),
      });
      cursor += item.rect.height + gap;
    }
  } else if (action === 'center-h') {
    const startCenter = sorted[0].rect.centerX;
    const endCenter = sorted[sorted.length - 1].rect.centerX;
    const step = (endCenter - startCenter) / (sorted.length - 1);

    sorted.forEach((item, idx) => {
      const targetCenter = startCenter + idx * step;
      updates.set(`${item.kind}:${item.id}`, {
        x: Math.round(targetCenter - item.offsetX),
        y: item.y,
      });
    });
  } else if (action === 'center-v') {
    const startCenter = sorted[0].rect.centerY;
    const endCenter = sorted[sorted.length - 1].rect.centerY;
    const step = (endCenter - startCenter) / (sorted.length - 1);

    sorted.forEach((item, idx) => {
      const targetCenter = startCenter + idx * step;
      updates.set(`${item.kind}:${item.id}`, {
        x: item.x,
        y: Math.round(targetCenter - item.offsetY),
      });
    });
  }

  return updates;
}

export function computeUniformGapPositions(args: {
  selectedItems: SelectionItemRef[];
  axis: 'horizontal' | 'vertical';
  gapPx: number;
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  measuredBounds: Map<string, LayerBounds>;
}): Map<string, { x: number; y: number }> {
  const { selectedItems, axis, gapPx, layers, decorations, measuredBounds } = args;
  const resolved = resolveUnlockedItems({
    selectedItems,
    layers,
    decorations,
    measuredBounds,
  });
  const updates = new Map<string, { x: number; y: number }>();
  if (resolved.length < 2) return updates;

  const groupRect = getCombinedRect(resolved.map((r) => r.rect));
  if (!groupRect) return updates;

  const sorted = [...resolved].sort((a, b) =>
    axis === 'horizontal'
      ? a.rect.centerX - b.rect.centerX
      : a.rect.centerY - b.rect.centerY
  );

  if (axis === 'horizontal') {
    const sumWidths = sorted.reduce((acc, item) => acc + item.rect.width, 0);
    const totalW = sumWidths + gapPx * (sorted.length - 1);
    let cursor = groupRect.centerX - totalW / 2;

    for (const item of sorted) {
      const nextX = cursor + item.rect.width / 2 - item.offsetX;
      updates.set(`${item.kind}:${item.id}`, {
        x: Math.round(nextX),
        y: item.y,
      });
      cursor += item.rect.width + gapPx;
    }
  } else {
    const sumHeights = sorted.reduce((acc, item) => acc + item.rect.height, 0);
    const totalH = sumHeights + gapPx * (sorted.length - 1);
    let cursor = groupRect.centerY - totalH / 2;

    for (const item of sorted) {
      const nextY = cursor + item.rect.height / 2 - item.offsetY;
      updates.set(`${item.kind}:${item.id}`, {
        x: item.x,
        y: Math.round(nextY),
      });
      cursor += item.rect.height + gapPx;
    }
  }

  return updates;
}
