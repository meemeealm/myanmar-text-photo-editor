import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Moon,
  Pencil,
  Plus,
  Redo2,
  Shapes,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CanvasStage } from './components/CanvasStage';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar, type LeftTab } from './components/LeftSidebar';
import { RightInspector } from './components/RightInspector';
import {
  ASPECT_RATIO_PRESETS,
  createDefaultLayer,
  GRADIENT_PRESETS,
} from './constants/presets';
import { useHistory } from './hooks/useHistory';
import {
  ensureFontLoaded,
  fetchGitHubMyanmarFonts,
  getEnglishFonts,
  getFallbackFonts,
  registerCustomFontFile,
} from './services/fontService';
import type {
  AspectRatioPreset,
  BackgroundConfig,
  BorderConfig,
  DecorativeLayer,
  DecorativeShapeKind,
  DistributeAction,
  EditorState,
  FontItem,
  GridConfig,
  LayerAlignAction,
  LayerBounds,
  SelectionItemRef,
  TextLayer,
  TypographyPreset,
  WatermarkConfig,
} from './types/editor';
import { createDefaultDecoration } from './utils/shapeRenderer';
import {
  computeAlignedDecorationPosition,
  computeAlignedMultiPositions,
  computeAlignedPosition,
  computeDistributedPositions,
  computeUniformGapPositions,
} from './utils/snapUtils';

const INITIAL_LAYER = createDefaultLayer({
  id: 'layer-initial-headline',
  text: 'မင်္ဂလာပါ\nမြန်မာယူနီကုဒ် စာလုံးအလှ',
  x: 540,
  y: 500,
  width: 780,
  fontId: 'Pyidaungsu/pyidaungsu.ttf',
  fontSize: 66,
  lineHeight: 1.65,
});

const INITIAL_STATE: EditorState = {
  background: {
    mode: 'gradient',
    imageUrl: null,
    imageName: null,
    imageNaturalWidth: null,
    imageNaturalHeight: null,
    imageFit: 'cover',
    solidColor: '#121214',
    gradient: GRADIENT_PRESETS[0].gradient,
    aspectRatio: '1:1',
    canvasWidth: 1080,
    canvasHeight: 1080,
  },
  layers: [INITIAL_LAYER],
  selectedLayerId: INITIAL_LAYER.id,
  decorations: [],
  selectedDecorationId: null,
  selectedItems: [{ kind: 'text', id: INITIAL_LAYER.id }],
  border: {
    enabled: false,
    style: 'single',
    color: '#FFFFFF',
    opacity: 0.85,
    thickness: 4,
    inset: 36,
    radius: 0,
  },
  watermark: {
    enabled: false,
    mode: 'text',
    text: '@myanmartypography',
    imageUrl: null,
    imageName: null,
    imageNaturalWidth: null,
    imageNaturalHeight: null,
    imageSize: 140,
    position: 'bottom-right',
    style: 'badge',
    fontId: 'Pyidaungsu/pyidaungsu.ttf',
    fontSize: 22,
    color: '#FFFFFF',
    opacity: 0.85,
    margin: 44,
  },
};

const INITIAL_GRID: GridConfig = {
  enabled: false,
  preset: 'thirds',
  columns: 3,
  rows: 3,
  showSafeMargin: true,
  safeMarginPercent: 6,
  showCenterCrosshair: true,
  snapToGrid: true,
  snapToLayers: true,
  color: '#FFFFFF',
  opacity: 0.3,
};

type MobilePane = 'canvas' | 'left' | 'right';
type ThemeMode = 'dark' | 'light';
type CopiedBundle = {
  layers: TextLayer[];
  shapes: DecorativeLayer[];
};

function applySelection(prev: EditorState, rawItems: SelectionItemRef[]): EditorState {
  const seen = new Set<string>();
  const valid: SelectionItemRef[] = [];
  for (const item of rawItems) {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) continue;
    const exists =
      item.kind === 'text'
        ? prev.layers.some((l) => l.id === item.id)
        : prev.decorations.some((d) => d.id === item.id);
    if (!exists) continue;
    seen.add(key);
    valid.push(item);
  }

  const nextLayerId = valid.length === 1 && valid[0].kind === 'text' ? valid[0].id : null;
  const nextDecorationId = valid.length === 1 && valid[0].kind === 'shape' ? valid[0].id : null;

  return {
    ...prev,
    selectedItems: valid,
    selectedLayerId: nextLayerId,
    selectedDecorationId: nextDecorationId,
  };
}

