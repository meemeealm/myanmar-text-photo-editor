import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Frame,
  Grid3x3,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Plus,
  Shapes,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  ASPECT_RATIO_PRESETS,
  GRADIENT_PRESETS,
  SOLID_COLOR_SWATCHES,
  TYPOGRAPHY_PRESETS,
} from '../constants/presets';
import type {
  AspectRatioPreset,
  BackgroundConfig,
  BackgroundMode,
  BorderConfig,
  BorderStyle,
  DecorativeLayer,
  DecorativeShapeKind,
  FontItem,
  GridConfig,
  GridPreset,
  SelectionItemRef,
  TextLayer,
  TypographyPreset,
  WatermarkConfig,
  WatermarkMode,
  WatermarkPosition,
  WatermarkStyle,
} from '../types/editor';
import { buildShapePaths, SHAPE_CATALOG } from '../utils/shapeRenderer';

export type LeftTab = 'background' | 'presets' | 'shapes' | 'layers' | 'canvas';

interface LeftSidebarProps {
  activeTab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  background: BackgroundConfig;
  layers: TextLayer[];
  selectedLayerId: string | null;
  decorations: DecorativeLayer[];
  selectedDecorationId: string | null;
  selectedItems: SelectionItemRef[];
  fonts: FontItem[];
  grid: GridConfig;
  border: BorderConfig;
  watermark: WatermarkConfig;
  onUpdateGrid: (patch: Partial<GridConfig>) => void;
  onUpdateBorder: (patch: Partial<BorderConfig>) => void;
  onUpdateWatermark: (patch: Partial<WatermarkConfig>) => void;
  onUploadWatermarkImage: (file: File) => void;
  onUpdateBackground: (patch: Partial<BackgroundConfig>) => void;
  onUploadImage: (file: File) => void;
  onSelectAspectRatio: (preset: AspectRatioPreset) => void;
  onSetCustomSize: (width: number, height: number) => void;
  onApplyPreset: (preset: TypographyPreset) => void;
  onAddTextLayer: () => void;
  onAddDecoration: (kind: DecorativeShapeKind) => void;
  onAddQuotePair: (style: 'guillemet' | 'curly') => void;
  hasCopiedItem: boolean;
  onPasteItem: () => void;
  onSelectLayer: (id: string) => void;
  onSelectDecoration: (id: string) => void;
  onToggleItemSelection: (kind: 'text' | 'shape', id: string) => void;
  onSelectAll: () => void;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>) => void;
  onUpdateDecoration: (id: string, patch: Partial<DecorativeLayer>) => void;
  onDuplicateLayer: (id: string) => void;
  onDuplicateDecoration: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onDeleteDecoration: (id: string) => void;
  onMoveLayerOrder: (id: string, direction: 'forward' | 'backward') => void;
  onMoveDecorationOrder: (id: string, direction: 'forward' | 'backward') => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  background,
  layers,
  selectedLayerId,
  decorations,
  selectedDecorationId,
  selectedItems,
  fonts,
  grid,
  border,
  watermark,
  onUpdateGrid,
  onUpdateBorder,
  onUpdateWatermark,
  onUploadWatermarkImage,
  onUpdateBackground,
  onUploadImage,
  onSelectAspectRatio,
  onSetCustomSize,
  onApplyPreset,
  onAddTextLayer,
  onAddDecoration,
  onAddQuotePair,
  hasCopiedItem,
  onPasteItem,
  onSelectLayer,
  onSelectDecoration,
  onToggleItemSelection,
  onSelectAll,
  onUpdateLayer,
  onUpdateDecoration,
  onDuplicateLayer,
  onDuplicateDecoration,
  onDeleteLayer,
  onDeleteDecoration,
  onMoveLayerOrder,
  onMoveDecorationOrder,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const watermarkFileRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [watermarkImageError, setWatermarkImageError] = useState<string | null>(null);
  const [draftWidth, setDraftWidth] = useState<string>(String(background.canvasWidth));
  const [draftHeight, setDraftHeight] = useState<string>(String(background.canvasHeight));
  const [canvasSubTab, setCanvasSubTab] = useState<'grid' | 'frame'>('grid');
  const [borderOpen, setBorderOpen] = useState(true);
  const [watermarkOpen, setWatermarkOpen] = useState(true);
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const bgMenuRef = useRef<HTMLDivElement>(null);
  const [tabPulse, setTabPulse] = useState<{ id: LeftTab; nonce: number } | null>(null);

  useEffect(() => {
    if (!bgMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bgMenuRef.current && !bgMenuRef.current.contains(e.target as Node)) {
        setBgMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [bgMenuOpen]);

  useEffect(() => {
    setDraftWidth(String(background.canvasWidth));
    setDraftHeight(String(background.canvasHeight));
  }, [background.canvasWidth, background.canvasHeight]);

  const commitCustomSize = (wStr = draftWidth, hStr = draftHeight) => {
    const parsedW = Number(wStr);
    const parsedH = Number(hStr);
    const nextW = Number.isFinite(parsedW) && parsedW > 0 ? parsedW : background.canvasWidth;
    const nextH = Number.isFinite(parsedH) && parsedH > 0 ? parsedH : background.canvasHeight;
    onSetCustomSize(nextW, nextH);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setImageError('Please select a JPG, PNG, WebP, or GIF image.');
      return;
    }
    setImageError(null);
    onUploadImage(file);
  };

  const handleWatermarkLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/png', 'image/webp', 'image/jpeg', 'image/svg+xml', 'image/gif'].includes(
        file.type
      )
    ) {
      setWatermarkImageError('Please select a PNG, SVG, WebP, JPG, or GIF logo.');
      return;
    }
    setWatermarkImageError(null);
    onUploadWatermarkImage(file);
  };

  const layersTopFirst = [...layers].reverse();
  const decorationsTopFirst = [...decorations].reverse();
  const selectedKeySet = new Set(selectedItems.map((i) => `${i.kind}:${i.id}`));
  const totalCanvasItems = layers.length + decorations.length;

  return (
    <aside className="w-full lg:w-[328px] shrink-0 bg-white dark:bg-[#1E1E22] lg:border-r border-zinc-200 dark:border-[#2A2A30] flex flex-col h-full overflow-hidden">
      {/* Segmented Navigation Tabs */}
      <div className="p-2 border-b border-zinc-200 dark:border-[#2A2A30] shrink-0">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214]">
          {(
            [
              { id: 'background', label: 'Backdrop', icon: ImageIcon },
              { id: 'presets', label: 'Presets', icon: Sparkles },
              { id: 'shapes', label: 'Shapes', icon: Shapes },
              { id: 'layers', label: 'Layers', icon: Layers },
              { id: 'canvas', label: 'Canvas', icon: Frame },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const pulsing = tabPulse?.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTabPulse({ id: tab.id, nonce: Date.now() + Math.random() });
                  onTabChange(tab.id);
                }}
                className={`relative overflow-hidden flex flex-col items-center justify-center gap-0.5 min-h-[44px] lg:min-h-0 py-2 lg:py-1.5 px-1 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-sm'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#E4E4E7]'
                }`}
              >
                {pulsing && (
                  <span
                    key={tabPulse.nonce}
                    aria-hidden="true"
                    onAnimationEnd={() =>
                      setTabPulse((cur) => (cur?.nonce === tabPulse.nonce ? null : cur))
                    }
                    className="tab-gradient-burst pointer-events-none absolute inset-0 rounded-md"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 pb-8 lg:pb-4 space-y-6">
        {activeTab === 'background' && (
          <>
            {/* Mode Switch */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Background
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                  {background.canvasWidth} × {background.canvasHeight}
                </span>
              </div>
              {(() => {
                const bgModes: Array<{ id: BackgroundMode; label: string }> = [
                  { id: 'image', label: 'Photo' },
                  { id: 'solid', label: 'Solid' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'transparent', label: 'Transparent' },
                ];
                const activeMode =
                  bgModes.find((m) => m.id === background.mode) ?? bgModes[0];
                const renderModeThumb = (modeId: BackgroundMode) => {
                  if (modeId === 'image') {
                    return <ImageIcon className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] shrink-0" />;
                  }
                  if (modeId === 'solid') {
                    return (
                      <span
                        className="w-3.5 h-3.5 rounded-[3px] border border-black/15 dark:border-white/20 shrink-0"
                        style={{ backgroundColor: background.solidColor }}
                      />
                    );
                  }
                  if (modeId === 'gradient') {
                    return (
                      <span
                        className="w-3.5 h-3.5 rounded-[3px] border border-black/15 dark:border-white/20 shrink-0"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${background.gradient.stops[0]}, ${background.gradient.stops[1]})`,
                        }}
                      />
                    );
                  }
                  return (
                    <span
                      className="w-3.5 h-3.5 rounded-[3px] border border-zinc-300 dark:border-[#3A3A44] shrink-0"
                      style={{
                        backgroundColor: 'var(--checker-a)',
                        backgroundImage:
                          'repeating-conic-gradient(var(--checker-b) 0% 25%, transparent 0% 50%)',
                        backgroundSize: '6px 6px',
                      }}
                    />
                  );
                };

                return (
                  <div ref={bgMenuRef} className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={bgMenuOpen}
                      onClick={() => setBgMenuOpen((v) => !v)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-lg bg-zinc-50 dark:bg-[#121214] border text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 ${
                        bgMenuOpen
                          ? 'border-[#7C3AED]/70 dark:border-[#8B5CF6]/70 ring-1 ring-[#7C3AED]/25 dark:ring-[#8B5CF6]/30'
                          : 'border-zinc-200 dark:border-[#2A2A30]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {renderModeThumb(activeMode.id)}
                        <span className="truncate">{activeMode.label}</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 dark:text-[#A1A1AA] shrink-0 transition-transform ${
                          bgMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {bgMenuOpen && (
                      <div
                        role="listbox"
                        aria-label="Background mode"
                        className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-lg bg-white dark:bg-[#1A1A1E] border border-zinc-200 dark:border-[#32323A] shadow-xl p-1 space-y-0.5"
                      >
                        {bgModes.map((mode) => {
                          const isSelected = background.mode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                onUpdateBackground({ mode: mode.id });
                                setBgMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 min-h-[38px] rounded-md text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 text-zinc-900 dark:text-[#F4F4F5]'
                                  : 'text-zinc-700 dark:text-[#D4D4D8] hover:bg-zinc-100 dark:hover:bg-[#27272D]'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                {renderModeThumb(mode.id)}
                                <span>{mode.label}</span>
                              </span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* Transparent Mode */}
            {background.mode === 'transparent' && (
              <section className="rounded-lg p-3.5 border border-violet-500/35 dark:border-[#8B5CF6]/40 bg-violet-500/[0.08] dark:bg-[#8B5CF6]/[0.12] flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="w-10 h-10 shrink-0 rounded-md border border-zinc-300 dark:border-[#3A3A44]"
                  style={{
                    backgroundColor: 'var(--checker-a)',
                    backgroundImage:
                      'repeating-conic-gradient(var(--checker-b) 0% 25%, transparent 0% 50%)',
                    backgroundSize: '12px 12px',
                  }}
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5]">
                    Transparent Backdrop
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-[#A1A1AA] leading-relaxed">
                    Checkerboard is preview-only. Export as PNG for a clean transparent background.
                  </p>
                </div>
              </section>
            )}

            {/* Photo Upload Mode */}
            {background.mode === 'image' && (
              <section className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-5 px-4 rounded-lg border border-dashed border-zinc-300 dark:border-[#3A3A44] hover:border-[#7C3AED] bg-zinc-50 dark:bg-[#121214]/70 hover:bg-zinc-100 dark:hover:bg-[#121214] transition-colors flex flex-col items-center justify-center gap-2 text-center"
                >
                  <Upload className="w-5 h-5 text-violet-600 dark:text-[#A78BFA]" />
                  <div className="text-xs font-medium text-zinc-800 dark:text-[#E4E4E7]">
                    {background.imageUrl ? 'Replace Photo / GIF' : 'Upload Photo or GIF'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                    JPG, PNG, WebP, or GIF · Animated GIFs supported
                  </div>
                </button>
                {imageError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{imageError}</p>
                )}

                {background.imageUrl && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-[#A1A1AA]">
                      <span className="truncate max-w-[160px]">
                        {background.imageName || 'Uploaded photo'}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-500 dark:text-[#71717A]">
                        {background.imageNaturalWidth}×{background.imageNaturalHeight}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateBackground({ imageFit: 'cover' })}
                        className={`py-1.5 px-2.5 rounded text-xs font-medium border transition-colors ${
                          background.imageFit === 'cover'
                            ? 'bg-zinc-100 dark:bg-[#2A2A30] border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                            : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#E4E4E7]'
                        }`}
                      >
                        Fill Frame
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBackground({ imageFit: 'contain' })}
                        className={`py-1.5 px-2.5 rounded text-xs font-medium border transition-colors ${
                          background.imageFit === 'contain'
                            ? 'bg-zinc-100 dark:bg-[#2A2A30] border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                            : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#E4E4E7]'
                        }`}
                      >
                        Contain Fit
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Solid Color Mode */}
            {background.mode === 'solid' && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                    Solid Color
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={background.solidColor}
                      onChange={(e) => onUpdateBackground({ solidColor: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      aria-label="Pick solid background color"
                    />
                    <span className="text-xs font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                      {background.solidColor}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {SOLID_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateBackground({ solidColor: hex })}
                      className={`h-8 rounded-md border transition-transform hover:scale-105 ${
                        background.solidColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/40'
                          : 'border-black/15 dark:border-white/10'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Gradient Mode */}
            {background.mode === 'gradient' && (
              <section className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                    Gradient Presets
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {GRADIENT_PRESETS.map((preset) => {
                      const bg =
                        preset.gradient.type === 'radial'
                          ? `radial-gradient(circle, ${preset.gradient.stops[0]}, ${preset.gradient.stops[1]})`
                          : `linear-gradient(${preset.gradient.angle}deg, ${preset.gradient.stops[0]}, ${preset.gradient.stops[1]})`;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onUpdateBackground({ gradient: preset.gradient })}
                          className="h-10 rounded-md border border-black/10 dark:border-white/10 hover:border-[#7C3AED] transition-colors"
                          style={{ background: bg }}
                          title={preset.name}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Custom 2-Stop Gradient Builder */}
                <div className="space-y-3 pt-2 border-t border-zinc-300 dark:border-[#3A3A44]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                      Custom
                    </span>
                    <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
                      {(['linear', 'radial'] as const).map((gType) => (
                        <button
                          key={gType}
                          type="button"
                          onClick={() =>
                            onUpdateBackground({
                              gradient: { ...background.gradient, type: gType },
                            })
                          }
                          className={`px-2 py-0.5 text-[11px] rounded capitalize ${
                            background.gradient.type === gType
                              ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                              : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                          }`}
                        >
                          {gType}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                      <input
                        type="color"
                        value={background.gradient.stops[0]}
                        onChange={(e) =>
                          onUpdateBackground({
                            gradient: {
                              ...background.gradient,
                              stops: [e.target.value, background.gradient.stops[1]],
                            },
                          })
                        }
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      />
                      <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                        {background.gradient.stops[0]}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                      <input
                        type="color"
                        value={background.gradient.stops[1]}
                        onChange={(e) =>
                          onUpdateBackground({
                            gradient: {
                              ...background.gradient,
                              stops: [background.gradient.stops[0], e.target.value],
                            },
                          })
                        }
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      />
                      <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                        {background.gradient.stops[1]}
                      </span>
                    </label>
                  </div>

                  {background.gradient.type === 'linear' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-[#A1A1AA]">
                        <span>Angle</span>
                        <span className="font-mono tabular-nums">{background.gradient.angle}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={background.gradient.angle}
                        onChange={(e) =>
                          onUpdateBackground({
                            gradient: {
                              ...background.gradient,
                              angle: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Aspect Ratio Presets */}
            <section className="space-y-2.5 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Aspect Ratio
                </h3>
                <Palette className="w-3.5 h-3.5 text-zinc-400 dark:text-[#71717A]" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ASPECT_RATIO_PRESETS.map((preset) => {
                  const active = background.aspectRatio === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectAspectRatio(preset.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors ${
                        active
                          ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-violet-800 dark:text-[#DDD6FE]'
                          : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                      }`}
                    >
                      <span className="font-medium">{preset.label}</span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-500 dark:text-[#A1A1AA]">
                        {preset.ratioText}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    onUpdateBackground({ aspectRatio: 'custom' })
                  }
                  className={`col-span-2 flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors ${
                    background.aspectRatio === 'custom'
                      ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-violet-800 dark:text-[#DDD6FE]'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-700 dark:text-[#D4D4D8] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                  }`}
                >
                  <span className="font-medium">Custom</span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-500 dark:text-[#A1A1AA]">
                    {background.canvasWidth} × {background.canvasHeight} px
                  </span>
                </button>
              </div>

              {background.aspectRatio === 'custom' && (
                <div className="pt-1 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] focus-within:border-[#7C3AED]">
                      <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">W</span>
                      <input
                        type="number"
                        min={200}
                        max={4096}
                        value={draftWidth}
                        onChange={(e) => setDraftWidth(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitCustomSize();
                        }}
                        className="w-full text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                        aria-label="Custom canvas width in pixels"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        const w = background.canvasHeight;
                        const h = background.canvasWidth;
                        setDraftWidth(String(w));
                        setDraftHeight(String(h));
                        onSetCustomSize(w, h);
                      }}
                      className="p-1.5 rounded border border-zinc-200 dark:border-[#2A2A30] bg-zinc-50 dark:bg-[#121214] text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:border-zinc-300 dark:hover:border-[#3F3F46] transition-colors shrink-0"
                      title="Swap width and height"
                      aria-label="Swap width and height"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>

                    <label className="flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] focus-within:border-[#7C3AED]">
                      <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">H</span>
                      <input
                        type="number"
                        min={200}
                        max={4096}
                        value={draftHeight}
                        onChange={(e) => setDraftHeight(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitCustomSize();
                        }}
                        className="w-full text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                        aria-label="Custom canvas height in pixels"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                      Range: 200 – 4096 px
                    </span>
                    <button
                      type="button"
                      onClick={() => commitCustomSize()}
                      className="px-3 py-1 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      Apply Size
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'presets' && (
          <section className="space-y-3">
            <div className="space-y-0.5">
              <h2 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Presets
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                Click a preset to style the active text layer or create a new one.
              </p>
            </div>
            <div className="space-y-2">
              {TYPOGRAPHY_PRESETS.map((preset) => {
                const font = fonts.find((f) => f.id === preset.fontId);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="w-full text-left p-3 rounded-lg bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/80 transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5] group-hover:text-violet-700 dark:group-hover:text-[#DDD6FE] transition-colors">
                        {preset.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-[#71717A] truncate max-w-[100px]">
                        {font?.name || 'Unicode'}
                      </span>
                    </div>
                    <div
                      className="text-sm text-zinc-700 dark:text-[#D4D4D8] leading-[1.6] truncate py-0.5"
                      style={{
                        fontFamily: font
                          ? `"${font.family}", "Noto Sans Myanmar", sans-serif`
                          : '"Noto Sans Myanmar", sans-serif',
                      }}
                      lang="my"
                    >
                      {preset.sampleText}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'shapes' && (
          <div className="space-y-5">
            {/* Quick Quote Mark Pairs */}
            <section className="space-y-2.5">
              <div className="space-y-0.5">
                <h2 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Quote Marks
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddQuotePair('guillemet')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <span>« » Pair</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddQuotePair('curly')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-zinc-900 dark:text-[#F4F4F5] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <span>❝ ❞ Pair</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {SHAPE_CATALOG.filter((item) => item.category === 'quotes').map((item) => {
                  const thumbW = 40;
                  const thumbH = 34;
                  const paths = buildShapePaths(item.kind, thumbW, thumbH, 0);
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => onAddDecoration(item.kind)}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/80 transition-colors group"
                    >
                      <svg
                        width={thumbW}
                        height={thumbH}
                        viewBox={`${-thumbW / 2} ${-thumbH / 2} ${thumbW} ${thumbH}`}
                        className="overflow-visible text-violet-600 dark:text-[#A78BFA] group-hover:scale-105 transition-transform"
                      >
                        {paths.map((d, i) => (
                          <path key={i} d={d} fill="currentColor" />
                        ))}
                      </svg>
                      <span className="text-[11px] font-medium text-zinc-700 dark:text-[#D4D4D8] truncate w-full text-center">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Myanmar Dividers & Ornaments */}
            <section className="space-y-2.5 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Myanmar Dividers & Accents
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {SHAPE_CATALOG.filter((item) => item.category === 'dividers').map((item) => {
                  const isWide = item.defaultWidth > item.defaultHeight * 2;
                  const thumbW = isWide ? 84 : 32;
                  const thumbH = isWide ? 22 : 32;
                  const paths = buildShapePaths(
                    item.kind,
                    thumbW,
                    thumbH,
                    item.defaultCornerRadius
                  );
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => onAddDecoration(item.kind)}
                      className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/80 transition-colors group"
                    >
                      <div className="h-8 flex items-center justify-center">
                        <svg
                          width={thumbW}
                          height={thumbH}
                          viewBox={`${-thumbW / 2} ${-thumbH / 2} ${thumbW} ${thumbH}`}
                          className="overflow-visible text-violet-600 dark:text-[#A78BFA] group-hover:scale-105 transition-transform"
                        >
                          {paths.map((d, i) => (
                            <path
                              key={i}
                              d={d}
                              fill={item.strokeOnly ? 'none' : 'currentColor'}
                              stroke={item.strokeOnly ? 'currentColor' : 'none'}
                              strokeWidth={item.strokeOnly ? 3 : 0}
                              strokeLinecap="square"
                            />
                          ))}
                        </svg>
                      </div>
                      <span className="text-[11px] font-medium text-zinc-700 dark:text-[#D4D4D8] truncate w-full text-center">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Decorative Shapes */}
            <section className="space-y-2.5 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Decorative Shapes
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {SHAPE_CATALOG.filter((item) => item.category === 'shapes').map((item) => {
                  const thumbW =
                    item.kind === 'pill'
                      ? 68
                      : item.kind === 'arch'
                      ? 32
                      : item.kind === 'speech-bubble' ||
                        item.kind === 'thought-bubble' ||
                        item.kind === 'square-block'
                      ? 48
                      : item.kind === 'comic-burst'
                      ? 42
                      : 36;
                  const thumbH =
                    item.kind === 'pill'
                      ? 24
                      : item.kind === 'arch'
                      ? 38
                      : item.kind === 'speech-bubble' ||
                        item.kind === 'thought-bubble' ||
                        item.kind === 'square-block'
                      ? 32
                      : 36;
                  const paths = buildShapePaths(
                    item.kind,
                    thumbW,
                    thumbH,
                    Math.min(8, item.defaultCornerRadius)
                  );
                  const outlinePreview = item.kind === 'arch';
                  const strongOutline =
                    item.kind === 'speech-bubble' ||
                    item.kind === 'thought-bubble' ||
                    item.kind === 'comic-burst' ||
                    item.kind === 'square-block';
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => onAddDecoration(item.kind)}
                      className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/80 transition-colors group"
                    >
                      <div className="h-10 flex items-center justify-center">
                        <svg
                          width={thumbW}
                          height={thumbH}
                          viewBox={`${-thumbW / 2} ${-thumbH / 2} ${thumbW} ${thumbH}`}
                          className="overflow-visible text-violet-600 dark:text-[#A78BFA] group-hover:scale-105 transition-transform"
                        >
                          {paths.map((d, i) => (
                            <path
                              key={i}
                              d={d}
                              fill={outlinePreview ? 'none' : 'currentColor'}
                              fillOpacity={outlinePreview ? 0 : strongOutline ? 0.22 : 0.85}
                              stroke="currentColor"
                              strokeWidth={outlinePreview ? 2.5 : strongOutline ? 1.8 : 1}
                              strokeLinejoin="round"
                            />
                          ))}
                        </svg>
                      </div>
                      <span className="text-[11px] font-medium text-zinc-700 dark:text-[#D4D4D8] truncate w-full text-center">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'layers' && (
          <div className="space-y-5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onAddTextLayer}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Text</span>
              </button>
              <button
                type="button"
                onClick={() => onTabChange('shapes')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] transition-colors whitespace-nowrap"
              >
                <Shapes className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                <span>Shapes</span>
              </button>
              {hasCopiedItem && (
                <button
                  type="button"
                  onClick={onPasteItem}
                  title="Paste copied item (Ctrl+V)"
                  className="flex items-center justify-center gap-1 py-2 px-2.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                  <span>Paste</span>
                </button>
              )}
            </div>

            {totalCanvasItems >= 2 && (
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-[#71717A] -mt-2">
                <span>Shift+Click rows to multi-select</span>
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="font-medium text-violet-600 dark:text-[#A78BFA] hover:underline"
                >
                  Select All
                </button>
              </div>
            )}

            {/* Text Layers */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Text Layers
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                  {layers.length}
                </span>
              </div>

              {layers.length === 0 ? (
                <div className="py-6 px-4 text-center rounded-lg border border-dashed border-zinc-300 dark:border-[#2A2A30] space-y-1.5">
                  <p className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                    No text layers yet
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                    Add a Burmese text layer above or pick a preset.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {layersTopFirst.map((layer, idxInReversed) => {
                    const isSelected =
                      layer.id === selectedLayerId || selectedKeySet.has(`text:${layer.id}`);
                    const canBringForward = idxInReversed > 0;
                    const canSendBackward = idxInReversed < layersTopFirst.length - 1;

                    return (
                      <div
                        key={layer.id}
                        onClick={(e) => {
                          if (e.shiftKey || e.metaKey || e.ctrlKey) {
                            onToggleItemSelection('text', layer.id);
                          } else {
                            onSelectLayer(layer.id);
                          }
                        }}
                        className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-zinc-100 dark:bg-[#26262D] border-[#7C3AED]/80'
                            : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-medium truncate leading-[1.6] ${
                                layer.visible
                                  ? 'text-zinc-900 dark:text-[#F4F4F5]'
                                  : 'text-zinc-400 dark:text-[#71717A] line-through'
                              }`}
                              lang="my"
                            >
                              {layer.text.trim() || 'Empty Text Layer'}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#71717A] font-mono tabular-nums">
                              {layer.fontSize}px · {layer.rotation}°
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={!canBringForward}
                              onClick={() => onMoveLayerOrder(layer.id, 'forward')}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36] disabled:opacity-30 disabled:pointer-events-none"
                              title="Bring Forward"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!canSendBackward}
                              onClick={() => onMoveLayerOrder(layer.id, 'backward')}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36] disabled:opacity-30 disabled:pointer-events-none"
                              title="Send Backward"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                            >
                              {layer.visible ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-zinc-400 dark:text-[#71717A]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                            >
                              {layer.locked ? (
                                <Lock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateLayer(layer.id)}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title="Duplicate Layer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteLayer(layer.id)}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title="Delete Layer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Decorative Shapes & Quote Marks */}
            <section className="space-y-2 pt-3 border-t border-zinc-300 dark:border-[#3A3A44]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Shapes & Quote Marks
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                  {decorations.length}
                </span>
              </div>

              {decorations.length === 0 ? (
                <div className="py-4 px-3 text-center rounded-lg border border-dashed border-zinc-300 dark:border-[#2A2A30]">
                  <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                    No shapes added yet. Open the Shapes tab to insert quote marks, dividers, or frames.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {decorationsTopFirst.map((shape, idxInReversed) => {
                    const isSelected =
                      shape.id === selectedDecorationId || selectedKeySet.has(`shape:${shape.id}`);
                    const canBringForward = idxInReversed > 0;
                    const canSendBackward = idxInReversed < decorationsTopFirst.length - 1;

                    return (
                      <div
                        key={shape.id}
                        onClick={(e) => {
                          if (e.shiftKey || e.metaKey || e.ctrlKey) {
                            onToggleItemSelection('shape', shape.id);
                          } else {
                            onSelectDecoration(shape.id);
                          }
                        }}
                        className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-zinc-100 dark:bg-[#26262D] border-[#7C3AED]/80'
                            : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-medium truncate ${
                                shape.visible
                                  ? 'text-zinc-900 dark:text-[#F4F4F5]'
                                  : 'text-zinc-400 dark:text-[#71717A] line-through'
                              }`}
                            >
                              {shape.name}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#71717A] font-mono tabular-nums">
                              {shape.width}×{shape.height} ·{' '}
                              {shape.placement === 'behind' ? 'Behind' : 'Front'}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={!canBringForward}
                              onClick={() => onMoveDecorationOrder(shape.id, 'forward')}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36] disabled:opacity-30 disabled:pointer-events-none"
                              title="Bring Forward"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!canSendBackward}
                              onClick={() => onMoveDecorationOrder(shape.id, 'backward')}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36] disabled:opacity-30 disabled:pointer-events-none"
                              title="Send Backward"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDecoration(shape.id, { visible: !shape.visible })
                              }
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title={shape.visible ? 'Hide Shape' : 'Show Shape'}
                            >
                              {shape.visible ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-zinc-400 dark:text-[#71717A]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDecoration(shape.id, { locked: !shape.locked })
                              }
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title={shape.locked ? 'Unlock Shape' : 'Lock Shape'}
                            >
                              {shape.locked ? (
                                <Lock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateDecoration(shape.id)}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title="Duplicate Shape"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDecoration(shape.id)}
                              className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36]"
                              title="Delete Shape"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'canvas' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
              <button
                type="button"
                onClick={() => setCanvasSubTab('grid')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  canvasSubTab === 'grid'
                    ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-sm'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#E4E4E7]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span>Grid</span>
                {grid.enabled && <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />}
              </button>
              <button
                type="button"
                onClick={() => setCanvasSubTab('frame')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  canvasSubTab === 'frame'
                    ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-sm'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#E4E4E7]'
                }`}
              >
                <Frame className="w-3.5 h-3.5" />
                <span>Frame</span>
                {(border.enabled || watermark.enabled) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />
                )}
              </button>
            </div>

        {canvasSubTab === 'grid' && (
          <section className="space-y-5">
            {/* Master Grid On / Off */}
            <div
              className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                grid.enabled
                  ? 'bg-violet-500/[0.08] dark:bg-[#8B5CF6]/[0.12] border-violet-500/35 dark:border-[#8B5CF6]/40 shadow-[inset_0_1px_0_rgba(139,92,246,0.12)]'
                  : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30]'
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5]">
                  Canvas Grid
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={grid.enabled}
                aria-label="Toggle canvas grid"
                onClick={() => onUpdateGrid({ enabled: !grid.enabled })}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors after:content-[''] after:absolute after:-inset-2 ${
                  grid.enabled
                    ? 'bg-[#7C3AED] border-[#7C3AED]'
                    : 'bg-zinc-200 dark:bg-[#1E1E22] border-zinc-300 dark:border-[#32323A]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
                    grid.enabled ? 'translate-x-[17px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            {/* Grid Divisions */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Grid Divisions
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                  {grid.columns} × {grid.rows}
                </span>
              </div>
              <select
                aria-label="Grid division preset"
                value={grid.preset}
                onChange={(e) => {
                  const preset = e.target.value as GridPreset;
                  const presetMap: Record<GridPreset, { cols: number; rows: number }> = {
                    thirds: { cols: 3, rows: 3 },
                    '4x4': { cols: 4, rows: 4 },
                    '8x8': { cols: 8, rows: 8 },
                    custom: { cols: grid.columns, rows: grid.rows },
                  };
                  const dims = presetMap[preset];
                  onUpdateGrid({
                    enabled: true,
                    preset,
                    columns: dims.cols,
                    rows: dims.rows,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 cursor-pointer transition-all"
              >
                <option value="thirds">Rule of Thirds (3 × 3)</option>
                <option value="4x4">4 × 4 Grid</option>
                <option value="8x8">8 × 8 Fine</option>
                <option value="custom">Custom ({grid.columns} × {grid.rows})</option>
              </select>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Columns</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {grid.columns}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    value={grid.columns}
                    onChange={(e) =>
                      onUpdateGrid({
                        enabled: true,
                        preset: 'custom',
                        columns: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Rows</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {grid.rows}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    value={grid.rows}
                    onChange={(e) =>
                      onUpdateGrid({
                        enabled: true,
                        preset: 'custom',
                        rows: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </div>

            {/* Guides & Snapping */}
            <div className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Guides & Snapping
              </h3>

              {(
                [
                  {
                    key: 'showCenterCrosshair',
                    label: 'Center Crosshair',
                    value: grid.showCenterCrosshair,
                  },
                  {
                    key: 'showSafeMargin',
                    label: 'Safe Margin Frame',
                    value: grid.showSafeMargin,
                  },
                  {
                    key: 'snapToGrid',
                    label: 'Snap to Grid Lines',
                    value: grid.snapToGrid,
                  },
                  {
                    key: 'snapToLayers',
                    label: 'Snap to Other Layers',
                    value: grid.snapToLayers,
                  },
                ] as const
              ).map((toggle) => (
                <div key={toggle.key} className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#D4D4D8]">{toggle.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={toggle.value}
                    aria-label={toggle.label}
                    onClick={() => onUpdateGrid({ [toggle.key]: !toggle.value })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      toggle.value
                        ? 'bg-[#7C3AED] border-[#7C3AED]'
                        : 'bg-zinc-200 dark:bg-[#121214] border-zinc-300 dark:border-[#32323A]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
                        toggle.value ? 'translate-x-[17px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              ))}

              {grid.showSafeMargin && (
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Safe Margin</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {grid.safeMarginPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    step={1}
                    value={grid.safeMarginPercent}
                    onChange={(e) =>
                      onUpdateGrid({ safeMarginPercent: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}
            </div>

            {/* Grid Appearance */}
            <div className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Line Appearance
                </span>
                <div className="flex items-center gap-1.5">
                  {['#FFFFFF', '#18181B', '#7C3AED', '#38BDF8'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateGrid({ color: hex })}
                      className={`w-5 h-5 rounded-sm border ${
                        grid.color.toLowerCase() === hex.toLowerCase()
                          ? 'border-[#7C3AED] ring-1 ring-[#7C3AED]'
                          : 'border-black/15 dark:border-white/15'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-[#A1A1AA]">Grid Opacity</span>
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                    {Math.round(grid.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.8}
                  step={0.02}
                  value={grid.opacity}
                  onChange={(e) => onUpdateGrid({ opacity: Number(e.target.value) })}
                  className="w-full studio-slider"
                />
              </div>
            </div>
          </section>
        )}

        {canvasSubTab === 'frame' && (
          <div className="space-y-4">
            {/* Canvas Border Controls */}
            <section className="space-y-3">
              <div
                className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                  border.enabled
                    ? 'bg-violet-500/[0.08] dark:bg-[#8B5CF6]/[0.12] border-violet-500/35 dark:border-[#8B5CF6]/40 shadow-[inset_0_1px_0_rgba(139,92,246,0.12)]'
                    : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setBorderOpen((v) => !v)}
                  className="no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      borderOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5]">
                    Border
                  </span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={border.enabled}
                  aria-label="Toggle canvas border"
                  onClick={() => onUpdateBorder({ enabled: !border.enabled })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors after:content-[''] after:absolute after:-inset-2 ${
                    border.enabled
                      ? 'bg-[#7C3AED] border-[#7C3AED]'
                      : 'bg-zinc-200 dark:bg-[#1E1E22] border-zinc-300 dark:border-[#32323A]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
                      border.enabled ? 'translate-x-[17px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>

              {borderOpen && (
                <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  {(
                    [
                      { id: 'single', label: 'Single' },
                      { id: 'double', label: 'Double' },
                      { id: 'corners', label: 'Corners' },
                    ] as Array<{ id: BorderStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateBorder({ enabled: true, style: item.id })}
                      className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        border.style === item.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Color</span>
                  <div className="flex items-center gap-1.5">
                    {['#FFFFFF', '#18181B', '#7C3AED', '#E4E4E7'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateBorder({ enabled: true, color: hex })}
                        className={`w-5 h-5 rounded-sm border ${
                          border.color.toLowerCase() === hex.toLowerCase()
                            ? 'border-[#7C3AED] ring-1 ring-[#7C3AED]'
                            : 'border-black/15 dark:border-white/15'
                        }`}
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                    <input
                      type="color"
                      value={border.color}
                      onChange={(e) => onUpdateBorder({ enabled: true, color: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      aria-label="Custom border color"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="border-thickness-select"
                    className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    Thickness
                  </label>
                  <select
                    id="border-thickness-select"
                    value={border.thickness}
                    onChange={(e) =>
                      onUpdateBorder({ enabled: true, thickness: Number(e.target.value) })
                    }
                    className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-mono tabular-nums text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
                  >
                    {Array.from(
                      new Set([1, 2, 3, 4, 6, 8, 12, 16, 20, 24, border.thickness])
                    )
                      .sort((a, b) => a - b)
                      .map((val) => (
                        <option key={val} value={val}>
                          {val} px
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Inset Margin</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {border.inset} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={120}
                    step={2}
                    value={border.inset}
                    onChange={(e) =>
                      onUpdateBorder({ enabled: true, inset: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                {border.style !== 'corners' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Corner Radius</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {border.radius} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={2}
                      value={border.radius}
                      onChange={(e) =>
                        onUpdateBorder({ enabled: true, radius: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="border-opacity-select"
                    className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    Opacity
                  </label>
                  <select
                    id="border-opacity-select"
                    value={Math.round(border.opacity * 100)}
                    onChange={(e) =>
                      onUpdateBorder({ enabled: true, opacity: Number(e.target.value) / 100 })
                    }
                    className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-mono tabular-nums text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
                  >
                    {Array.from(
                      new Set([
                        10,
                        20,
                        30,
                        40,
                        50,
                        60,
                        70,
                        80,
                        90,
                        100,
                        Math.round(border.opacity * 100),
                      ])
                    )
                      .sort((a, b) => a - b)
                      .map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              )}
            </section>

            {/* Watermark Stamp Controls */}
            <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
              <div
                className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                  watermark.enabled
                    ? 'bg-violet-500/[0.08] dark:bg-[#8B5CF6]/[0.12] border-violet-500/35 dark:border-[#8B5CF6]/40 shadow-[inset_0_1px_0_rgba(139,92,246,0.12)]'
                    : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setWatermarkOpen((v) => !v)}
                  className="no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      watermarkOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5]">
                    Watermark
                  </span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={watermark.enabled}
                  aria-label="Toggle watermark stamp"
                  onClick={() => onUpdateWatermark({ enabled: !watermark.enabled })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors after:content-[''] after:absolute after:-inset-2 ${
                    watermark.enabled
                      ? 'bg-[#7C3AED] border-[#7C3AED]'
                      : 'bg-zinc-200 dark:bg-[#1E1E22] border-zinc-300 dark:border-[#32323A]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
                      watermark.enabled ? 'translate-x-[17px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>

              {watermarkOpen && (
              <div className="space-y-3">
                {/* Text vs Logo Image Switch */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  {(
                    [
                      { id: 'text', label: 'Text Stamp' },
                      { id: 'image', label: 'Logo Image' },
                    ] as Array<{ id: WatermarkMode; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateWatermark({ enabled: true, mode: item.id })}
                      className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        watermark.mode === item.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {watermark.mode === 'text' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-600 dark:text-[#A1A1AA] block">
                      Stamp Text
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      lang="my"
                      value={watermark.text}
                      onChange={(e) =>
                        onUpdateWatermark({ enabled: true, text: e.target.value })
                      }
                      placeholder="@handle or မြန်မာစာသား..."
                      className="w-full px-3 py-2 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs text-zinc-900 dark:text-[#F4F4F5] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <input
                      ref={watermarkFileRef}
                      type="file"
                      accept="image/png,image/webp,image/jpeg,image/svg+xml,image/gif"
                      onChange={handleWatermarkLogoSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => watermarkFileRef.current?.click()}
                      className="w-full py-3.5 px-3 rounded-lg border border-dashed border-zinc-300 dark:border-[#3A3A44] hover:border-[#7C3AED] bg-zinc-50 dark:bg-[#121214]/70 hover:bg-zinc-100 dark:hover:bg-[#121214] transition-colors flex flex-col items-center justify-center gap-1.5 text-center"
                    >
                      <Upload className="w-4 h-4 text-violet-600 dark:text-[#A78BFA]" />
                      <div className="text-xs font-medium text-zinc-800 dark:text-[#E4E4E7]">
                        {watermark.imageUrl ? 'Replace Logo Image' : 'Upload Logo Picture'}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                        PNG, SVG, WebP, JPG, or GIF
                      </div>
                    </button>
                    {watermarkImageError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {watermarkImageError}
                      </p>
                    )}

                    {watermark.imageUrl && (
                      <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded border border-zinc-200 dark:border-[#2A2A30] bg-white dark:bg-[#1E1E22] flex items-center justify-center p-1 shrink-0 overflow-hidden">
                            <img
                              src={watermark.imageUrl}
                              alt="Uploaded logo preview"
                              className="max-w-full max-h-full object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] truncate">
                              {watermark.imageName || 'Logo image'}
                            </div>
                            {watermark.imageNaturalWidth && watermark.imageNaturalHeight && (
                              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                                {watermark.imageNaturalWidth} × {watermark.imageNaturalHeight} px
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWatermark({
                              imageUrl: null,
                              imageName: null,
                              imageNaturalWidth: null,
                              imageNaturalHeight: null,
                            })
                          }
                          className="p-1.5 rounded text-zinc-500 dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-200/70 dark:hover:bg-[#2E2E36] shrink-0"
                          title="Remove logo"
                          aria-label="Remove logo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  {(
                    [
                      { id: 'plain', label: 'Plain' },
                      { id: 'badge', label: 'Badge' },
                      { id: 'seal', label: 'Seal' },
                    ] as Array<{ id: WatermarkStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateWatermark({ enabled: true, style: item.id })}
                      className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        watermark.style === item.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA] block">
                    Anchor Position
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'top-left', label: 'Top Left' },
                        { id: 'top-center', label: 'Top Center' },
                        { id: 'top-right', label: 'Top Right' },
                        { id: 'bottom-left', label: 'Bottom Left' },
                        { id: 'bottom-center', label: 'Bottom Center' },
                        { id: 'bottom-right', label: 'Bottom Right' },
                      ] as Array<{ id: WatermarkPosition; label: string }>
                    ).map((pos) => {
                      const active = watermark.position === pos.id;
                      const alignV = pos.id.startsWith('top-') ? 'items-start' : 'items-end';
                      const alignH = pos.id.endsWith('-left')
                        ? 'justify-start'
                        : pos.id.endsWith('-right')
                        ? 'justify-end'
                        : 'justify-center';
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => onUpdateWatermark({ enabled: true, position: pos.id })}
                          title={pos.label}
                          aria-label={pos.label}
                          className={`h-8 p-1.5 rounded border flex ${alignV} ${alignH} transition-colors ${
                            active
                              ? 'bg-[#7C3AED]/15 border-[#7C3AED]'
                              : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-1.5 rounded-[1px] ${
                              active ? 'bg-[#7C3AED]' : 'bg-zinc-400 dark:bg-zinc-600'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {watermark.mode === 'text' && (
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-600 dark:text-[#A1A1AA] block">
                      Stamp Font
                    </label>
                    <select
                      value={watermark.fontId}
                      onChange={(e) =>
                        onUpdateWatermark({ enabled: true, fontId: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
                    >
                      {fonts.some((f) => f.source === 'custom') && (
                        <optgroup label="Custom Fonts">
                          {fonts
                            .filter((f) => f.source === 'custom')
                            .map((font) => (
                              <option key={font.id} value={font.id}>
                                {font.name}
                              </option>
                            ))}
                        </optgroup>
                      )}
                      <optgroup label="Myanmar Fonts">
                        {fonts
                          .filter((f) => f.source === 'github')
                          .map((font) => (
                            <option key={font.id} value={font.id}>
                              {font.name}
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="English Fonts">
                        {fonts
                          .filter((f) => f.script === 'english')
                          .map((font) => (
                            <option key={font.id} value={font.id}>
                              {font.name}
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                {(watermark.mode === 'text' || watermark.style !== 'plain') && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">
                      {watermark.mode === 'image' ? 'Frame Color' : 'Color'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {['#FFFFFF', '#18181B', '#7C3AED', '#E4E4E7'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateWatermark({ enabled: true, color: hex })}
                          className={`w-5 h-5 rounded-sm border ${
                            watermark.color.toLowerCase() === hex.toLowerCase()
                              ? 'border-[#7C3AED] ring-1 ring-[#7C3AED]'
                              : 'border-black/15 dark:border-white/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                      <input
                        type="color"
                        value={watermark.color}
                        onChange={(e) =>
                          onUpdateWatermark({ enabled: true, color: e.target.value })
                        }
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                        aria-label="Custom watermark color"
                      />
                    </div>
                  </div>
                )}

                {watermark.mode === 'text' ? (
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="watermark-font-size-select"
                      className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                    >
                      Font Size
                    </label>
                    <select
                      id="watermark-font-size-select"
                      value={watermark.fontSize}
                      onChange={(e) =>
                        onUpdateWatermark({ enabled: true, fontSize: Number(e.target.value) })
                      }
                      className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-mono tabular-nums text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
                    >
                      {Array.from(
                        new Set([
                          14,
                          16,
                          18,
                          20,
                          22,
                          24,
                          28,
                          32,
                          36,
                          40,
                          44,
                          48,
                          watermark.fontSize,
                        ])
                      )
                        .sort((a, b) => a - b)
                        .map((size) => (
                          <option key={size} value={size}>
                            {size} px
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Logo Size</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {watermark.imageSize} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={400}
                      step={4}
                      value={watermark.imageSize}
                      onChange={(e) =>
                        onUpdateWatermark({ enabled: true, imageSize: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Edge Margin</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {watermark.margin} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={140}
                    step={2}
                    value={watermark.margin}
                    onChange={(e) =>
                      onUpdateWatermark({ enabled: true, margin: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="watermark-opacity-select"
                    className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    Opacity
                  </label>
                  <select
                    id="watermark-opacity-select"
                    value={Math.round(watermark.opacity * 100)}
                    onChange={(e) =>
                      onUpdateWatermark({ enabled: true, opacity: Number(e.target.value) / 100 })
                    }
                    className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-mono tabular-nums text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
                  >
                    {Array.from(
                      new Set([
                        15,
                        20,
                        30,
                        40,
                        50,
                        60,
                        70,
                        80,
                        90,
                        100,
                        Math.round(watermark.opacity * 100),
                      ])
                    )
                      .sort((a, b) => a - b)
                      .map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              )}
            </section>
          </div>
        )}
          </div>
        )}
      </div>
    </aside>
  );
};
