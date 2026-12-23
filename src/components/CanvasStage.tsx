import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type {
  BackgroundConfig,
  DecorativeLayer,
  EditorState,
  FontItem,
  GridConfig,
  LayerBounds,
  SelectionItemRef,
  TextLayer,
} from '../types/editor';
import { buildLayerFontFamily } from '../services/fontService';
import { hexToRgba, isLightHex } from '../utils/canvasRenderer';
import { computeCurvedArcGeometry } from '../utils/curvedText';
import { buildShapePaths, getShapeCatalogItem } from '../utils/shapeRenderer';
import {
  computeSnappedDecorationPosition,
  computeSnappedGroupDelta,
  computeSnappedPosition,
  getCombinedRect,
  getDecorationRect,
  getVisualRect,
  rectsIntersect,
  type SnapGuideLine,
  type VisualRect,
} from '../utils/snapUtils';

interface CanvasStageProps {
  editorState: EditorState;
  fonts: FontItem[];
  grid: GridConfig;
  zoom: number;
  fitZoom: number;
  editingLayerId: string | null;
  measuredBoundsRef: React.MutableRefObject<Map<string, LayerBounds>>;
  onSetEditingLayerId: (id: string | null) => void;
  onSetSelectionItems: (items: SelectionItemRef[]) => void;
  onToggleItemSelection: (kind: 'text' | 'shape', id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>, options?: { record?: boolean }) => void;
  onUpdateDecoration: (
    id: string,
    patch: Partial<DecorativeLayer>,
    options?: { record?: boolean }
  ) => void;
  onMoveSelectionPositions: (
    updates: Map<string, { x: number; y: number }>,
    options?: { record?: boolean }
  ) => void;
  onCommitSnapshot: (snapshot: EditorState) => void;
  onFitZoomMeasured: (fitScale: number) => void;
}