export default function App() {
  const { state, setState, commitSnapshot, undo, redo, canUndo, canRedo } =
    useHistory<EditorState>(INITIAL_STATE);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('kabyar_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('kabyar_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const [fonts, setFonts] = useState<FontItem[]>(() => [
    ...getFallbackFonts(),
    ...getEnglishFonts(),
  ]);
  const [catalogSource, setCatalogSource] = useState<
    'loading' | 'github-live' | 'github-cache' | 'fallback'
  >('loading');

  const [grid, setGrid] = useState<GridConfig>(INITIAL_GRID);
  const measuredBoundsRef = useRef<Map<string, LayerBounds>>(new Map());

  const [leftTab, setLeftTab] = useState<LeftTab>('background');
  const [mobilePane, setMobilePane] = useState<MobilePane>('canvas');
  const [mobileTabPulse, setMobileTabPulse] = useState<{
    id: MobilePane;
    nonce: number;
  } | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedItem, setCopiedItem] = useState<CopiedBundle | null>(null);
  const [justCopied, setJustCopied] = useState(false);
  const pasteCountRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const internalClipboardActiveRef = useRef(false);

  const [fitZoom, setFitZoom] = useState(0.55);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const effectiveZoom = manualZoom ?? fitZoom;

  // Fetch GitHub Myanmar Unicode font catalog on mount (metadata only; fonts load lazily on demand)
  useEffect(() => {
    let active = true;
    fetchGitHubMyanmarFonts().then((result) => {
      if (!active) return;
      setFonts((prev) => {
        const customFonts = prev.filter((f) => f.source === 'custom');
        return [...customFonts, ...result.fonts, ...getEnglishFonts()];
      });
      setCatalogSource(result.source);
    });
    return () => {
      active = false;
    };
  }, []);

  // Ensure initial/active layer and watermark fonts are loaded lazily as used
  useEffect(() => {
    state.layers.forEach((layer) => {
      const f = fonts.find((item) => item.id === layer.fontId);
      if (f) {
        ensureFontLoaded(f);
      }
      if (layer.englishFontId) {
        const ef = fonts.find((item) => item.id === layer.englishFontId);
        if (ef) {
          ensureFontLoaded(ef);
        }
      }
    });
    if (state.watermark.enabled && state.watermark.mode === 'text') {
      const wf = fonts.find((item) => item.id === state.watermark.fontId);
      if (wf) {
        ensureFontLoaded(wf);
      }
    }
  }, [
    state.layers,
    state.watermark.enabled,
    state.watermark.mode,
    state.watermark.fontId,
    fonts,
  ]);

  const selectedLayer = useMemo(
    () => state.layers.find((l) => l.id === state.selectedLayerId) || null,
    [state.layers, state.selectedLayerId]
  );

  const selectedDecoration = useMemo(
    () => state.decorations.find((d) => d.id === state.selectedDecorationId) || null,
    [state.decorations, state.selectedDecorationId]
  );

  const handleUpdateBackground = useCallback(
    (patch: Partial<BackgroundConfig>) => {
      setState(
        (prev) => ({
          ...prev,
          background: { ...prev.background, ...patch },
        }),
        { coalesceKey: 'bg-update' }
      );
    },
    [setState]
  );

  const handleSelectAspectRatio = useCallback(
    (presetId: AspectRatioPreset) => {
      const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setManualZoom(null);
      setState((prev) => {
        const scaleX = preset.width / prev.background.canvasWidth;
        const scaleY = preset.height / prev.background.canvasHeight;
        return {
          ...prev,
          background: {
            ...prev.background,
            aspectRatio: presetId,
            canvasWidth: preset.width,
            canvasHeight: preset.height,
          },
          layers: prev.layers.map((layer) => ({
            ...layer,
            x: Math.round(layer.x * scaleX),
            y: Math.round(layer.y * scaleY),
          })),
          decorations: prev.decorations.map((shape) => ({
            ...shape,
            x: Math.round(shape.x * scaleX),
            y: Math.round(shape.y * scaleY),
          })),
        };
      });
    },
    [setState]
  );

  const handleSetCustomCanvasSize = useCallback(
    (rawWidth: number, rawHeight: number) => {
      const nextWidth = Math.max(200, Math.min(4096, Math.round(rawWidth)));
      const nextHeight = Math.max(200, Math.min(4096, Math.round(rawHeight)));
      setManualZoom(null);
      setState((prev) => {
        const scaleX = nextWidth / prev.background.canvasWidth;
        const scaleY = nextHeight / prev.background.canvasHeight;
        return {
          ...prev,
          background: {
            ...prev.background,
            aspectRatio: 'custom',
            canvasWidth: nextWidth,
            canvasHeight: nextHeight,
          },
          layers: prev.layers.map((layer) => ({
            ...layer,
            x: Math.round(layer.x * scaleX),
            y: Math.round(layer.y * scaleY),
          })),
          decorations: prev.decorations.map((shape) => ({
            ...shape,
            x: Math.round(shape.x * scaleX),
            y: Math.round(shape.y * scaleY),
          })),
        };
      });
    },
    [setState]
  );

  const handleUploadImage = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const natW = img.naturalWidth;
          const natH = img.naturalHeight;
          // Normalize logical artboard width to 1080px while preserving exact aspect ratio
          // (Original full resolution is stored and used when exporting at "Original")
          const targetW = natW >= natH ? Math.min(1440, Math.max(1080, natW)) : 1080;
          const targetH = Math.round((targetW * natH) / natW);

          setManualZoom(null);
          setState((prev) => {
            const oldW = prev.background.canvasWidth;
            const oldH = prev.background.canvasHeight;
            return {
              ...prev,
              background: {
                ...prev.background,
                mode: 'image',
                imageUrl: dataUrl,
                imageName: file.name,
                imageNaturalWidth: natW,
                imageNaturalHeight: natH,
                imageFit: 'cover',
                aspectRatio: 'custom',
                canvasWidth: targetW,
                canvasHeight: targetH,
              },
              layers: prev.layers.map((l) => ({
                ...l,
                x: Math.round((l.x / oldW) * targetW),
                y: Math.round((l.y / oldH) * targetH),
              })),
              decorations: prev.decorations.map((shape) => ({
                ...shape,
                x: Math.round((shape.x / oldW) * targetW),
                y: Math.round((shape.y / oldH) * targetH),
              })),
            };
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [setState]
  );

  const showCanvasOnMobile = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePane('canvas');
    }
  }, []);

  const handleAddTextLayer = useCallback(() => {
    setState((prev) => {
      const offset = (prev.layers.length % 4) * 32;
      const newLayer = createDefaultLayer({
        x: Math.round(prev.background.canvasWidth / 2),
        y: Math.round(prev.background.canvasHeight / 2 + offset),
        width: Math.round(prev.background.canvasWidth * 0.72),
      });
      return {
        ...prev,
        layers: [...prev.layers, newLayer],
        selectedLayerId: newLayer.id,
        selectedDecorationId: null,
        selectedItems: [{ kind: 'text', id: newLayer.id }],
      };
    });
    showCanvasOnMobile();
  }, [setState, showCanvasOnMobile]);

  const handleSetSelectionItems = useCallback(
    (items: SelectionItemRef[]) => {
      setState((prev) => applySelection(prev, items), { record: false });
    },
    [setState]
  );

  const handleToggleItemSelection = useCallback(
    (kind: 'text' | 'shape', id: string) => {
      if (kind === 'shape') setEditingLayerId(null);
      setState(
        (prev) => {
          const exists = prev.selectedItems.some((i) => i.kind === kind && i.id === id);
          const next = exists
            ? prev.selectedItems.filter((i) => !(i.kind === kind && i.id === id))
            : [...prev.selectedItems, { kind, id }];
          return applySelection(prev, next);
        },
        { record: false }
      );
    },
    [setState]
  );

  const handleSelectAllVisible = useCallback(() => {
    setEditingLayerId(null);
    setState(
      (prev) => {
        const allItems: SelectionItemRef[] = [
          ...prev.layers.filter((l) => l.visible).map((l) => ({ kind: 'text' as const, id: l.id })),
          ...prev.decorations
            .filter((d) => d.visible)
            .map((d) => ({ kind: 'shape' as const, id: d.id })),
        ];
        return applySelection(prev, allItems);
      },
      { record: false }
    );
  }, [setState]);

  const handleClearSelection = useCallback(() => {
    setEditingLayerId(null);
    setState((prev) => applySelection(prev, []), { record: false });
  }, [setState]);

  const handleSelectLayer = useCallback(
    (id: string | null) => {
      setState((prev) => applySelection(prev, id ? [{ kind: 'text', id }] : []), {
        record: false,
      });
    },
    [setState]
  );

  const handleSelectDecoration = useCallback(
    (id: string | null) => {
      if (id) setEditingLayerId(null);
      setState((prev) => applySelection(prev, id ? [{ kind: 'shape', id }] : []), {
        record: false,
      });
    },
    [setState]
  );

  const handleUpdateLayer = useCallback(
    (
      id: string,
      patch: Partial<TextLayer>,
      options?: { record?: boolean; coalesceKey?: string }
    ) => {
      setState(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((layer) =>
            layer.id === id ? { ...layer, ...patch } : layer
          ),
        }),
        options
      );
    },
    [setState]
  );

  const handleAddDecoration = useCallback(
    (kind: DecorativeShapeKind) => {
      setState((prev) => {
        const offset = (prev.decorations.length % 4) * 24;
        const cw = prev.background.canvasWidth;
        const ch = prev.background.canvasHeight;
        const base = createDefaultDecoration(kind, {
          x: Math.round(cw / 2),
          y: Math.round(ch / 2 + offset),
        });
        const maxW = Math.round(cw * 0.82);
        const maxH = Math.round(ch * 0.82);
        const scaleDown = Math.min(1, maxW / base.width, maxH / base.height);
        const created: DecorativeLayer =
          scaleDown < 1
            ? {
                ...base,
                width: Math.max(24, Math.round(base.width * scaleDown)),
                height: Math.max(6, Math.round(base.height * scaleDown)),
              }
            : base;

        return {
          ...prev,
          decorations: [...prev.decorations, created],
          selectedDecorationId: created.id,
          selectedLayerId: null,
          selectedItems: [{ kind: 'shape', id: created.id }],
        };
      });
      showCanvasOnMobile();
    },
    [setState, showCanvasOnMobile]
  );

  const handleAddQuotePair = useCallback(
    (style: 'guillemet' | 'curly') => {
      setState((prev) => {
        const cw = prev.background.canvasWidth;
        const ch = prev.background.canvasHeight;
        const activeText = prev.layers.find((l) => l.id === prev.selectedLayerId);
        const centerX = activeText ? activeText.x : Math.round(cw / 2);
        const centerY = activeText ? activeText.y : Math.round(ch / 2);
        const spread = activeText
          ? Math.min(Math.round(cw * 0.42), Math.round(activeText.width * 0.56))
          : Math.round(cw * 0.34);

        const openKind: DecorativeShapeKind =
          style === 'guillemet' ? 'guillemet-open' : 'quote-open';
        const closeKind: DecorativeShapeKind =
          style === 'guillemet' ? 'guillemet-close' : 'quote-close';

        const openShape = createDefaultDecoration(openKind, {
          x: Math.max(64, centerX - spread),
          y: Math.max(64, centerY - 60),
          width: 84,
          height: 72,
        });
        const closeShape = createDefaultDecoration(closeKind, {
          x: Math.min(cw - 64, centerX + spread),
          y: Math.min(ch - 64, centerY + 60),
          width: 84,
          height: 72,
        });

        return {
          ...prev,
          decorations: [...prev.decorations, openShape, closeShape],
          selectedDecorationId: openShape.id,
          selectedLayerId: null,
          selectedItems: [{ kind: 'shape', id: openShape.id }],
        };
      });
      showCanvasOnMobile();
    },
    [setState, showCanvasOnMobile]
  );

  const handleUpdateDecoration = useCallback(
    (
      id: string,
      patch: Partial<DecorativeLayer>,
      options?: { record?: boolean; coalesceKey?: string }
    ) => {
      setState(
        (prev) => ({
          ...prev,
          decorations: prev.decorations.map((shape) =>
            shape.id === id ? { ...shape, ...patch } : shape
          ),
        }),
        options
      );
    },
    [setState]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      setState((prev) => {
        const source = prev.layers.find((l) => l.id === id);
        if (!source) return prev;
        const copy: TextLayer = {
          ...source,
          gradientColors: [...source.gradientColors] as [string, string],
          id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          x: Math.min(prev.background.canvasWidth - 40, source.x + 30),
          y: Math.min(prev.background.canvasHeight - 40, source.y + 30),
          locked: false,
        };
        return {
          ...prev,
          layers: [...prev.layers, copy],
          selectedLayerId: copy.id,
          selectedDecorationId: null,
          selectedItems: [{ kind: 'text', id: copy.id }],
        };
      });
    },
    [setState]
  );

  const handleDuplicateDecoration = useCallback(
    (id: string) => {
      setState((prev) => {
        const source = prev.decorations.find((d) => d.id === id);
        if (!source) return prev;
        const copy: DecorativeLayer = {
          ...source,
          gradientColors: [...source.gradientColors] as [string, string],
          id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          x: Math.min(prev.background.canvasWidth - 40, source.x + 30),
          y: Math.min(prev.background.canvasHeight - 40, source.y + 30),
          locked: false,
        };
        return {
          ...prev,
          decorations: [...prev.decorations, copy],
          selectedDecorationId: copy.id,
          selectedLayerId: null,
          selectedItems: [{ kind: 'shape', id: copy.id }],
        };
      });
    },
    [setState]
  );

  const triggerCopiedFlash = useCallback(() => {
    pasteCountRef.current = 0;
    setJustCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setJustCopied(false);
    }, 1400);
  }, []);

  const handleCopySelected = useCallback(() => {
    const refs =
      state.selectedItems.length > 0
        ? state.selectedItems
        : state.selectedLayerId
        ? [{ kind: 'text' as const, id: state.selectedLayerId }]
        : state.selectedDecorationId
        ? [{ kind: 'shape' as const, id: state.selectedDecorationId }]
        : [];
    if (refs.length === 0) return;

    const copiedLayers: TextLayer[] = [];
    const copiedShapes: DecorativeLayer[] = [];

    for (const ref of refs) {
      if (ref.kind === 'text') {
        const src = state.layers.find((l) => l.id === ref.id);
        if (src) {
          copiedLayers.push({
            ...src,
            gradientColors: [...src.gradientColors] as [string, string],
          });
        }
      } else {
        const src = state.decorations.find((d) => d.id === ref.id);
        if (src) {
          copiedShapes.push({
            ...src,
            gradientColors: [...src.gradientColors] as [string, string],
          });
        }
      }
    }

    if (copiedLayers.length === 0 && copiedShapes.length === 0) return;
    internalClipboardActiveRef.current = true;
    setCopiedItem({ layers: copiedLayers, shapes: copiedShapes });
    triggerCopiedFlash();
  }, [
    state.selectedItems,
    state.selectedLayerId,
    state.selectedDecorationId,
    state.layers,
    state.decorations,
    triggerCopiedFlash,
  ]);

  const handlePasteCopied = useCallback(() => {
    if (!copiedItem || (copiedItem.layers.length === 0 && copiedItem.shapes.length === 0)) {
      return;
    }
    pasteCountRef.current += 1;
    const offset = pasteCountRef.current * 28;
    setState((prev) => {
      const pastedLayers: TextLayer[] = copiedItem.layers.map((src, idx) => ({
        ...src,
        gradientColors: [...src.gradientColors] as [string, string],
        id: `layer-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.max(40, Math.min(prev.background.canvasWidth - 40, src.x + offset)),
        y: Math.max(40, Math.min(prev.background.canvasHeight - 40, src.y + offset)),
        locked: false,
        visible: true,
      }));
      const pastedShapes: DecorativeLayer[] = copiedItem.shapes.map((src, idx) => ({
        ...src,
        gradientColors: [...src.gradientColors] as [string, string],
        id: `shape-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.max(40, Math.min(prev.background.canvasWidth - 40, src.x + offset)),
        y: Math.max(40, Math.min(prev.background.canvasHeight - 40, src.y + offset)),
        locked: false,
        visible: true,
      }));

      const nextSelection: SelectionItemRef[] = [
        ...pastedLayers.map((l) => ({ kind: 'text' as const, id: l.id })),
        ...pastedShapes.map((d) => ({ kind: 'shape' as const, id: d.id })),
      ];

      return applySelection(
        {
          ...prev,
          layers: [...prev.layers, ...pastedLayers],
          decorations: [...prev.decorations, ...pastedShapes],
        },
        nextSelection
      );
    });
  }, [copiedItem, setState]);

  const handlePasteExternalText = useCallback(
    (rawText: string) => {
      const cleaned = rawText.replace(/\r\n?/g, '\n');
      if (!cleaned.trim()) return;
      setState((prev) => {
        const offset = (prev.layers.length % 4) * 32;
        const newLayer = createDefaultLayer({
          text: cleaned,
          x: Math.round(prev.background.canvasWidth / 2),
          y: Math.round(prev.background.canvasHeight / 2 + offset),
          width: Math.round(prev.background.canvasWidth * 0.72),
        });
        return {
          ...prev,
          layers: [...prev.layers, newLayer],
          selectedLayerId: newLayer.id,
          selectedDecorationId: null,
          selectedItems: [{ kind: 'text', id: newLayer.id }],
        };
      });
      setEditingLayerId(null);
      showCanvasOnMobile();
    },
    [setState, showCanvasOnMobile]
  );

  // Reset internal-copy priority when switching apps/tabs or copying plain text on the page
  useEffect(() => {
    const clearInternalClipboardFlag = () => {
      internalClipboardActiveRef.current = false;
    };
    window.addEventListener('blur', clearInternalClipboardFlag);
    window.addEventListener('copy', clearInternalClipboardFlag);
    return () => {
      window.removeEventListener('blur', clearInternalClipboardFlag);
      window.removeEventListener('copy', clearInternalClipboardFlag);
    };
  }, []);

  // Support pasting plain text from external sources directly onto the canvas (Ctrl+V / Edit -> Paste)
  useEffect(() => {
    const handleWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text.trim().length > 0 && !internalClipboardActiveRef.current) {
        e.preventDefault();
        handlePasteExternalText(text);
        return;
      }

      if (
        internalClipboardActiveRef.current &&
        copiedItem &&
        (copiedItem.layers.length > 0 || copiedItem.shapes.length > 0)
      ) {
        e.preventDefault();
        handlePasteCopied();
      }
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [copiedItem, handlePasteCopied, handlePasteExternalText]);

  const handleDuplicateSelected = useCallback(() => {
    if (state.selectedItems.length >= 2) {
      setState((prev) => {
        const textIds = new Set(
          prev.selectedItems.filter((i) => i.kind === 'text').map((i) => i.id)
        );
        const shapeIds = new Set(
          prev.selectedItems.filter((i) => i.kind === 'shape').map((i) => i.id)
        );

        const newLayers: TextLayer[] = prev.layers
          .filter((l) => textIds.has(l.id))
          .map((src, idx) => ({
            ...src,
            gradientColors: [...src.gradientColors] as [string, string],
            id: `layer-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            x: Math.min(prev.background.canvasWidth - 40, src.x + 30),
            y: Math.min(prev.background.canvasHeight - 40, src.y + 30),
            locked: false,
          }));

        const newShapes: DecorativeLayer[] = prev.decorations
          .filter((d) => shapeIds.has(d.id))
          .map((src, idx) => ({
            ...src,
            gradientColors: [...src.gradientColors] as [string, string],
            id: `shape-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            x: Math.min(prev.background.canvasWidth - 40, src.x + 30),
            y: Math.min(prev.background.canvasHeight - 40, src.y + 30),
            locked: false,
          }));

        const nextSelection: SelectionItemRef[] = [
          ...newLayers.map((l) => ({ kind: 'text' as const, id: l.id })),
          ...newShapes.map((d) => ({ kind: 'shape' as const, id: d.id })),
        ];

        return applySelection(
          {
            ...prev,
            layers: [...prev.layers, ...newLayers],
            decorations: [...prev.decorations, ...newShapes],
          },
          nextSelection
        );
      });
      return;
    }

    if (state.selectedLayerId) {
      handleDuplicateLayer(state.selectedLayerId);
    } else if (state.selectedDecorationId) {
      handleDuplicateDecoration(state.selectedDecorationId);
    }
  }, [
    state.selectedItems,
    state.selectedLayerId,
    state.selectedDecorationId,
    handleDuplicateLayer,
    handleDuplicateDecoration,
    setState,
  ]);

  const handleDeleteLayer = useCallback(
    (id: string) => {
      setState((prev) => {
        const remaining = prev.layers.filter((l) => l.id !== id);
        const filteredSelection = prev.selectedItems.filter(
          (i) => !(i.kind === 'text' && i.id === id)
        );
        if (filteredSelection.length > 0) {
          return applySelection({ ...prev, layers: remaining }, filteredSelection);
        }
        return applySelection(
          { ...prev, layers: remaining },
          remaining.length > 0
            ? [{ kind: 'text', id: remaining[remaining.length - 1].id }]
            : []
        );
      });
    },
    [setState]
  );

  const handleDeleteDecoration = useCallback(
    (id: string) => {
      setState((prev) => {
        const remaining = prev.decorations.filter((d) => d.id !== id);
        const filteredSelection = prev.selectedItems.filter(
          (i) => !(i.kind === 'shape' && i.id === id)
        );
        if (filteredSelection.length > 0) {
          return applySelection({ ...prev, decorations: remaining }, filteredSelection);
        }
        return applySelection(
          { ...prev, decorations: remaining },
          remaining.length > 0
            ? [{ kind: 'shape', id: remaining[remaining.length - 1].id }]
            : []
        );
      });
    },
    [setState]
  );

  const handleDeleteSelected = useCallback(() => {
    setState((prev) => {
      const refs =
        prev.selectedItems.length > 0
          ? prev.selectedItems
          : prev.selectedLayerId
          ? [{ kind: 'text' as const, id: prev.selectedLayerId }]
          : prev.selectedDecorationId
          ? [{ kind: 'shape' as const, id: prev.selectedDecorationId }]
          : [];
      if (refs.length === 0) return prev;

      const textDeleteIds = new Set(
        refs.filter((r) => r.kind === 'text').map((r) => r.id)
      );
      const shapeDeleteIds = new Set(
        refs.filter((r) => r.kind === 'shape').map((r) => r.id)
      );

      let deletedAny = false;
      const nextLayers = prev.layers.filter((l) => {
        if (textDeleteIds.has(l.id) && !l.locked) {
          deletedAny = true;
          return false;
        }
        return true;
      });
      const nextDecorations = prev.decorations.filter((d) => {
        if (shapeDeleteIds.has(d.id) && !d.locked) {
          deletedAny = true;
          return false;
        }
        return true;
      });

      if (!deletedAny) return prev;
      return applySelection(
        {
          ...prev,
          layers: nextLayers,
          decorations: nextDecorations,
        },
        []
      );
    });
  }, [setState]);

  const handleToggleLockSelected = useCallback(
    (locked: boolean) => {
      setState((prev) => {
        const textIds = new Set(
          prev.selectedItems.filter((i) => i.kind === 'text').map((i) => i.id)
        );
        const shapeIds = new Set(
          prev.selectedItems.filter((i) => i.kind === 'shape').map((i) => i.id)
        );
        return {
          ...prev,
          layers: prev.layers.map((l) => (textIds.has(l.id) ? { ...l, locked } : l)),
          decorations: prev.decorations.map((d) =>
            shapeIds.has(d.id) ? { ...d, locked } : d
          ),
        };
      });
    },
    [setState]
  );

  const handleMoveLayerOrder = useCallback(
    (id: string, direction: 'forward' | 'backward') => {
      setState((prev) => {
        const idx = prev.layers.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const nextIdx = direction === 'forward' ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= prev.layers.length) return prev;
        const copy = [...prev.layers];
        const [moved] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, moved);
        return { ...prev, layers: copy };
      });
    },
    [setState]
  );

  const handleMoveDecorationOrder = useCallback(
    (id: string, direction: 'forward' | 'backward') => {
      setState((prev) => {
        const idx = prev.decorations.findIndex((d) => d.id === id);
        if (idx === -1) return prev;
        const nextIdx = direction === 'forward' ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= prev.decorations.length) return prev;
        const copy = [...prev.decorations];
        const [moved] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, moved);
        return { ...prev, decorations: copy };
      });
    },
    [setState]
  );

  const handleApplyPreset = useCallback(
    (preset: TypographyPreset) => {
      const targetFont = fonts.find((f) => f.id === preset.fontId);
      if (targetFont) {
        ensureFontLoaded(targetFont);
      }

      setState((prev) => {
        if (prev.selectedLayerId) {
          return {
            ...prev,
            layers: prev.layers.map((layer) =>
              layer.id === prev.selectedLayerId
                ? {
                    ...layer,
                    extrudeEnabled: false,
                    boxBorderEnabled: false,
                    boxShadowEnabled: false,
                    ...preset.style,
                    fontId: preset.fontId,
                  }
                : layer
            ),
          };
        }
        const created = createDefaultLayer({
          ...preset.style,
          fontId: preset.fontId,
          text: preset.sampleText,
          x: Math.round(prev.background.canvasWidth / 2),
          y: Math.round(prev.background.canvasHeight / 2),
          width: Math.round(prev.background.canvasWidth * 0.72),
        });
        return {
          ...prev,
          layers: [...prev.layers, created],
          selectedLayerId: created.id,
          selectedDecorationId: null,
          selectedItems: [{ kind: 'text', id: created.id }],
        };
      });
      showCanvasOnMobile();
    },
    [fonts, setState, showCanvasOnMobile]
  );

  const handleUploadCustomFont = useCallback(
    async (file: File, target: 'myanmar' | 'english' = 'myanmar') => {
      const newFont = await registerCustomFontFile(file);
      setFonts((prev) => [newFont, ...prev]);
      if (state.selectedLayerId) {
        handleUpdateLayer(
          state.selectedLayerId,
          target === 'english' ? { englishFontId: newFont.id } : { fontId: newFont.id }
        );
      }
    },
    [state.selectedLayerId, handleUpdateLayer]
  );

  const handleFitZoomMeasured = useCallback((scale: number) => {
    setFitZoom(scale);
  }, []);

  const handleUpdateGrid = useCallback((patch: Partial<GridConfig>) => {
    setGrid((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateBorder = useCallback(
    (patch: Partial<BorderConfig>) => {
      setState(
        (prev) => ({
          ...prev,
          border: { ...prev.border, ...patch },
        }),
        { coalesceKey: 'border-update' }
      );
    },
    [setState]
  );

  const handleUpdateWatermark = useCallback(
    (patch: Partial<WatermarkConfig>) => {
      setState(
        (prev) => ({
          ...prev,
          watermark: { ...prev.watermark, ...patch },
        }),
        { coalesceKey: 'watermark-update' }
      );
    },
    [setState]
  );

  const handleUploadWatermarkImage = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const natW = img.naturalWidth || 256;
          const natH = img.naturalHeight || 256;
          setState((prev) => ({
            ...prev,
            watermark: {
              ...prev.watermark,
              enabled: true,
              mode: 'image',
              imageUrl: dataUrl,
              imageName: file.name,
              imageNaturalWidth: natW,
              imageNaturalHeight: natH,
            },
          }));
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [setState]
  );

  const handleAlignLayer = useCallback(
    (id: string, action: LayerAlignAction) => {
      setState((prev) => {
        const target = prev.layers.find((l) => l.id === id);
        if (!target || target.locked) return prev;
        const safeMarginPx =
          grid.enabled && grid.showSafeMargin
            ? Math.round(
                (Math.min(prev.background.canvasWidth, prev.background.canvasHeight) *
                  grid.safeMarginPercent) /
                  100
              )
            : 0;
        const pos = computeAlignedPosition({
          layer: target,
          action,
          canvasWidth: prev.background.canvasWidth,
          canvasHeight: prev.background.canvasHeight,
          measured: measuredBoundsRef.current.get(id),
          safeMarginPx,
        });
        return {
          ...prev,
          layers: prev.layers.map((l) => (l.id === id ? { ...l, x: pos.x, y: pos.y } : l)),
        };
      });
    },
    [grid.enabled, grid.showSafeMargin, grid.safeMarginPercent, setState]
  );

  const handleAlignDecoration = useCallback(
    (id: string, action: LayerAlignAction) => {
      setState((prev) => {
        const target = prev.decorations.find((d) => d.id === id);
        if (!target || target.locked) return prev;
        const safeMarginPx =
          grid.enabled && grid.showSafeMargin
            ? Math.round(
                (Math.min(prev.background.canvasWidth, prev.background.canvasHeight) *
                  grid.safeMarginPercent) /
                  100
              )
            : 0;
        const pos = computeAlignedDecorationPosition({
          shape: target,
          action,
          canvasWidth: prev.background.canvasWidth,
          canvasHeight: prev.background.canvasHeight,
          safeMarginPx,
        });
        return {
          ...prev,
          decorations: prev.decorations.map((d) =>
            d.id === id ? { ...d, x: pos.x, y: pos.y } : d
          ),
        };
      });
    },
    [grid.enabled, grid.showSafeMargin, grid.safeMarginPercent, setState]
  );

  const handleMoveSelectionPositions = useCallback(
    (
      updates: Map<string, { x: number; y: number }>,
      options?: { record?: boolean; coalesceKey?: string }
    ) => {
      if (updates.size === 0) return;
      setState(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) => {
            if (l.locked) return l;
            const next = updates.get(`text:${l.id}`);
            return next ? { ...l, x: next.x, y: next.y } : l;
          }),
          decorations: prev.decorations.map((d) => {
            if (d.locked) return d;
            const next = updates.get(`shape:${d.id}`);
            return next ? { ...d, x: next.x, y: next.y } : d;
          }),
        }),
        options
      );
    },
    [setState]
  );

  const handleAlignSelection = useCallback(
    (action: LayerAlignAction, target: 'selection' | 'canvas') => {
      setState((prev) => {
        const safeMarginPx =
          target === 'canvas' && grid.enabled && grid.showSafeMargin
            ? Math.round(
                (Math.min(prev.background.canvasWidth, prev.background.canvasHeight) *
                  grid.safeMarginPercent) /
                  100
              )
            : 0;
        const updates = computeAlignedMultiPositions({
          selectedItems: prev.selectedItems,
          action,
          target,
          layers: prev.layers,
          decorations: prev.decorations,
          measuredBounds: measuredBoundsRef.current,
          canvasWidth: prev.background.canvasWidth,
          canvasHeight: prev.background.canvasHeight,
          safeMarginPx,
        });
        if (updates.size === 0) return prev;
        return {
          ...prev,
          layers: prev.layers.map((l) => {
            const next = updates.get(`text:${l.id}`);
            return next ? { ...l, x: next.x, y: next.y } : l;
          }),
          decorations: prev.decorations.map((d) => {
            const next = updates.get(`shape:${d.id}`);
            return next ? { ...d, x: next.x, y: next.y } : d;
          }),
        };
      });
    },
    [grid.enabled, grid.showSafeMargin, grid.safeMarginPercent, setState]
  );

  const handleDistributeSelection = useCallback(
    (action: DistributeAction) => {
      setState((prev) => {
        const updates = computeDistributedPositions({
          selectedItems: prev.selectedItems,
          action,
          layers: prev.layers,
          decorations: prev.decorations,
          measuredBounds: measuredBoundsRef.current,
        });
        if (updates.size === 0) return prev;
        return {
          ...prev,
          layers: prev.layers.map((l) => {
            const next = updates.get(`text:${l.id}`);
            return next ? { ...l, x: next.x, y: next.y } : l;
          }),
          decorations: prev.decorations.map((d) => {
            const next = updates.get(`shape:${d.id}`);
            return next ? { ...d, x: next.x, y: next.y } : d;
          }),
        };
      });
    },
    [setState]
  );

  const handleApplyUniformGap = useCallback(
    (axis: 'horizontal' | 'vertical', gapPx: number) => {
      setState((prev) => {
        const updates = computeUniformGapPositions({
          selectedItems: prev.selectedItems,
          axis,
          gapPx,
          layers: prev.layers,
          decorations: prev.decorations,
          measuredBounds: measuredBoundsRef.current,
        });
        if (updates.size === 0) return prev;
        return {
          ...prev,
          layers: prev.layers.map((l) => {
            const next = updates.get(`text:${l.id}`);
            return next ? { ...l, x: next.x, y: next.y } : l;
          }),
          decorations: prev.decorations.map((d) => {
            const next = updates.get(`shape:${d.id}`);
            return next ? { ...d, x: next.x, y: next.y } : d;
          }),
        };
      });
    },
    [setState]
  );

  // Clean up copy feedback timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Keyboard shortcuts: Undo, Redo, Select All, Escape, Copy/Paste/Duplicate, Delete, and Arrow-key nudging
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isTyping && editingLayerId) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isTyping && editingLayerId) return;
        e.preventDefault();
        redo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        if (isTyping) return;
        e.preventDefault();
        handleSelectAllVisible();
        return;
      }

      if (e.key === 'Escape' && !isTyping && !editingLayerId && state.selectedItems.length > 0) {
        e.preventDefault();
        handleClearSelection();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        if (isTyping) return;
        const selectedText = window.getSelection()?.toString();
        if (selectedText) return;
        if (state.selectedItems.length > 0 || state.selectedLayerId || state.selectedDecorationId) {
          e.preventDefault();
          handleCopySelected();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        if (isTyping) return;
        if (
          internalClipboardActiveRef.current &&
          copiedItem &&
          (copiedItem.layers.length > 0 || copiedItem.shapes.length > 0)
        ) {
          e.preventDefault();
          handlePasteCopied();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (isTyping) return;
        if (state.selectedItems.length > 0 || state.selectedLayerId || state.selectedDecorationId) {
          e.preventDefault();
          handleDuplicateSelected();
        }
        return;
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !isTyping &&
        (state.selectedItems.length > 0 || state.selectedLayerId || state.selectedDecorationId)
      ) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (
        !isTyping &&
        (state.selectedItems.length > 0 || state.selectedLayerId || state.selectedDecorationId) &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        const coalesceId =
          state.selectedItems.map((i) => `${i.kind}:${i.id}`).join(',') ||
          state.selectedLayerId ||
          state.selectedDecorationId ||
          'item';

        setState(
          (prev) => {
            const textIds = new Set(
              prev.selectedItems.length > 0
                ? prev.selectedItems.filter((i) => i.kind === 'text').map((i) => i.id)
                : prev.selectedLayerId
                ? [prev.selectedLayerId]
                : []
            );
            const shapeIds = new Set(
              prev.selectedItems.length > 0
                ? prev.selectedItems.filter((i) => i.kind === 'shape').map((i) => i.id)
                : prev.selectedDecorationId
                ? [prev.selectedDecorationId]
                : []
            );

            return {
              ...prev,
              layers: prev.layers.map((layer) =>
                textIds.has(layer.id) && !layer.locked
                  ? { ...layer, x: layer.x + dx, y: layer.y + dy }
                  : layer
              ),
              decorations: prev.decorations.map((shape) =>
                shapeIds.has(shape.id) && !shape.locked
                  ? { ...shape, x: shape.x + dx, y: shape.y + dy }
                  : shape
              ),
            };
          },
          { coalesceKey: `nudge-${coalesceId}` }
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    undo,
    redo,
    state.selectedItems,
    state.selectedLayerId,
    state.selectedDecorationId,
    editingLayerId,
    copiedItem,
    handleSelectAllVisible,
    handleClearSelection,
    handleCopySelected,
    handlePasteCopied,
    handleDuplicateSelected,
    handleDeleteSelected,
    setState,
  ]);

  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (
      file &&
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
    ) {
      handleUploadImage(file);
    }
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#EFEFF2] dark:bg-[#121214] text-zinc-900 dark:text-[#F4F4F5] overflow-hidden">
      {/* Top Studio Bar (Clean 3-Zone Contract) */}
      <header className="h-12 sm:h-14 shrink-0 px-3 sm:px-4 lg:px-5 bg-white dark:bg-[#1E1E22] border-b border-zinc-200 dark:border-[#2A2A30] flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/assets/aistudio/t_navicon_871691dc.png"
            alt="Myanmar Typography Studio logo"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white border border-zinc-200/80 dark:border-white/15 shadow-xs object-contain shrink-0"
          />
          <span className="text-xs sm:text-sm font-normal tracking-tight text-zinc-900 dark:text-[#F4F4F5] whitespace-nowrap truncate">
            Myanmar Typography Studio
          </span>
        </div>

        {/* Zone 2: Canvas History, Zoom & Theme Controls */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-0.5 sm:gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 sm:p-1 rounded-md border border-zinc-200 dark:border-[#2A2A30]">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="p-2 sm:p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="p-2 sm:p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden md:flex items-center gap-1 bg-zinc-100 dark:bg-[#121214] p-1 rounded-md border border-zinc-200 dark:border-[#2A2A30]">
            <button
              type="button"
              onClick={() => setManualZoom(Math.max(0.15, Number((effectiveZoom - 0.1).toFixed(2))))}
              className="p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setManualZoom(null)}
              className="px-2 py-1 text-xs font-mono tabular-nums text-zinc-800 dark:text-[#E4E4E7] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] rounded transition-colors whitespace-nowrap"
              title="Fit to screen"
            >
              {Math.round(effectiveZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setManualZoom(Math.min(2, Number((effectiveZoom + 0.1).toFixed(2))))}
              className="p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setManualZoom(null)}
              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/80 dark:hover:bg-[#2A2A30] transition-colors"
              title="Reset to Fit"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddTextLayer}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
            <span>Add Text</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#2A2A30] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8] transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#A78BFA]" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-700" />
            )}
          </button>
        </div>

        {/* Zone 3: Primary Export Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save As</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Workspace */}
      <div
        className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropOnCanvas}
      >
        {/* Left Sidebar: Desktop persistent, Mobile conditional */}
        <div
          className={`${
            mobilePane === 'left' ? 'flex flex-1 min-h-0 w-full' : 'hidden'
          } lg:flex lg:flex-none lg:w-auto lg:h-full`}
        >
          <LeftSidebar
            activeTab={leftTab}
            onTabChange={setLeftTab}
            background={state.background}
            layers={state.layers}
            selectedLayerId={state.selectedLayerId}
            decorations={state.decorations}
            selectedDecorationId={state.selectedDecorationId}
            selectedItems={state.selectedItems}
            fonts={fonts}
            grid={grid}
            border={state.border}
            watermark={state.watermark}
            onUpdateGrid={handleUpdateGrid}
            onUpdateBorder={handleUpdateBorder}
            onUpdateWatermark={handleUpdateWatermark}
            onUploadWatermarkImage={handleUploadWatermarkImage}
            onUpdateBackground={handleUpdateBackground}
            onUploadImage={handleUploadImage}
            onSelectAspectRatio={handleSelectAspectRatio}
            onSetCustomSize={handleSetCustomCanvasSize}
            onApplyPreset={handleApplyPreset}
            onAddTextLayer={handleAddTextLayer}
            onAddDecoration={handleAddDecoration}
            onAddQuotePair={handleAddQuotePair}
            hasCopiedItem={
              copiedItem !== null &&
              (copiedItem.layers.length > 0 || copiedItem.shapes.length > 0)
            }
            onPasteItem={handlePasteCopied}
            onSelectLayer={handleSelectLayer}
            onSelectDecoration={handleSelectDecoration}
            onToggleItemSelection={handleToggleItemSelection}
            onSelectAll={handleSelectAllVisible}
            onUpdateLayer={(id, patch) => handleUpdateLayer(id, patch)}
            onUpdateDecoration={(id, patch) => handleUpdateDecoration(id, patch)}
            onDuplicateLayer={handleDuplicateLayer}
            onDuplicateDecoration={handleDuplicateDecoration}
            onDeleteLayer={handleDeleteLayer}
            onDeleteDecoration={handleDeleteDecoration}
            onMoveLayerOrder={handleMoveLayerOrder}
            onMoveDecorationOrder={handleMoveDecorationOrder}
          />
        </div>

        {/* Center Interactive Canvas */}
        <div
          className={`${
            mobilePane === 'canvas' ? 'flex flex-col flex-1 min-h-0 w-full' : 'hidden'
          } lg:flex lg:flex-row lg:flex-1 lg:min-w-0 lg:h-full relative`}
        >
          <CanvasStage
            editorState={state}
            fonts={fonts}
            grid={grid}
            zoom={effectiveZoom}
            fitZoom={fitZoom}
            editingLayerId={editingLayerId}
            measuredBoundsRef={measuredBoundsRef}
            onSetEditingLayerId={setEditingLayerId}
            onSetSelectionItems={handleSetSelectionItems}
            onToggleItemSelection={handleToggleItemSelection}
            onUpdateLayer={handleUpdateLayer}
            onUpdateDecoration={handleUpdateDecoration}
            onMoveSelectionPositions={handleMoveSelectionPositions}
            onCommitSnapshot={commitSnapshot}
            onFitZoomMeasured={handleFitZoomMeasured}
          />

          {/* Mobile Canvas Contextual Quick Action Bar */}
          <div className="lg:hidden shrink-0 h-12 px-2.5 bg-white dark:bg-[#1E1E22] border-t border-zinc-200 dark:border-[#2A2A30] flex items-center justify-between gap-2 overflow-x-auto">
            {state.selectedItems.length >= 2 ? (
              <>
                <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8] whitespace-nowrap tabular-nums shrink-0 pl-1">
                  {state.selectedItems.length} selected
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobilePane('right')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Align</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySelected}
                    aria-label="Copy selection"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    aria-label="Duplicate selection"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    aria-label="Delete selection"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    aria-label="Clear selection"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : selectedLayer ? (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={selectedLayer.locked}
                    onClick={() => setEditingLayerId(selectedLayer.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePane('right')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md bg-zinc-100 dark:bg-[#26262C] border border-zinc-200 dark:border-[#32323A] text-zinc-900 dark:text-[#F4F4F5] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                    <span>Style</span>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopySelected}
                    aria-label="Copy text box"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    aria-label="Duplicate text box"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    aria-label="Delete text box"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    aria-label="Deselect"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : selectedDecoration ? (
              <>
                <button
                  type="button"
                  onClick={() => setMobilePane('right')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Style Shape</span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopySelected}
                    aria-label="Copy shape"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    aria-label="Duplicate shape"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    aria-label="Delete shape"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    aria-label="Deselect"
                    className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleAddTextLayer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeftTab('shapes');
                      setMobilePane('left');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md bg-zinc-100 dark:bg-[#26262C] border border-zinc-200 dark:border-[#32323A] text-zinc-800 dark:text-[#E4E4E7] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Shapes className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                    <span>Shapes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeftTab('background');
                      setMobilePane('left');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md bg-zinc-100 dark:bg-[#26262C] border border-zinc-200 dark:border-[#32323A] text-zinc-800 dark:text-[#E4E4E7] text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                    <span>Backdrop</span>
                  </button>
                </div>

                <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded-md border border-zinc-200 dark:border-[#2A2A30] shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(Math.max(0.15, Number((effectiveZoom - 0.1).toFixed(2))))
                    }
                    aria-label="Zoom out"
                    className="p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualZoom(null)}
                    title="Reset zoom to fit"
                    className="px-1.5 py-1 text-[11px] font-mono tabular-nums text-zinc-800 dark:text-[#E4E4E7] whitespace-nowrap"
                  >
                    {Math.round(effectiveZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(Math.min(2, Number((effectiveZoom + 0.1).toFixed(2))))
                    }
                    aria-label="Zoom in"
                    className="p-1.5 rounded text-zinc-700 dark:text-[#D4D4D8]"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Inspector: Desktop persistent, Mobile conditional */}
        <div
          className={`${
            mobilePane === 'right' ? 'flex flex-1 min-h-0 w-full' : 'hidden'
          } lg:flex lg:flex-none lg:w-auto lg:h-full`}
        >
          <RightInspector
            layer={selectedLayer}
            decoration={selectedDecoration}
            selectedItems={state.selectedItems}
            layers={state.layers}
            decorations={state.decorations}
            fonts={fonts}
            catalogSource={catalogSource}
            onUpdateLayer={handleUpdateLayer}
            onUpdateDecoration={handleUpdateDecoration}
            onAlignLayer={handleAlignLayer}
            onAlignDecoration={handleAlignDecoration}
            onAlignSelection={handleAlignSelection}
            onDistributeSelection={handleDistributeSelection}
            onApplyUniformGap={handleApplyUniformGap}
            onClearSelection={handleClearSelection}
            onDeleteSelected={handleDeleteSelected}
            onToggleLockSelected={handleToggleLockSelected}
            onAddTextLayer={handleAddTextLayer}
            onOpenShapesTab={() => {
              setLeftTab('shapes');
              setMobilePane('left');
            }}
            onCopyItem={handleCopySelected}
            onPasteItem={handlePasteCopied}
            onDuplicateSelected={handleDuplicateSelected}
            hasCopiedItem={
              copiedItem !== null &&
              (copiedItem.layers.length > 0 || copiedItem.shapes.length > 0)
            }
            justCopied={justCopied}
            onUploadCustomFont={handleUploadCustomFont}
          />
        </div>
      </div>

      {/* Responsive Mobile Bottom Tab Bar (hidden on lg+) */}
      <nav
        aria-label="Studio workspace views"
        className="lg:hidden shrink-0 bg-white/95 dark:bg-[#1E1E22]/95 backdrop-blur-md border-t border-zinc-200 dark:border-[#2A2A30] grid grid-cols-3 pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => {
            setMobileTabPulse({ id: 'left', nonce: Date.now() + Math.random() });
            setMobilePane('left');
          }}
          className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 min-h-[54px] py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
            mobilePane === 'left'
              ? 'text-violet-700 dark:text-[#A78BFA] bg-violet-500/[0.06] dark:bg-[#8B5CF6]/[0.1]'
              : 'text-zinc-500 dark:text-[#A1A1AA]'
          }`}
        >
          {mobileTabPulse?.id === 'left' && (
            <span
              key={mobileTabPulse.nonce}
              aria-hidden="true"
              onAnimationEnd={() =>
                setMobileTabPulse((cur) => (cur?.nonce === mobileTabPulse.nonce ? null : cur))
              }
              className="tab-gradient-burst pointer-events-none absolute inset-0"
            />
          )}
          <Layers className="relative z-10 w-[18px] h-[18px]" />
          <span className="relative z-10">Tools</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileTabPulse({ id: 'canvas', nonce: Date.now() + Math.random() });
            setMobilePane('canvas');
          }}
          className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 min-h-[54px] py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
            mobilePane === 'canvas'
              ? 'text-violet-700 dark:text-[#A78BFA] bg-violet-500/[0.06] dark:bg-[#8B5CF6]/[0.1]'
              : 'text-zinc-500 dark:text-[#A1A1AA]'
          }`}
        >
          {mobileTabPulse?.id === 'canvas' && (
            <span
              key={mobileTabPulse.nonce}
              aria-hidden="true"
              onAnimationEnd={() =>
                setMobileTabPulse((cur) => (cur?.nonce === mobileTabPulse.nonce ? null : cur))
              }
              className="tab-gradient-burst pointer-events-none absolute inset-0"
            />
          )}
          <ImageIcon className="relative z-10 w-[18px] h-[18px]" />
          <span className="relative z-10">Canvas</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileTabPulse({ id: 'right', nonce: Date.now() + Math.random() });
            setMobilePane('right');
          }}
          className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 min-h-[54px] py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
            mobilePane === 'right'
              ? 'text-violet-700 dark:text-[#A78BFA] bg-violet-500/[0.06] dark:bg-[#8B5CF6]/[0.1]'
              : 'text-zinc-500 dark:text-[#A1A1AA]'
          }`}
        >
          {mobileTabPulse?.id === 'right' && (
            <span
              key={mobileTabPulse.nonce}
              aria-hidden="true"
              onAnimationEnd={() =>
                setMobileTabPulse((cur) => (cur?.nonce === mobileTabPulse.nonce ? null : cur))
              }
              className="tab-gradient-burst pointer-events-none absolute inset-0"
            />
          )}
          <SlidersHorizontal className="relative z-10 w-[18px] h-[18px]" />
          <span className="relative z-10">
            {state.selectedItems.length >= 2
              ? `Style (${state.selectedItems.length})`
              : 'Style'}
          </span>
        </button>
      </nav>

      {/* High-Resolution Export Modal */}
      {exportOpen && (
        <ExportModal
          isOpen={exportOpen}
          onClose={() => setExportOpen(false)}
          background={state.background}
          layers={state.layers}
          decorations={state.decorations}
          border={state.border}
          watermark={state.watermark}
          fonts={fonts}
        />
      )}
    </div>
  );
}