type DragMode =
  | { type: 'move'; layerId: string; startX: number; startY: number; origX: number; origY: number; snapshot: EditorState }
  | {
      type: 'move-group';
      startX: number;
      startY: number;
      hasMoved: boolean;
      clickedItem: SelectionItemRef;
      origPositions: Map<string, { x: number; y: number }>;
      snapshot: EditorState;
    }
  | {
      type: 'touch-tap';
      startClientX: number;
      startClientY: number;
      moved: boolean;
    }
  | {
      type: 'marquee';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      active: boolean;
      shiftKey: boolean;
      initialSelection: SelectionItemRef[];
    }
  | {
      type: 'scale';
      layerId: string;
      corner: string;
      startX: number;
      startY: number;
      origFontSize: number;
      origWidth: number;
      snapshot: EditorState;
    }
  | { type: 'width'; layerId: string; side: 'left' | 'right'; startX: number; origWidth: number; snapshot: EditorState }
  | { type: 'rotate'; layerId: string; centerX: number; centerY: number; startAngle: number; origRotation: number; snapshot: EditorState }
  | { type: 'move-shape'; shapeId: string; startX: number; startY: number; origX: number; origY: number; snapshot: EditorState }
  | {
      type: 'scale-shape';
      shapeId: string;
      corner: string;
      startX: number;
      startY: number;
      origWidth: number;
      origHeight: number;
      snapshot: EditorState;
    }
  | { type: 'width-shape'; shapeId: string; side: 'left' | 'right'; startX: number; origWidth: number; snapshot: EditorState }
  | { type: 'height-shape'; shapeId: string; side: 'top' | 'bottom'; startY: number; origHeight: number; snapshot: EditorState }
  | { type: 'rotate-shape'; shapeId: string; centerX: number; centerY: number; startAngle: number; origRotation: number; snapshot: EditorState };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  editorState,
  fonts,
  grid,
  zoom,
  editingLayerId,
  measuredBoundsRef,
  onSetEditingLayerId,
  onSetSelectionItems,
  onToggleItemSelection,
  onUpdateLayer,
  onUpdateDecoration,
  onMoveSelectionPositions,
  onCommitSnapshot,
  onFitZoomMeasured,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragMode | null>(null);
  const lastTouchTapRef = useRef<{ layerId: string; time: number } | null>(null);
  const [isCompactCanvas, setIsCompactCanvas] = useState(false);
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [liveBadge, setLiveBadge] = useState<string | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const {
    background,
    layers,
    selectedLayerId,
    decorations,
    selectedDecorationId,
    selectedItems,
    border,
    watermark,
  } = editorState;

  const selectedKeySet = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
  const isMultiSelected = selectedItems.length >= 2;

  // Measure viewport to compute ideal fit zoom whenever artboard dimensions or viewport size change
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const isSmall = rect.width < 640;
      const isCoarse =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      setIsCompactCanvas(isSmall || isCoarse);
      const padX = isSmall ? 24 : 64;
      const padY = isSmall ? 24 : 64;
      const availW = Math.max(200, rect.width - padX);
      const availH = Math.max(200, rect.height - padY);
      const scale = Math.min(availW / background.canvasWidth, availH / background.canvasHeight, 1);
      onFitZoomMeasured(Number(scale.toFixed(3)));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [background.canvasWidth, background.canvasHeight, onFitZoomMeasured]);

  // Global pointer move/up handlers for smooth dragging, group dragging, marquee selection, snapping, scaling, width resizing, and rotation
  useEffect(() => {
    const clientToArtboard = (clientX: number, clientY: number) => {
      const rect = artboardRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left) / zoom,
        y: (clientY - rect.top) / zoom,
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === 'touch-tap') {
        const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
        if (dist >= 8) {
          drag.moved = true;
        }
      } else if (drag.type === 'marquee') {
        const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
        const pt = clientToArtboard(e.clientX, e.clientY);
        drag.curX = pt.x;
        drag.curY = pt.y;
        if (!drag.active && dist >= 4) {
          drag.active = true;
        }
        if (drag.active) {
          const left = Math.min(drag.startX, pt.x);
          const top = Math.min(drag.startY, pt.y);
          const width = Math.abs(pt.x - drag.startX);
          const height = Math.abs(pt.y - drag.startY);
          setMarqueeBox({ left, top, width, height });
        }
      } else if (drag.type === 'move-group') {
        const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (!drag.hasMoved && dist < 3) return;
        drag.hasMoved = true;

        const proposedDx = (e.clientX - drag.startX) / zoom;
        const proposedDy = (e.clientY - drag.startY) / zoom;

        const snapped = computeSnappedGroupDelta({
          selectedItems,
          proposedDx,
          proposedDy,
          origPositions: drag.origPositions,
          layers,
          decorations,
          measuredBounds: measuredBoundsRef.current,
          canvasWidth: background.canvasWidth,
          canvasHeight: background.canvasHeight,
          grid,
          threshold: 8 / zoom,
        });

        const updates = new Map<string, { x: number; y: number }>();
        drag.origPositions.forEach((orig, key) => {
          updates.set(key, {
            x: orig.x + snapped.dx,
            y: orig.y + snapped.dy,
          });
        });

        setSnapGuides(snapped.guides);
        setLiveBadge(
          `${snapped.dx >= 0 ? `+${snapped.dx}` : snapped.dx}, ${
            snapped.dy >= 0 ? `+${snapped.dy}` : snapped.dy
          }`
        );
        onMoveSelectionPositions(updates, { record: false });
      } else if (drag.type === 'move') {
        const dx = (e.clientX - drag.startX) / zoom;
        const dy = (e.clientY - drag.startY) / zoom;
        const proposedX = drag.origX + dx;
        const proposedY = drag.origY + dy;

        const movingLayer = layers.find((l) => l.id === drag.layerId);
        if (!movingLayer) return;

        const snapped = computeSnappedPosition({
          layer: movingLayer,
          proposedX,
          proposedY,
          canvasWidth: background.canvasWidth,
          canvasHeight: background.canvasHeight,
          otherLayers: layers,
          decorations,
          measuredBounds: measuredBoundsRef.current,
          grid,
          threshold: 8 / zoom,
        });

        setSnapGuides(snapped.guides);
        setLiveBadge(`${snapped.x}, ${snapped.y}`);
        onUpdateLayer(drag.layerId, { x: snapped.x, y: snapped.y }, { record: false });
      } else if (drag.type === 'scale') {
        const dx = (e.clientX - drag.startX) / zoom;
        const dy = (e.clientY - drag.startY) / zoom;
        const signX = drag.corner.includes('r') ? 1 : -1;
        const signY = drag.corner.includes('b') ? 1 : -1;
        const delta = (dx * signX + dy * signY) * 0.5;
        const scaleFactor = Math.max(0.25, (drag.origWidth + delta * 2) / drag.origWidth);
        const nextFontSize = Math.max(12, Math.min(320, Math.round(drag.origFontSize * scaleFactor)));
        const nextWidth = Math.max(120, Math.min(background.canvasWidth * 1.5, Math.round(drag.origWidth * scaleFactor)));

        setLiveBadge(`${nextFontSize} px`);
        onUpdateLayer(drag.layerId, { fontSize: nextFontSize, width: nextWidth }, { record: false });
      } else if (drag.type === 'width') {
        const dx = (e.clientX - drag.startX) / zoom;
        const multiplier = drag.side === 'right' ? 2 : -2;
        const nextWidth = Math.max(120, Math.min(background.canvasWidth * 1.6, Math.round(drag.origWidth + dx * multiplier)));
        setLiveBadge(`W ${nextWidth} px`);
        onUpdateLayer(drag.layerId, { width: nextWidth }, { record: false });
      } else if (drag.type === 'rotate') {
        const angle = Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX) * (180 / Math.PI);
        let nextRotation = Math.round(drag.origRotation + (angle - drag.startAngle));
        for (const cardinal of [-180, -90, 0, 90, 180]) {
          if (Math.abs(nextRotation - cardinal) <= 3) {
            nextRotation = cardinal;
            break;
          }
        }
        setLiveBadge(`${nextRotation}°`);
        onUpdateLayer(drag.layerId, { rotation: nextRotation }, { record: false });
      } else if (drag.type === 'move-shape') {
        const dx = (e.clientX - drag.startX) / zoom;
        const dy = (e.clientY - drag.startY) / zoom;
        const proposedX = drag.origX + dx;
        const proposedY = drag.origY + dy;

        const movingShape = decorations.find((d) => d.id === drag.shapeId);
        if (!movingShape) return;

        const snapped = computeSnappedDecorationPosition({
          shape: movingShape,
          proposedX,
          proposedY,
          canvasWidth: background.canvasWidth,
          canvasHeight: background.canvasHeight,
          layers,
          otherDecorations: decorations,
          measuredBounds: measuredBoundsRef.current,
          grid,
          threshold: 8 / zoom,
        });

        setSnapGuides(snapped.guides);
        setLiveBadge(`${snapped.x}, ${snapped.y}`);
        onUpdateDecoration(drag.shapeId, { x: snapped.x, y: snapped.y }, { record: false });
      } else if (drag.type === 'scale-shape') {
        const dx = (e.clientX - drag.startX) / zoom;
        const dy = (e.clientY - drag.startY) / zoom;
        const signX = drag.corner.includes('r') ? 1 : -1;
        const signY = drag.corner.includes('b') ? 1 : -1;
        const delta = (dx * signX + dy * signY) * 0.5;
        const baseSpan = Math.max(40, Math.max(drag.origWidth, drag.origHeight));
        const scaleFactor = Math.max(0.15, (baseSpan + delta * 2) / baseSpan);
        const nextWidth = Math.max(
          16,
          Math.min(background.canvasWidth * 1.8, Math.round(drag.origWidth * scaleFactor))
        );
        const nextHeight = Math.max(
          6,
          Math.min(background.canvasHeight * 1.8, Math.round(drag.origHeight * scaleFactor))
        );

        setLiveBadge(`${nextWidth} × ${nextHeight}`);
        onUpdateDecoration(
          drag.shapeId,
          { width: nextWidth, height: nextHeight },
          { record: false }
        );
      } else if (drag.type === 'width-shape') {
        const dx = (e.clientX - drag.startX) / zoom;
        const multiplier = drag.side === 'right' ? 2 : -2;
        const nextWidth = Math.max(
          16,
          Math.min(background.canvasWidth * 1.8, Math.round(drag.origWidth + dx * multiplier))
        );
        setLiveBadge(`W ${nextWidth} px`);
        onUpdateDecoration(drag.shapeId, { width: nextWidth }, { record: false });
      } else if (drag.type === 'height-shape') {
        const dy = (e.clientY - drag.startY) / zoom;
        const multiplier = drag.side === 'bottom' ? 2 : -2;
        const nextHeight = Math.max(
          6,
          Math.min(background.canvasHeight * 1.8, Math.round(drag.origHeight + dy * multiplier))
        );
        setLiveBadge(`H ${nextHeight} px`);
        onUpdateDecoration(drag.shapeId, { height: nextHeight }, { record: false });
      } else if (drag.type === 'rotate-shape') {
        const angle = Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX) * (180 / Math.PI);
        let nextRotation = Math.round(drag.origRotation + (angle - drag.startAngle));
        for (const cardinal of [-180, -90, 0, 90, 180]) {
          if (Math.abs(nextRotation - cardinal) <= 3) {
            nextRotation = cardinal;
            break;
          }
        }
        setLiveBadge(`${nextRotation}°`);
        onUpdateDecoration(drag.shapeId, { rotation: nextRotation }, { record: false });
      }
    };

    const handlePointerUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setSnapGuides([]);
      setLiveBadge(null);

      if (drag.type === 'touch-tap') {
        if (!drag.moved) {
          onSetSelectionItems([]);
          onSetEditingLayerId(null);
        }
        return;
      }

      if (drag.type === 'marquee') {
        setMarqueeBox(null);
        if (!drag.active) {
          if (!drag.shiftKey) {
            onSetSelectionItems([]);
            onSetEditingLayerId(null);
          }
          return;
        }

        const left = Math.min(drag.startX, drag.curX);
        const right = Math.max(drag.startX, drag.curX);
        const top = Math.min(drag.startY, drag.curY);
        const bottom = Math.max(drag.startY, drag.curY);
        const selRect: VisualRect = {
          left,
          right,
          centerX: (left + right) / 2,
          top,
          bottom,
          centerY: (top + bottom) / 2,
          width: right - left,
          height: bottom - top,
        };

        const hits: SelectionItemRef[] = [];
        for (const l of layers) {
          if (!l.visible) continue;
          const r = getVisualRect(l, measuredBoundsRef.current.get(l.id));
          if (rectsIntersect(r, selRect)) {
            hits.push({ kind: 'text', id: l.id });
          }
        }
        for (const d of decorations) {
          if (!d.visible) continue;
          const r = getDecorationRect(d);
          if (rectsIntersect(r, selRect)) {
            hits.push({ kind: 'shape', id: d.id });
          }
        }

        if (drag.shiftKey) {
          const merged = [...drag.initialSelection];
          const existingKeys = new Set(merged.map((i) => `${i.kind}:${i.id}`));
          for (const h of hits) {
            const k = `${h.kind}:${h.id}`;
            if (!existingKeys.has(k)) {
              merged.push(h);
              existingKeys.add(k);
            }
          }
          onSetSelectionItems(merged);
        } else {
          onSetSelectionItems(hits);
        }
        onSetEditingLayerId(null);
        return;
      }

      if (drag.type === 'move-group') {
        if (!drag.hasMoved) {
          onSetSelectionItems([drag.clickedItem]);
          return;
        }
        onCommitSnapshot(drag.snapshot);
        return;
      }

      onCommitSnapshot(drag.snapshot);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    zoom,
    background.canvasWidth,
    background.canvasHeight,
    layers,
    decorations,
    selectedItems,
    grid,
    measuredBoundsRef,
    onSetSelectionItems,
    onSetEditingLayerId,
    onUpdateLayer,
    onUpdateDecoration,
    onMoveSelectionPositions,
    onCommitSnapshot,
  ]);

  const getBackgroundStyle = (bg: BackgroundConfig): React.CSSProperties => {
    if (bg.mode === 'transparent') {
      return {
        backgroundColor: 'var(--checker-a)',
        backgroundImage:
          'repeating-conic-gradient(var(--checker-b) 0% 25%, transparent 0% 50%)',
        backgroundSize: '40px 40px',
      };
    }
    if (bg.mode === 'solid') {
      return { backgroundColor: bg.solidColor };
    }
    if (bg.mode === 'gradient') {
      const { type, angle, stops } = bg.gradient;
      return {
        background:
          type === 'radial'
            ? `radial-gradient(circle, ${stops[0]} 0%, ${stops[1]} 100%)`
            : `linear-gradient(${angle}deg, ${stops[0]} 0%, ${stops[1]} 100%)`,
      };
    }
    return {
      backgroundColor: bg.solidColor || '#121214',
    };
  };

  const startGroupMove = (e: React.PointerEvent, clickedItem: SelectionItemRef) => {
    const origPositions = new Map<string, { x: number; y: number }>();
    for (const ref of selectedItems) {
      if (ref.kind === 'text') {
        const l = layers.find((item) => item.id === ref.id);
        if (l && !l.locked) {
          origPositions.set(`text:${l.id}`, { x: l.x, y: l.y });
        }
      } else {
        const d = decorations.find((item) => item.id === ref.id);
        if (d && !d.locked) {
          origPositions.set(`shape:${d.id}`, { x: d.x, y: d.y });
        }
      }
    }

    if (origPositions.size === 0) return;

    dragRef.current = {
      type: 'move-group',
      startX: e.clientX,
      startY: e.clientY,
      hasMoved: false,
      clickedItem,
      origPositions,
      snapshot: editorState,
    };
  };

  const startMarquee = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      dragRef.current = {
        type: 'touch-tap',
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      return;
    }
    if (e.button !== 0 || !artboardRef.current) return;
    const rect = artboardRef.current.getBoundingClientRect();
    const startX = (e.clientX - rect.left) / zoom;
    const startY = (e.clientY - rect.top) / zoom;

    dragRef.current = {
      type: 'marquee',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX,
      startY,
      curX: startX,
      curY: startY,
      active: false,
      shiftKey: e.shiftKey || e.metaKey || e.ctrlKey,
      initialSelection: selectedItems,
    };
  };

  const startMove = (e: React.PointerEvent, layer: TextLayer) => {
    if (editingLayerId === layer.id) return;
    e.stopPropagation();
    onSetEditingLayerId(null);

    if (e.pointerType === 'touch' && !layer.locked) {
      const now = Date.now();
      const prev = lastTouchTapRef.current;
      if (prev && prev.layerId === layer.id && now - prev.time < 320) {
        lastTouchTapRef.current = null;
        onSetSelectionItems([{ kind: 'text', id: layer.id }]);
        onSetEditingLayerId(layer.id);
        return;
      }
      lastTouchTapRef.current = { layerId: layer.id, time: now };
    }

    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onToggleItemSelection('text', layer.id);
      return;
    }

    if (isMultiSelected && selectedKeySet.has(`text:${layer.id}`)) {
      startGroupMove(e, { kind: 'text', id: layer.id });
      return;
    }

    onSetSelectionItems([{ kind: 'text', id: layer.id }]);
    if (layer.locked) return;

    dragRef.current = {
      type: 'move',
      layerId: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      snapshot: editorState,
    };
  };

  const startScale = (e: React.PointerEvent, layer: TextLayer, corner: string) => {
    e.stopPropagation();
    if (layer.locked) return;
    dragRef.current = {
      type: 'scale',
      layerId: layer.id,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      origFontSize: layer.fontSize,
      origWidth: layer.width,
      snapshot: editorState,
    };
  };

  const startWidthResize = (e: React.PointerEvent, layer: TextLayer, side: 'left' | 'right') => {
    e.stopPropagation();
    if (layer.locked) return;
    dragRef.current = {
      type: 'width',
      layerId: layer.id,
      side,
      startX: e.clientX,
      origWidth: layer.width,
      snapshot: editorState,
    };
  };

  const startRotate = (e: React.PointerEvent, layer: TextLayer) => {
    e.stopPropagation();
    if (layer.locked || !artboardRef.current) return;
    const rect = artboardRef.current.getBoundingClientRect();
    const centerX = rect.left + layer.x * zoom;
    const centerY = rect.top + layer.y * zoom;
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);

    dragRef.current = {
      type: 'rotate',
      layerId: layer.id,
      centerX,
      centerY,
      startAngle,
      origRotation: layer.rotation,
      snapshot: editorState,
    };
  };

  const startMoveShape = (e: React.PointerEvent, shape: DecorativeLayer) => {
    e.stopPropagation();
    onSetEditingLayerId(null);

    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onToggleItemSelection('shape', shape.id);
      return;
    }

    if (isMultiSelected && selectedKeySet.has(`shape:${shape.id}`)) {
      startGroupMove(e, { kind: 'shape', id: shape.id });
      return;
    }

    onSetSelectionItems([{ kind: 'shape', id: shape.id }]);
    if (shape.locked) return;

    dragRef.current = {
      type: 'move-shape',
      shapeId: shape.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: shape.x,
      origY: shape.y,
      snapshot: editorState,
    };
  };

  const startScaleShape = (e: React.PointerEvent, shape: DecorativeLayer, corner: string) => {
    e.stopPropagation();
    if (shape.locked) return;
    dragRef.current = {
      type: 'scale-shape',
      shapeId: shape.id,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      origWidth: shape.width,
      origHeight: shape.height,
      snapshot: editorState,
    };
  };

  const startWidthShape = (e: React.PointerEvent, shape: DecorativeLayer, side: 'left' | 'right') => {
    e.stopPropagation();
    if (shape.locked) return;
    dragRef.current = {
      type: 'width-shape',
      shapeId: shape.id,
      side,
      startX: e.clientX,
      origWidth: shape.width,
      snapshot: editorState,
    };
  };

  const startHeightShape = (e: React.PointerEvent, shape: DecorativeLayer, side: 'top' | 'bottom') => {
    e.stopPropagation();
    if (shape.locked) return;
    dragRef.current = {
      type: 'height-shape',
      shapeId: shape.id,
      side,
      startY: e.clientY,
      origHeight: shape.height,
      snapshot: editorState,
    };
  };

  const startRotateShape = (e: React.PointerEvent, shape: DecorativeLayer) => {
    e.stopPropagation();
    if (shape.locked || !artboardRef.current) return;
    const rect = artboardRef.current.getBoundingClientRect();
    const centerX = rect.left + shape.x * zoom;
    const centerY = rect.top + shape.y * zoom;
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);

    dragRef.current = {
      type: 'rotate-shape',
      shapeId: shape.id,
      centerX,
      centerY,
      startAngle,
      origRotation: shape.rotation,
      snapshot: editorState,
    };
  };

  const scaledW = background.canvasWidth * zoom;
  const scaledH = background.canvasHeight * zoom;
  const invScale = 1 / zoom;

  const safeMarginPx = Math.round(
    (Math.min(background.canvasWidth, background.canvasHeight) * grid.safeMarginPercent) / 100
  );

  const renderDecorativeItem = (shape: DecorativeLayer) => {
    if (!shape.visible) return null;
    const isInSelection = selectedKeySet.has(`shape:${shape.id}`);
    const isSingleSelected = !isMultiSelected && selectedDecorationId === shape.id;
    const meta = getShapeCatalogItem(shape.kind);
    const paths = buildShapePaths(
      shape.kind,
      shape.width,
      shape.height,
      shape.cornerRadius
    );
    const canFill = !meta.strokeOnly && shape.fillEnabled;

    const gradRad = ((shape.gradientAngle - 90) * Math.PI) / 180;
    const gradHalfSpan = Math.max(shape.width / 2, shape.height / 2, 1);
    const gradDx = Math.cos(gradRad) * gradHalfSpan;
    const gradDy = Math.sin(gradRad) * gradHalfSpan;

    const shadowFilter = shape.shadowEnabled
      ? `drop-shadow(${shape.shadowOffsetX}px ${shape.shadowOffsetY}px ${shape.shadowBlur}px ${hexToRgba(
          shape.shadowColor,
          shape.shadowOpacity
        )})`
      : undefined;

    return (
      <div
        key={shape.id}
        onPointerDown={(e) => startMoveShape(e, shape)}
        onClick={(e) => e.stopPropagation()}
        className={`absolute select-none ${
          shape.locked ? 'cursor-not-allowed' : 'cursor-move touch-none'
        }`}
        style={{
          left: shape.x,
          top: shape.y,
          width: shape.width,
          height: shape.height,
          opacity: shape.opacity,
          mixBlendMode: shape.blendMode || 'normal',
          transform: `translate(-50%, -50%) rotate(${shape.rotation}deg)`,
          zIndex: isInSelection ? 30 : shape.placement === 'behind' ? 6 : 21,
        }}
      >
        <svg
          width={shape.width}
          height={shape.height}
          viewBox={`${-shape.width / 2} ${-shape.height / 2} ${shape.width} ${shape.height}`}
          className="overflow-visible block select-none"
          style={{
            filter: shadowFilter,
            transform: `scale(${shape.flipX ? -1 : 1}, ${shape.flipY ? -1 : 1})`,
          }}
        >
          {canFill && shape.fillType === 'gradient' && (
            <defs>
              <linearGradient
                id={`shape-grad-${shape.id}`}
                gradientUnits="userSpaceOnUse"
                x1={-gradDx}
                y1={-gradDy}
                x2={gradDx}
                y2={gradDy}
              >
                <stop offset="0%" stopColor={shape.gradientColors[0]} />
                <stop offset="100%" stopColor={shape.gradientColors[1]} />
              </linearGradient>
            </defs>
          )}
          {paths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill={
                canFill
                  ? shape.fillType === 'gradient'
                    ? `url(#shape-grad-${shape.id})`
                    : shape.color
                  : 'none'
              }
              stroke={
                shape.strokeEnabled && shape.strokeWidth > 0 ? shape.strokeColor : 'none'
              }
              strokeWidth={
                shape.strokeEnabled && shape.strokeWidth > 0 ? shape.strokeWidth : 0
              }
              strokeLinejoin="round"
              strokeLinecap={meta.strokeOnly ? 'square' : 'round'}
            />
          ))}
        </svg>

        {isInSelection && !isSingleSelected && (
          <div
            className="pointer-events-none absolute -inset-1.5 border border-[#7C3AED]/75"
            style={{ borderWidth: `${1.25 * invScale}px` }}
          />
        )}

        {isSingleSelected && (
          <div
            className="pointer-events-none absolute -inset-2 border border-[#7C3AED]"
            style={{ borderWidth: `${1.5 * invScale}px` }}
          >
            {!shape.locked && (
              <>
                <div
                  className="pointer-events-auto touch-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                  style={{
                    bottom: '100%',
                    paddingBottom: `${18 * invScale}px`,
                    paddingLeft: `${(isCompactCanvas ? 8 : 0) * invScale}px`,
                    paddingRight: `${(isCompactCanvas ? 8 : 0) * invScale}px`,
                  }}
                  onPointerDown={(e) => startRotateShape(e, shape)}
                  title="Drag to rotate"
                >
                  <div
                    className="flex items-center justify-center rounded-full bg-white dark:bg-[#1E1E22] border border-[#7C3AED] text-violet-600 dark:text-[#A78BFA] shadow-md hover:bg-[#7C3AED] hover:text-white transition-colors"
                    style={{
                      width: `${(isCompactCanvas ? 30 : 26) * invScale}px`,
                      height: `${(isCompactCanvas ? 30 : 26) * invScale}px`,
                    }}
                  >
                    <RotateCw
                      style={{
                        width: `${(isCompactCanvas ? 15 : 13) * invScale}px`,
                        height: `${(isCompactCanvas ? 15 : 13) * invScale}px`,
                      }}
                    />
                  </div>
                  <div
                    className="bg-[#7C3AED]"
                    style={{
                      width: `${1.5 * invScale}px`,
                      height: `${14 * invScale}px`,
                    }}
                  />
                </div>

                {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => {
                  const posClass =
                    corner === 'tl'
                      ? 'top-0 left-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize'
                      : corner === 'tr'
                      ? 'top-0 right-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize'
                      : corner === 'bl'
                      ? 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize'
                      : 'bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize';
                  const hitSize = (isCompactCanvas ? 32 : 16) * invScale;
                  const visSize = (isCompactCanvas ? 12 : 10) * invScale;
                  return (
                    <div
                      key={corner}
                      onPointerDown={(e) => startScaleShape(e, shape, corner)}
                      className={`pointer-events-auto touch-none absolute flex items-center justify-center ${posClass}`}
                      style={{
                        width: `${hitSize}px`,
                        height: `${hitSize}px`,
                      }}
                      title="Drag corner to scale"
                    >
                      <span
                        className="block bg-white border-[#7C3AED] rounded-[2px] shadow"
                        style={{
                          width: `${visSize}px`,
                          height: `${visSize}px`,
                          borderWidth: `${1.5 * invScale}px`,
                        }}
                      />
                    </div>
                  );
                })}

                <div
                  onPointerDown={(e) => startWidthShape(e, shape, 'left')}
                  className="pointer-events-auto touch-none absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-ew-resize"
                  style={{
                    width: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                    height: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                  }}
                  title="Drag to resize width"
                >
                  <span
                    className="block bg-white border-[#7C3AED] rounded-full shadow"
                    style={{
                      width: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                      height: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                      borderWidth: `${1.5 * invScale}px`,
                    }}
                  />
                </div>
                <div
                  onPointerDown={(e) => startWidthShape(e, shape, 'right')}
                  className="pointer-events-auto touch-none absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-ew-resize"
                  style={{
                    width: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                    height: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                  }}
                  title="Drag to resize width"
                >
                  <span
                    className="block bg-white border-[#7C3AED] rounded-full shadow"
                    style={{
                      width: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                      height: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                      borderWidth: `${1.5 * invScale}px`,
                    }}
                  />
                </div>
                <div
                  onPointerDown={(e) => startHeightShape(e, shape, 'top')}
                  className="pointer-events-auto touch-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-ns-resize"
                  style={{
                    width: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                    height: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                  }}
                  title="Drag to resize height"
                >
                  <span
                    className="block bg-white border-[#7C3AED] rounded-full shadow"
                    style={{
                      width: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                      height: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                      borderWidth: `${1.5 * invScale}px`,
                    }}
                  />
                </div>
                <div
                  onPointerDown={(e) => startHeightShape(e, shape, 'bottom')}
                  className="pointer-events-auto touch-none absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 flex items-center justify-center cursor-ns-resize"
                  style={{
                    width: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                    height: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                  }}
                  title="Drag to resize height"
                >
                  <span
                    className="block bg-white border-[#7C3AED] rounded-full shadow"
                    style={{
                      width: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                      height: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                      borderWidth: `${1.5 * invScale}px`,
                    }}
                  />
                </div>
              </>
            )}

            {liveBadge && (
              <div
                className="absolute left-1/2 -translate-x-1/2 bg-zinc-900 dark:bg-[#18181B] text-[#DDD6FE] border border-zinc-700 dark:border-[#2A2A30] rounded px-2 py-0.5 font-mono tabular-nums whitespace-nowrap shadow-lg"
                style={{
                  top: `calc(100% + ${10 * invScale}px)`,
                  fontSize: `${11 * invScale}px`,
                }}
              >
                {liveBadge}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const behindDecorations = decorations.filter((d) => d.placement === 'behind');
  const frontDecorations = decorations.filter((d) => d.placement !== 'behind');

  const groupRect = isMultiSelected
    ? getCombinedRect(
        selectedItems
          .map((ref) => {
            if (ref.kind === 'text') {
              const l = layers.find((item) => item.id === ref.id);
              return l && l.visible ? getVisualRect(l, measuredBoundsRef.current.get(l.id)) : null;
            }
            const d = decorations.find((item) => item.id === ref.id);
            return d && d.visible ? getDecorationRect(d) : null;
          })
          .filter((r): r is VisualRect => r !== null)
      )
    : null;

  return (
    <div
      ref={viewportRef}
      onPointerDown={startMarquee}
      className="relative flex-1 h-full overflow-auto flex items-center justify-center bg-[#EFEFF2] dark:bg-[#121214] p-3 sm:p-6 lg:p-8 select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle at 1px 1px, var(--canvas-dot) 1px, transparent 0)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Wrapper sized to zoomed artboard dimensions so scrolling centers cleanly */}
      <div
        className="relative shrink-0 shadow-[0_20px_60px_rgba(0,0,0,0.18)] dark:shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-black/10 dark:ring-white/10"
        style={{ width: scaledW, height: scaledH }}
      >
        <div
          ref={artboardRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            startMarquee(e);
          }}
          className={`relative origin-top-left ${
            editingLayerId ? 'overflow-visible' : 'overflow-hidden'
          }`}
          style={{
            width: background.canvasWidth,
            height: background.canvasHeight,
            transform: `scale(${zoom})`,
            ...getBackgroundStyle(background),
          }}
        >
          {/* Uploaded Background Photo */}
          {background.mode === 'image' && background.imageUrl && (
            <img
              src={background.imageUrl}
              alt="Canvas backdrop"
              draggable={false}
              className={`absolute inset-0 w-full h-full pointer-events-none select-none ${
                background.imageFit === 'cover' ? 'object-cover' : 'object-contain'
              }`}
            />
          )}

          {/* Canvas Border Overlay */}
          {border.enabled && (() => {
            const cw = background.canvasWidth;
            const ch = background.canvasHeight;
            const bx = border.inset;
            const by = border.inset;
            const bw = Math.max(20, cw - border.inset * 2);
            const bh = Math.max(20, ch - border.inset * 2);
            const stroke = hexToRgba(border.color, border.opacity);
            const r = Math.min(border.radius, bw / 2, bh / 2);
            const gap = Math.max(6, border.thickness + 6);
            const iw = bw - gap * 2;
            const ih = bh - gap * 2;
            const ir = Math.min(Math.max(0, border.radius - gap), iw / 2, ih / 2);
            const arm = Math.max(36, Math.min(120, Math.min(bw, bh) * 0.14));

            return (
              <svg
                viewBox={`0 0 ${cw} ${ch}`}
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
                aria-hidden="true"
              >
                {border.style === 'single' && (
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    rx={r}
                    ry={r}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={border.thickness}
                  />
                )}
                {border.style === 'double' && (
                  <>
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx={r}
                      ry={r}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={border.thickness}
                    />
                    {iw > 10 && ih > 10 && (
                      <rect
                        x={bx + gap}
                        y={by + gap}
                        width={iw}
                        height={ih}
                        rx={ir}
                        ry={ir}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={Math.max(1, border.thickness * 0.45)}
                      />
                    )}
                  </>
                )}
                {border.style === 'corners' && (
                  <path
                    d={[
                      `M ${bx} ${by + arm} L ${bx} ${by} L ${bx + arm} ${by}`,
                      `M ${bx + bw - arm} ${by} L ${bx + bw} ${by} L ${bx + bw} ${by + arm}`,
                      `M ${bx + bw} ${by + bh - arm} L ${bx + bw} ${by + bh} L ${bx + bw - arm} ${by + bh}`,
                      `M ${bx + arm} ${by + bh} L ${bx} ${by + bh} L ${bx} ${by + bh - arm}`,
                    ].join(' ')}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={border.thickness}
                    strokeLinecap="square"
                  />
                )}
              </svg>
            );
          })()}

          {/* Watermark Stamp Overlay (Uploaded Logo or Text) */}
          {watermark.enabled && watermark.mode === 'image' && watermark.imageUrl && (() => {
            const natW = watermark.imageNaturalWidth || watermark.imageSize;
            const natH = watermark.imageNaturalHeight || watermark.imageSize;
            const aspect = natW > 0 && natH > 0 ? natW / natH : 1;
            const imgW = aspect >= 1 ? watermark.imageSize : watermark.imageSize * aspect;
            const imgH = aspect >= 1 ? watermark.imageSize / aspect : watermark.imageSize;

            const pad =
              watermark.style === 'plain'
                ? 0
                : Math.max(8, Math.round(Math.min(imgW, imgH) * 0.16));

            const isTop = watermark.position.startsWith('top-');
            const isLeft = watermark.position.endsWith('-left');
            const isRight = watermark.position.endsWith('-right');
            const lightBack = isLightHex(watermark.color);

            const posStyle: React.CSSProperties = {
              top: isTop ? watermark.margin : undefined,
              bottom: !isTop ? watermark.margin : undefined,
              left: isLeft ? watermark.margin : !isRight ? '50%' : undefined,
              right: isRight ? watermark.margin : undefined,
              transform: !isLeft && !isRight ? 'translateX(-50%)' : undefined,
            };

            const boxStyle: React.CSSProperties =
              watermark.style === 'badge'
                ? {
                    backgroundColor: hexToRgba(watermark.color, 0.85),
                    border: `1.5px solid ${
                      lightBack ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.2)'
                    }`,
                    borderRadius: '12px',
                  }
                : watermark.style === 'seal'
                ? {
                    border: `${Math.max(1.5, watermark.imageSize * 0.018)}px solid ${watermark.color}`,
                    borderRadius: '4px',
                  }
                : {};

            const innerGap = Math.max(4, watermark.imageSize * 0.032);

            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-[22] select-none box-content"
                style={{
                  ...posStyle,
                  opacity: watermark.opacity,
                  padding: `${pad}px`,
                  ...boxStyle,
                }}
              >
                {watermark.style === 'seal' && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      inset: innerGap,
                      border: `${Math.max(1, watermark.imageSize * 0.009)}px solid ${watermark.color}`,
                      borderRadius: '2px',
                    }}
                  />
                )}
                <img
                  src={watermark.imageUrl}
                  alt="Watermark logo"
                  draggable={false}
                  className="block relative select-none"
                  style={{
                    width: `${imgW}px`,
                    height: `${imgH}px`,
                    objectFit: 'contain',
                  }}
                />
              </div>
            );
          })()}

          {watermark.enabled && watermark.mode === 'text' && watermark.text.trim().length > 0 && (() => {
            const wmFont = fonts.find((f) => f.id === watermark.fontId);
            const wmFamily = wmFont
              ? `"${wmFont.family}", "Noto Sans Myanmar", sans-serif`
              : '"Plus Jakarta Sans", "Noto Sans Myanmar", sans-serif';
            const isTop = watermark.position.startsWith('top-');
            const isLeft = watermark.position.endsWith('-left');
            const isRight = watermark.position.endsWith('-right');
            const lightInk = isLightHex(watermark.color);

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

            const posStyle: React.CSSProperties = {
              top: isTop ? watermark.margin : undefined,
              bottom: !isTop ? watermark.margin : undefined,
              left: isLeft ? watermark.margin : !isRight ? '50%' : undefined,
              right: isRight ? watermark.margin : undefined,
              transform: !isLeft && !isRight ? 'translateX(-50%)' : undefined,
            };

            const badgeStyle: React.CSSProperties =
              watermark.style === 'badge'
                ? {
                    backgroundColor: lightInk
                      ? 'rgba(18, 18, 20, 0.48)'
                      : 'rgba(255, 255, 255, 0.72)',
                    border: `1.5px solid ${hexToRgba(watermark.color, 0.35)}`,
                    borderRadius: '9999px',
                  }
                : watermark.style === 'seal'
                ? {
                    border: `${Math.max(1.5, watermark.fontSize * 0.08)}px solid ${watermark.color}`,
                    borderRadius: '3px',
                  }
                : {
                    textShadow: lightInk
                      ? '0 2px 8px rgba(0, 0, 0, 0.45)'
                      : '0 2px 8px rgba(255, 255, 255, 0.35)',
                  };

            const innerGap = Math.max(3, watermark.fontSize * 0.14);

            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-[22] whitespace-nowrap select-none"
                style={{
                  ...posStyle,
                  opacity: watermark.opacity,
                  padding: `${padY}px ${padX}px`,
                  fontFamily: wmFamily,
                  fontSize: `${watermark.fontSize}px`,
                  fontWeight: 600,
                  lineHeight: 1.45,
                  color: watermark.color,
                  ...badgeStyle,
                }}
              >
                {watermark.style === 'seal' && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      inset: innerGap,
                      border: `${Math.max(1, watermark.fontSize * 0.04)}px solid ${watermark.color}`,
                      borderRadius: '2px',
                    }}
                  />
                )}
                <span className="relative" lang="my" dir="auto">
                  {watermark.text}
                </span>
              </div>
            );
          })()}

          {/* Non-destructive Grid & Safe Margin Overlay (excluded from exports) */}
          {grid.enabled && (
            <div className="pointer-events-none absolute inset-0 z-25">
              {/* Grid Vertical Lines */}
              {Array.from({ length: Math.max(0, grid.columns - 1) }).map((_, idx) => {
                const leftPct = ((idx + 1) / grid.columns) * 100;
                return (
                  <div
                    key={`vc-${idx}`}
                    className="absolute top-0 bottom-0"
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.max(1, invScale)}px`,
                      backgroundColor: hexToRgba(grid.color, grid.opacity),
                    }}
                  />
                );
              })}

              {/* Grid Horizontal Lines */}
              {Array.from({ length: Math.max(0, grid.rows - 1) }).map((_, idx) => {
                const topPct = ((idx + 1) / grid.rows) * 100;
                return (
                  <div
                    key={`hr-${idx}`}
                    className="absolute left-0 right-0"
                    style={{
                      top: `${topPct}%`,
                      height: `${Math.max(1, invScale)}px`,
                      backgroundColor: hexToRgba(grid.color, grid.opacity),
                    }}
                  />
                );
              })}

              {/* Optional Center Crosshair */}
              {grid.showCenterCrosshair && (
                <>
                  <div
                    className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2"
                    style={{
                      width: `${Math.max(1, invScale)}px`,
                      borderLeft: `${Math.max(1, invScale)}px dashed ${hexToRgba(
                        grid.color,
                        Math.min(1, grid.opacity + 0.2)
                      )}`,
                    }}
                  />
                  <div
                    className="absolute left-0 right-0 top-1/2 -translate-y-1/2"
                    style={{
                      height: `${Math.max(1, invScale)}px`,
                      borderTop: `${Math.max(1, invScale)}px dashed ${hexToRgba(
                        grid.color,
                        Math.min(1, grid.opacity + 0.2)
                      )}`,
                    }}
                  />
                </>
              )}

              {/* Optional Safe Margin Guide */}
              {grid.showSafeMargin && (
                <div
                  className="absolute"
                  style={{
                    top: safeMarginPx,
                    right: safeMarginPx,
                    bottom: safeMarginPx,
                    left: safeMarginPx,
                    border: `${Math.max(1, invScale)}px dashed ${hexToRgba(
                      grid.color,
                      Math.min(1, grid.opacity + 0.22)
                    )}`,
                  }}
                />
              )}
            </div>
          )}

          {/* Smart Alignment Snap Guides (Canvas Center, Grid, & Layer-to-Layer) */}
          {snapGuides.map((guide, i) => {
            const color =
              guide.kind === 'layer'
                ? '#38BDF8'
                : guide.kind === 'grid'
                ? '#34D399'
                : '#8B5CF6';
            const glow =
              guide.kind === 'layer'
                ? '0 0 8px rgba(56,189,248,0.75)'
                : guide.kind === 'grid'
                ? '0 0 8px rgba(52,211,153,0.75)'
                : '0 0 8px rgba(139,92,246,0.8)';

            if (guide.orientation === 'vertical') {
              const top = guide.spanStart !== undefined ? Math.max(0, guide.spanStart) : 0;
              const bottom =
                guide.spanEnd !== undefined
                  ? Math.min(background.canvasHeight, guide.spanEnd)
                  : background.canvasHeight;
              return (
                <div
                  key={`sg-v-${i}`}
                  className="pointer-events-none absolute z-40"
                  style={{
                    left: guide.position,
                    top,
                    height: Math.max(0, bottom - top),
                    width: `${Math.max(1.5, 1.5 * invScale)}px`,
                    transform: 'translateX(-50%)',
                    backgroundColor: color,
                    boxShadow: glow,
                  }}
                />
              );
            }

            const left = guide.spanStart !== undefined ? Math.max(0, guide.spanStart) : 0;
            const right =
              guide.spanEnd !== undefined
                ? Math.min(background.canvasWidth, guide.spanEnd)
                : background.canvasWidth;
            return (
              <div
                key={`sg-h-${i}`}
                className="pointer-events-none absolute z-40"
                style={{
                  top: guide.position,
                  left,
                  width: Math.max(0, right - left),
                  height: `${Math.max(1.5, 1.5 * invScale)}px`,
                  transform: 'translateY(-50%)',
                  backgroundColor: color,
                  boxShadow: glow,
                }}
              />
            );
          })}

          {/* Decorative Shapes Placed Behind Text */}
          {behindDecorations.map(renderDecorativeItem)}

          {/* Text Layers */}
          {layers.map((layer) => {
            if (!layer.visible) return null;
            const isInSelection = selectedKeySet.has(`text:${layer.id}`);
            const isSingleSelected = !isMultiSelected && selectedLayerId === layer.id;
            const isEditing = editingLayerId === layer.id;
            const fontFamily = buildLayerFontFamily(layer, fonts);

            const textStyle: React.CSSProperties = {
              fontFamily,
              fontSize: `${layer.fontSize}px`,
              fontWeight: layer.fontWeight,
              fontStyle: layer.fontStyle,
              textAlign: layer.textAlign,
              lineHeight: layer.lineHeight,
              letterSpacing: `${layer.letterSpacing}px`,
              wordSpacing: `${layer.wordSpacing}px`,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              wordBreak: 'normal',
            };

            const fillStyle: React.CSSProperties =
              layer.fillType === 'gradient'
                ? {
                    backgroundImage: `linear-gradient(${layer.gradientAngle}deg, ${layer.gradientColors[0]}, ${layer.gradientColors[1]})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    WebkitTextFillColor: 'transparent',
                  }
                : {
                    color: layer.color,
                  };

            const shadowFilter = layer.shadowEnabled
              ? `drop-shadow(${layer.shadowOffsetX}px ${layer.shadowOffsetY}px ${layer.shadowBlur}px ${hexToRgba(
                  layer.shadowColor,
                  layer.shadowOpacity
                )})`
              : undefined;

            const isCurved = Boolean(layer.curveEnabled && layer.curveAmount !== 0);
            const arcGeo =
              isCurved && !isEditing ? computeCurvedArcGeometry(layer, fontFamily) : null;

            const gradRad = ((layer.gradientAngle - 90) * Math.PI) / 180;
            const gradHalfSpan = arcGeo
              ? Math.max(arcGeo.boxWidth / 2, arcGeo.boxHeight / 2)
              : 100;
            const gradDx = Math.cos(gradRad) * gradHalfSpan;
            const gradDy = Math.sin(gradRad) * gradHalfSpan;

            const extrudeDepth = Math.max(1, Math.min(32, Math.round(layer.extrudeDepth ?? 10)));
            const extrudeEnabled = Boolean(layer.extrudeEnabled && extrudeDepth > 0);
            const extrudeRad = (((layer.extrudeAngle ?? 135) - 90) * Math.PI) / 180;
            const extrudeUx = Math.cos(extrudeRad);
            const extrudeUy = Math.sin(extrudeRad);
            const extrudeColor = layer.extrudeColor || '#4C1D95';
            const extrudeTextShadows = extrudeEnabled
              ? Array.from({ length: extrudeDepth }, (_, idx) => {
                  const step = extrudeDepth - idx;
                  return `${(step * extrudeUx).toFixed(2)}px ${(step * extrudeUy).toFixed(2)}px 0px ${extrudeColor}`;
                }).join(', ')
              : undefined;

            const boxBorderW =
              layer.boxEnabled && layer.boxBorderEnabled ? Math.max(0, layer.boxBorderWidth ?? 3) : 0;

            return (
              <div
                key={layer.id}
                onPointerDown={(e) => startMove(e, layer)}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (!layer.locked) {
                    onSetSelectionItems([{ kind: 'text', id: layer.id }]);
                    onSetEditingLayerId(layer.id);
                  }
                }}
                className={`absolute select-none ${
                  layer.locked
                    ? 'cursor-not-allowed'
                    : isEditing
                    ? 'cursor-text'
                    : 'cursor-move touch-none'
                }`}
                style={{
                  left: layer.x,
                  top: layer.y,
                  width: arcGeo ? arcGeo.boxWidth : layer.width,
                  opacity: layer.opacity,
                  mixBlendMode: layer.blendMode || 'normal',
                  transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                  zIndex: isInSelection ? 30 : 10,
                }}
              >
                {/* Text Block + Optional Pill / Square Box */}
                <div
                  className="w-full flex"
                  style={{
                    justifyContent: arcGeo
                      ? 'center'
                      : layer.textAlign === 'left'
                      ? 'flex-start'
                      : layer.textAlign === 'right'
                      ? 'flex-end'
                      : 'center',
                  }}
                >
                  <div
                    ref={(el) => {
                      if (el) {
                        measuredBoundsRef.current.set(layer.id, {
                          width: el.offsetWidth,
                          height: el.offsetHeight,
                        });
                      } else {
                        measuredBoundsRef.current.delete(layer.id);
                      }
                    }}
                    className={`relative ${isEditing ? 'w-full' : 'w-fit max-w-full'}`}
                    style={
                      layer.boxEnabled && !arcGeo
                        ? {
                            backgroundColor: hexToRgba(layer.boxColor, layer.boxOpacity),
                            padding: `${layer.boxPaddingY}px ${layer.boxPaddingX}px`,
                            margin: `-${layer.boxPaddingY + boxBorderW}px -${layer.boxPaddingX + boxBorderW}px`,
                            borderRadius: `${layer.boxRadius}px`,
                            border:
                              boxBorderW > 0
                                ? `${boxBorderW}px solid ${layer.boxBorderColor || '#09090B'}`
                                : undefined,
                            boxShadow: layer.boxShadowEnabled
                              ? `${layer.boxShadowOffsetX ?? 8}px ${layer.boxShadowOffsetY ?? 8}px 0px ${
                                  layer.boxShadowColor || '#09090B'
                                }`
                              : undefined,
                          }
                        : undefined
                    }
                  >
                    {isEditing ? (
                      <div className="grid w-full min-w-0">
                        <div
                          aria-hidden="true"
                          dir="auto"
                          lang="my"
                          className="col-start-1 row-start-1 invisible pointer-events-none select-none whitespace-pre-wrap min-w-0"
                          style={{
                            ...textStyle,
                            overflowWrap: 'break-word',
                            wordBreak: 'break-word',
                          }}
                        >
                          {`${layer.text || ''}\u200b`}
                        </div>
                        <textarea
                          autoFocus
                          data-layer-id={layer.id}
                          dir="auto"
                          lang="my"
                          spellCheck={false}
                          value={layer.text}
                          onChange={(e) =>
                            onUpdateLayer(layer.id, { text: e.target.value }, { record: true })
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          onBlur={() => onSetEditingLayerId(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              onSetEditingLayerId(null);
                            }
                          }}
                          rows={1}
                          className="col-start-1 row-start-1 w-full h-full min-w-0 bg-transparent outline-none resize-none overflow-hidden select-text selection:bg-[#7C3AED]/50 selection:text-white"
                          style={{
                            ...textStyle,
                            overflowWrap: 'break-word',
                            wordBreak: 'break-word',
                            color:
                              layer.fillType === 'gradient' ? layer.gradientColors[0] : layer.color,
                          }}
                        />
                      </div>
                    ) : arcGeo ? (
                      <svg
                        width={arcGeo.boxWidth}
                        height={arcGeo.boxHeight}
                        viewBox={`${-arcGeo.boxWidth / 2} ${-arcGeo.boxHeight / 2} ${arcGeo.boxWidth} ${arcGeo.boxHeight}`}
                        className="overflow-visible block select-none"
                        style={{ filter: shadowFilter }}
                      >
                        <defs>
                          <path id={`arc-path-${layer.id}`} d={arcGeo.svgPathD} fill="none" />
                          {layer.fillType === 'gradient' && (
                            <linearGradient
                              id={`arc-grad-${layer.id}`}
                              gradientUnits="userSpaceOnUse"
                              x1={-gradDx}
                              y1={-gradDy}
                              x2={gradDx}
                              y2={gradDy}
                            >
                              <stop offset="0%" stopColor={layer.gradientColors[0]} />
                              <stop offset="100%" stopColor={layer.gradientColors[1]} />
                            </linearGradient>
                          )}
                        </defs>
                        {extrudeEnabled && (
                          <g aria-hidden="true">
                            {Array.from({ length: extrudeDepth }, (_, idx) => {
                              const step = extrudeDepth - idx;
                              return (
                                <text
                                  key={step}
                                  lang="my"
                                  transform={`translate(${(step * extrudeUx).toFixed(2)}, ${(
                                    step * extrudeUy
                                  ).toFixed(2)})`}
                                  style={{
                                    fontFamily,
                                    fontSize: `${layer.fontSize}px`,
                                    fontWeight: layer.fontWeight,
                                    fontStyle: layer.fontStyle,
                                    letterSpacing: `${layer.letterSpacing}px`,
                                    wordSpacing: `${layer.wordSpacing}px`,
                                    paintOrder: 'stroke fill',
                                  }}
                                  dominantBaseline="central"
                                  textAnchor="middle"
                                  fill={extrudeColor}
                                  stroke={
                                    layer.strokeEnabled && layer.strokeWidth > 0
                                      ? extrudeColor
                                      : 'none'
                                  }
                                  strokeWidth={
                                    layer.strokeEnabled && layer.strokeWidth > 0
                                      ? layer.strokeWidth * 2
                                      : 0
                                  }
                                  strokeLinejoin="round"
                                >
                                  <textPath href={`#arc-path-${layer.id}`} startOffset="50%">
                                    {arcGeo.text}
                                  </textPath>
                                </text>
                              );
                            })}
                          </g>
                        )}
                        <text
                          lang="my"
                          style={{
                            fontFamily,
                            fontSize: `${layer.fontSize}px`,
                            fontWeight: layer.fontWeight,
                            fontStyle: layer.fontStyle,
                            letterSpacing: `${layer.letterSpacing}px`,
                            wordSpacing: `${layer.wordSpacing}px`,
                            paintOrder: 'stroke fill',
                          }}
                          dominantBaseline="central"
                          textAnchor="middle"
                          fill={
                            layer.fillType === 'gradient'
                              ? `url(#arc-grad-${layer.id})`
                              : layer.color
                          }
                          stroke={
                            layer.strokeEnabled && layer.strokeWidth > 0
                              ? layer.strokeColor
                              : 'none'
                          }
                          strokeWidth={
                            layer.strokeEnabled && layer.strokeWidth > 0
                              ? layer.strokeWidth * 2
                              : 0
                          }
                          strokeLinejoin="round"
                        >
                          <textPath href={`#arc-path-${layer.id}`} startOffset="50%">
                            {arcGeo.text}
                          </textPath>
                        </text>
                      </svg>
                    ) : (
                      <div className="relative" style={{ filter: shadowFilter }}>
                        {/* Pass 0: 2.5D Layered Extrude behind stroke & fill */}
                        {extrudeEnabled && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{
                              ...textStyle,
                              color: extrudeColor,
                              WebkitTextStroke:
                                layer.strokeEnabled && layer.strokeWidth > 0
                                  ? `${layer.strokeWidth * 2}px ${extrudeColor}`
                                  : undefined,
                              paintOrder: 'stroke fill',
                              textShadow: extrudeTextShadows,
                            }}
                          >
                            {layer.text || ' '}
                          </div>
                        )}

                        {/* Pass 1: Clean stroke behind glyph fill */}
                        {layer.strokeEnabled && layer.strokeWidth > 0 && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{
                              ...textStyle,
                              color: 'transparent',
                              WebkitTextStroke: `${layer.strokeWidth * 2}px ${layer.strokeColor}`,
                              paintOrder: 'stroke fill',
                            }}
                          >
                            {layer.text || ' '}
                          </div>
                        )}

                        {/* Pass 2: Glyph fill on top */}
                        <div
                          className="relative"
                          style={{
                            ...textStyle,
                            ...fillStyle,
                          }}
                        >
                          {layer.text || ' '}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Multi-select quiet outline */}
                {isInSelection && !isSingleSelected && !isEditing && (
                  <div
                    className="pointer-events-none absolute -inset-1.5 border border-[#7C3AED]/75"
                    style={{ borderWidth: `${1.25 * invScale}px` }}
                  />
                )}

                {/* Selection Bounding Box & Handles (Single Selection Only) */}
                {isSingleSelected && !isEditing && (
                  <div
                    className="pointer-events-none absolute -inset-2 border border-[#7C3AED]"
                    style={{ borderWidth: `${1.5 * invScale}px` }}
                  >
                    {!layer.locked && (
                      <>
                        {/* Rotation stem + handle */}
                        <div
                          className="pointer-events-auto touch-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                          style={{
                            bottom: '100%',
                            paddingBottom: `${18 * invScale}px`,
                            paddingLeft: `${(isCompactCanvas ? 8 : 0) * invScale}px`,
                            paddingRight: `${(isCompactCanvas ? 8 : 0) * invScale}px`,
                          }}
                          onPointerDown={(e) => startRotate(e, layer)}
                          title="Drag to rotate"
                        >
                          <div
                            className="flex items-center justify-center rounded-full bg-white dark:bg-[#1E1E22] border border-[#7C3AED] text-violet-600 dark:text-[#A78BFA] shadow-md hover:bg-[#7C3AED] hover:text-white transition-colors"
                            style={{
                              width: `${(isCompactCanvas ? 30 : 26) * invScale}px`,
                              height: `${(isCompactCanvas ? 30 : 26) * invScale}px`,
                            }}
                          >
                            <RotateCw
                              style={{
                                width: `${(isCompactCanvas ? 15 : 13) * invScale}px`,
                                height: `${(isCompactCanvas ? 15 : 13) * invScale}px`,
                              }}
                            />
                          </div>
                          <div
                            className="bg-[#7C3AED]"
                            style={{
                              width: `${1.5 * invScale}px`,
                              height: `${14 * invScale}px`,
                            }}
                          />
                        </div>

                        {/* 4 Corner Scale Handles */}
                        {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => {
                          const posClass =
                            corner === 'tl'
                              ? 'top-0 left-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize'
                              : corner === 'tr'
                              ? 'top-0 right-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize'
                              : corner === 'bl'
                              ? 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize'
                              : 'bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize';
                          const hitSize = (isCompactCanvas ? 32 : 16) * invScale;
                          const visSize = (isCompactCanvas ? 12 : 10) * invScale;
                          return (
                            <div
                              key={corner}
                              onPointerDown={(e) => startScale(e, layer, corner)}
                              className={`pointer-events-auto touch-none absolute flex items-center justify-center ${posClass}`}
                              style={{
                                width: `${hitSize}px`,
                                height: `${hitSize}px`,
                              }}
                              title="Drag corner to scale text"
                            >
                              <span
                                className="block bg-white border-[#7C3AED] rounded-[2px] shadow"
                                style={{
                                  width: `${visSize}px`,
                                  height: `${visSize}px`,
                                  borderWidth: `${1.5 * invScale}px`,
                                }}
                              />
                            </div>
                          );
                        })}

                        {/* Left & Right Wrap Width Handles (straight mode only) */}
                        {!arcGeo && (
                          <>
                            <div
                              onPointerDown={(e) => startWidthResize(e, layer, 'left')}
                              className="pointer-events-auto touch-none absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-ew-resize"
                              style={{
                                width: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                                height: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                              }}
                              title="Drag to adjust line wrap width"
                            >
                              <span
                                className="block bg-white border-[#7C3AED] rounded-full shadow"
                                style={{
                                  width: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                                  height: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                                  borderWidth: `${1.5 * invScale}px`,
                                }}
                              />
                            </div>
                            <div
                              onPointerDown={(e) => startWidthResize(e, layer, 'right')}
                              className="pointer-events-auto touch-none absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-ew-resize"
                              style={{
                                width: `${(isCompactCanvas ? 28 : 14) * invScale}px`,
                                height: `${(isCompactCanvas ? 32 : 24) * invScale}px`,
                              }}
                              title="Drag to adjust line wrap width"
                            >
                              <span
                                className="block bg-white border-[#7C3AED] rounded-full shadow"
                                style={{
                                  width: `${(isCompactCanvas ? 9 : 7) * invScale}px`,
                                  height: `${(isCompactCanvas ? 20 : 18) * invScale}px`,
                                  borderWidth: `${1.5 * invScale}px`,
                                }}
                              />
                            </div>
                          </>
                        )}
                      </>
                    )}

                    {/* Live coordinate / size / angle readout while dragging */}
                    {liveBadge && (
                      <div
                        className="absolute left-1/2 -translate-x-1/2 bg-zinc-900 dark:bg-[#18181B] text-[#DDD6FE] border border-zinc-700 dark:border-[#2A2A30] rounded px-2 py-0.5 font-mono tabular-nums whitespace-nowrap shadow-lg"
                        style={{
                          top: `calc(100% + ${10 * invScale}px)`,
                          fontSize: `${11 * invScale}px`,
                        }}
                      >
                        {liveBadge}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Decorative Shapes Placed In Front of Text */}
          {frontDecorations.map(renderDecorativeItem)}

          {/* Combined Group Bounding Box (when 2+ items selected) */}
          {groupRect && (
            <div
              className="pointer-events-none absolute z-[35]"
              style={{
                left: groupRect.left - 8 * invScale,
                top: groupRect.top - 8 * invScale,
                width: groupRect.width + 16 * invScale,
                height: groupRect.height + 16 * invScale,
                border: `${1.5 * invScale}px dashed #7C3AED`,
              }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2 bg-zinc-900 dark:bg-[#18181B] text-[#DDD6FE] border border-zinc-700 dark:border-[#2A2A30] rounded px-2 py-0.5 font-mono tabular-nums whitespace-nowrap shadow-lg"
                style={{
                  top: `calc(100% + ${8 * invScale}px)`,
                  fontSize: `${11 * invScale}px`,
                }}
              >
                {liveBadge ?? `${selectedItems.length} selected · ${Math.round(groupRect.width)}×${Math.round(groupRect.height)}`}
              </div>
            </div>
          )}
        </div>

        {/* Rubber-band Marquee Selection Box */}
        {marqueeBox && (
          <div
            className="pointer-events-none absolute z-50 border border-[#7C3AED] bg-[#7C3AED]/10"
            style={{
              left: marqueeBox.left * zoom,
              top: marqueeBox.top * zoom,
              width: marqueeBox.width * zoom,
              height: marqueeBox.height * zoom,
            }}
          />
        )}
      </div>
    </div>
  );
};
