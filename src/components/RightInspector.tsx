import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalDistributeCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignHorizontalSpaceBetween,
  AlignLeft,
  AlignRight,
  AlignVerticalDistributeCenter,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalSpaceBetween,
  Bold,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Italic,
  Lock,
  Plus,
  RotateCcw,
  Shapes,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { BURMESE_SAMPLE_PHRASES, TEXT_COLOR_SWATCHES } from '../constants/presets';
import type {
  DecorativeLayer,
  DecorativeShapeKind,
  DistributeAction,
  FontItem,
  LayerAlignAction,
  SelectionItemRef,
  TextBlendMode,
  TextLayer,
} from '../types/editor';
import { resolveLayerFonts } from '../services/fontService';
import { BLEND_MODE_OPTIONS } from '../utils/curvedText';
import { getShapeCatalogItem, SHAPE_CATALOG } from '../utils/shapeRenderer';
import { FontPicker } from './FontPicker';

interface RightInspectorProps {
  layer: TextLayer | null;
  decoration: DecorativeLayer | null;
  selectedItems: SelectionItemRef[];
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  fonts: FontItem[];
  catalogSource: 'loading' | 'github-live' | 'github-cache' | 'fallback';
  onUpdateLayer: (
    id: string,
    patch: Partial<TextLayer>,
    options?: { record?: boolean; coalesceKey?: string }
  ) => void;
  onUpdateDecoration: (
    id: string,
    patch: Partial<DecorativeLayer>,
    options?: { record?: boolean; coalesceKey?: string }
  ) => void;
  onAlignLayer: (id: string, action: LayerAlignAction) => void;
  onAlignDecoration: (id: string, action: LayerAlignAction) => void;
  onAlignSelection: (action: LayerAlignAction, target: 'selection' | 'canvas') => void;
  onDistributeSelection: (action: DistributeAction) => void;
  onApplyUniformGap: (axis: 'horizontal' | 'vertical', gapPx: number) => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
  onToggleLockSelected: (locked: boolean) => void;
  onAddTextLayer: () => void;
  onOpenShapesTab: () => void;
  onCopyItem: () => void;
  onPasteItem: () => void;
  onDuplicateSelected: () => void;
  hasCopiedItem: boolean;
  justCopied: boolean;
  onUploadCustomFont: (file: File, target?: 'myanmar' | 'english') => Promise<void>;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors after:content-[''] after:absolute after:-inset-2 ${
      checked
        ? 'bg-[#7C3AED] border-[#7C3AED]'
        : 'bg-zinc-200 dark:bg-[#121214] border-zinc-300 dark:border-[#32323A]'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
        checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);

const TOGGLE_BOX_ON =
  'rounded-lg p-3 border transition-colors bg-violet-500/[0.08] dark:bg-[#8B5CF6]/[0.12] border-violet-500/35 dark:border-[#8B5CF6]/40 shadow-[inset_0_1px_0_rgba(139,92,246,0.12)]';
const TOGGLE_BOX_OFF =
  'rounded-lg p-3 border transition-colors bg-zinc-50/70 dark:bg-[#121214]/70 border-zinc-200 dark:border-[#2E2E36]';

const SELECT_CLS =
  'px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-mono tabular-nums text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer';

const buildOptions = (presets: number[], current: number) =>
  Array.from(new Set([...presets, current])).sort((a, b) => a - b);

export const RightInspector: React.FC<RightInspectorProps> = ({
  layer,
  decoration,
  selectedItems,
  layers,
  decorations,
  fonts,
  catalogSource,
  onUpdateLayer,
  onUpdateDecoration,
  onAlignLayer,
  onAlignDecoration,
  onAlignSelection,
  onDistributeSelection,
  onApplyUniformGap,
  onClearSelection,
  onDeleteSelected,
  onToggleLockSelected,
  onAddTextLayer,
  onOpenShapesTab,
  onCopyItem,
  onPasteItem,
  onDuplicateSelected,
  hasCopiedItem,
  justCopied,
  onUploadCustomFont,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSelectionRef = useRef<{ layerId: string; start: number; end: number } | null>(null);
  const [alignTarget, setAlignTarget] = useState<'selection' | 'canvas'>('selection');
  const [uniformGapPx, setUniformGapPx] = useState<number>(24);
  const [inspectorTab, setInspectorTab] = useState<'type' | 'color' | 'effects'>('type');
  const [tabPulse, setTabPulse] = useState<{
    id: 'type' | 'color' | 'effects';
    nonce: number;
  } | null>(null);
  const [collapsedEffects, setCollapsedEffects] = useState<Record<string, boolean>>({});

  const toggleEffectPanel = (key: string) => {
    setCollapsedEffects((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const expandEffectPanel = (key: string) => {
    setCollapsedEffects((prev) => (prev[key] ? { ...prev, [key]: false } : prev));
  };

  const renderQuickActionBar = (itemLabel: string) => (
    <div className="grid grid-cols-3 gap-1.5">
      <button
        type="button"
        onClick={onCopyItem}
        title={`Copy ${itemLabel} (Ctrl+C)`}
        className="flex items-center justify-center gap-1.5 py-2.5 lg:py-1.5 px-2 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap"
      >
        {justCopied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
            <span>Copy</span>
          </>
        )}
      </button>

      <button
        type="button"
        disabled={!hasCopiedItem}
        onClick={onPasteItem}
        title="Paste (Ctrl+V)"
        className="flex items-center justify-center gap-1.5 py-2.5 lg:py-1.5 px-2 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
      >
        <ClipboardPaste className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
        <span>Paste</span>
      </button>

      <button
        type="button"
        onClick={onDuplicateSelected}
        title={`Duplicate ${itemLabel} (Ctrl+D)`}
        className="flex items-center justify-center gap-1.5 py-2.5 lg:py-1.5 px-2 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap"
      >
        <Plus className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
        <span>Duplicate</span>
      </button>
    </div>
  );

  // Multi-Select & Distribute Spacing Inspector (2+ items)
  if (selectedItems.length >= 2) {
    let textCount = 0;
    let shapeCount = 0;
    let unlockedCount = 0;
    for (const ref of selectedItems) {
      if (ref.kind === 'text') {
        const found = layers.find((l) => l.id === ref.id);
        if (found) {
          textCount += 1;
          if (!found.locked) unlockedCount += 1;
        }
      } else {
        const found = decorations.find((d) => d.id === ref.id);
        if (found) {
          shapeCount += 1;
          if (!found.locked) unlockedCount += 1;
        }
      }
    }
    const lockedCount = selectedItems.length - unlockedCount;
    const allLocked = unlockedCount === 0;
    const canDistribute = unlockedCount >= 3;
    const canStack = unlockedCount >= 2;

    return (
      <aside className="w-full lg:w-[328px] shrink-0 bg-white dark:bg-[#1E1E22] lg:border-l border-zinc-200 dark:border-[#2A2A30] flex flex-col h-full overflow-y-auto">
        <div className="p-4 pb-8 lg:pb-4 space-y-5">
          {/* Selection Summary Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5] tabular-nums">
                {selectedItems.length} Items Selected
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5 tabular-nums">
                {textCount} Text · {shapeCount} Shapes
                {lockedCount > 0 ? ` · ${lockedCount} locked` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-[#2A2A30] bg-zinc-50 hover:bg-zinc-100 dark:bg-[#121214] dark:hover:bg-[#26262D] text-[11px] font-medium text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>

          {/* Copy / Paste / Duplicate + Lock / Delete */}
          <div className="space-y-2">
            {renderQuickActionBar('selection')}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onToggleLockSelected(!allLocked)}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap"
              >
                {allLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                    <span>Unlock All</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                    <span>Lock All</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={unlockedCount === 0}
                onClick={onDeleteSelected}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-zinc-100 hover:bg-rose-50 dark:bg-[#121214] dark:hover:bg-rose-950/40 border border-zinc-200 dark:border-[#2A2A30] hover:border-rose-300 dark:hover:border-rose-800/60 text-xs font-medium text-rose-600 dark:text-rose-400 transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          {/* Align Selection */}
          <section className="space-y-2.5 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Align Selection
              </h3>
              <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
                {(
                  [
                    { id: 'selection', label: 'Selection' },
                    { id: 'canvas', label: 'Canvas' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAlignTarget(t.id)}
                    className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                      alignTarget === t.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1 p-1 rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
              {(
                [
                  { id: 'left', icon: AlignHorizontalJustifyStart, title: 'Align Left' },
                  { id: 'center-h', icon: AlignHorizontalJustifyCenter, title: 'Align Center Horizontally' },
                  { id: 'right', icon: AlignHorizontalJustifyEnd, title: 'Align Right' },
                  { id: 'top', icon: AlignVerticalJustifyStart, title: 'Align Top' },
                  { id: 'middle-v', icon: AlignVerticalJustifyCenter, title: 'Align Middle Vertically' },
                  { id: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Align Bottom' },
                ] as const
              ).map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={unlockedCount === 0}
                    onClick={() => onAlignSelection(btn.id, alignTarget)}
                    title={`${btn.title} (${alignTarget === 'selection' ? 'to Selection' : 'to Canvas'})`}
                    aria-label={btn.title}
                    className="flex items-center justify-center py-1.5 rounded text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-white dark:hover:bg-[#2A2A30] transition-colors disabled:opacity-35 disabled:pointer-events-none"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Distribute Spacing */}
          <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
              Distribute Spacing
            </h3>

            <div className="space-y-1.5">
              <span className="text-[11px] text-zinc-500 dark:text-[#71717A] block">
                Equal Gaps Between Edges
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!canDistribute}
                  onClick={() => onDistributeSelection('space-h')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-50 hover:bg-zinc-100 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/70 text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                >
                  <AlignHorizontalSpaceBetween className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                  <span>Space H</span>
                </button>
                <button
                  type="button"
                  disabled={!canDistribute}
                  onClick={() => onDistributeSelection('space-v')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-50 hover:bg-zinc-100 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/70 text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                >
                  <AlignVerticalSpaceBetween className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                  <span>Space V</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-zinc-500 dark:text-[#71717A] block">
                Distribute Centers Evenly
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!canDistribute}
                  onClick={() => onDistributeSelection('center-h')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-50 hover:bg-zinc-100 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/70 text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                >
                  <AlignHorizontalDistributeCenter className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                  <span>Centers H</span>
                </button>
                <button
                  type="button"
                  disabled={!canDistribute}
                  onClick={() => onDistributeSelection('center-v')}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md bg-zinc-50 hover:bg-zinc-100 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] hover:border-[#7C3AED]/70 text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                >
                  <AlignVerticalDistributeCenter className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                  <span>Centers V</span>
                </button>
              </div>
            </div>

            {!canDistribute && (
              <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                Select 3 or more unlocked items to equalize outer spacing.
              </p>
            )}
          </section>

          {/* Uniform Gap Stack (works for 2+ items) */}
          <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44] pb-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Uniform Gap Stack
              </h3>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={uniformGapPx}
                  onChange={(e) =>
                    setUniformGapPx(
                      Math.max(0, Math.min(600, Number(e.target.value) || 0))
                    )
                  }
                  className="w-14 px-2 py-0.5 text-right text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] rounded text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED]"
                  aria-label="Uniform gap in pixels"
                />
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">px</span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={200}
              step={2}
              value={Math.min(200, uniformGapPx)}
              onChange={(e) => setUniformGapPx(Number(e.target.value))}
              className="w-full studio-slider"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!canStack}
                onClick={() => onApplyUniformGap('horizontal', uniformGapPx)}
                className="py-2 px-2.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
              >
                Stack Row (H)
              </button>
              <button
                type="button"
                disabled={!canStack}
                onClick={() => onApplyUniformGap('vertical', uniformGapPx)}
                className="py-2 px-2.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-zinc-900 dark:text-[#F4F4F5] text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
              >
                Stack Col (V)
              </button>
            </div>
          </section>
        </div>
      </aside>
    );
  }

  // Shape / Decorative Ornament Inspector
  if (!layer && decoration) {
    const meta = getShapeCatalogItem(decoration.kind);
    const updateShape = (patch: Partial<DecorativeLayer>, coalesceKey?: string) => {
      onUpdateDecoration(decoration.id, patch, { record: true, coalesceKey });
    };

    return (
      <aside className="w-full lg:w-[328px] shrink-0 bg-white dark:bg-[#1E1E22] lg:border-l border-zinc-200 dark:border-[#2A2A30] flex flex-col h-full overflow-y-auto">
        <div className="p-4 pb-8 lg:pb-4 space-y-5">
          {renderQuickActionBar('shape')}

          {/* 1. Shape Type & Placement */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                Shape / Quote Style
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateShape({ flipX: !decoration.flipX })}
                  title="Flip Horizontal"
                  className={`p-1.5 rounded border text-xs transition-colors ${
                    decoration.flipX
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateShape({ flipY: !decoration.flipY })}
                  title="Flip Vertical"
                  className={`p-1.5 rounded border text-xs transition-colors ${
                    decoration.flipY
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <select
              aria-label="Shape or Burmese quote mark type"
              value={decoration.kind}
              onChange={(e) => {
                const nextKind = e.target.value as DecorativeShapeKind;
                const nextMeta = getShapeCatalogItem(nextKind);
                updateShape({
                  kind: nextKind,
                  name: nextMeta.name,
                  fillEnabled: nextMeta.strokeOnly ? false : decoration.fillEnabled,
                  strokeEnabled: nextMeta.strokeOnly ? true : decoration.strokeEnabled,
                });
              }}
              className="w-full px-2.5 py-2 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
            >
              {SHAPE_CATALOG.map((item) => (
                <option key={item.kind} value={item.kind}>
                  {item.name}
                </option>
              ))}
            </select>

            <div className="space-y-1.5">
              <span className="text-xs text-zinc-600 dark:text-[#A1A1AA] block">
                Layer Placement
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                {(
                  [
                    { id: 'behind', label: 'Behind Text' },
                    { id: 'front', label: 'Above Text' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateShape({ placement: opt.id })}
                    className={`py-1.5 px-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      decoration.placement === opt.id
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Size, Rotation & Alignment */}
          <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
              Dimensions & Geometry
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">W</span>
                <input
                  type="number"
                  min={16}
                  max={4096}
                  disabled={decoration.locked}
                  value={decoration.width}
                  onChange={(e) =>
                    updateShape(
                      { width: Math.max(16, Math.min(4096, Number(e.target.value) || 16)) },
                      `sw-${decoration.id}`
                    )
                  }
                  className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                />
              </label>
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">H</span>
                <input
                  type="number"
                  min={4}
                  max={4096}
                  disabled={decoration.locked}
                  value={decoration.height}
                  onChange={(e) =>
                    updateShape(
                      { height: Math.max(4, Math.min(4096, Number(e.target.value) || 4)) },
                      `sh-${decoration.id}`
                    )
                  }
                  className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                />
              </label>
            </div>

            {meta.supportsRadius && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-[#A1A1AA]">Corner Radius</span>
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                    {decoration.cornerRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={160}
                  value={decoration.cornerRadius}
                  onChange={(e) =>
                    updateShape({ cornerRadius: Number(e.target.value) }, `sr-${decoration.id}`)
                  }
                  className="w-full studio-slider"
                />
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">Rotation</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                    {decoration.rotation}°
                  </span>
                  {decoration.rotation !== 0 && (
                    <button
                      type="button"
                      onClick={() => updateShape({ rotation: 0 })}
                      className="p-0.5 text-zinc-400 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#F4F4F5]"
                      title="Reset rotation"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={decoration.rotation}
                onChange={(e) =>
                  updateShape({ rotation: Number(e.target.value) }, `srot-${decoration.id}`)
                }
                className="w-full studio-slider"
              />
            </div>

            {/* Alignment Toolbar & X/Y */}
            <div className="space-y-2 pt-3 border-t border-zinc-300/80 dark:border-[#3A3A44]/80">
              <span className="text-xs text-zinc-600 dark:text-[#A1A1AA] block">
                Align to Canvas
              </span>
              <div className="grid grid-cols-6 gap-1 p-1 rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                {(
                  [
                    { id: 'left', icon: AlignHorizontalJustifyStart, title: 'Align Left' },
                    { id: 'center-h', icon: AlignHorizontalJustifyCenter, title: 'Align Center Horizontally' },
                    { id: 'right', icon: AlignHorizontalJustifyEnd, title: 'Align Right' },
                    { id: 'top', icon: AlignVerticalJustifyStart, title: 'Align Top' },
                    { id: 'middle-v', icon: AlignVerticalJustifyCenter, title: 'Align Middle Vertically' },
                    { id: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Align Bottom' },
                  ] as const
                ).map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      disabled={decoration.locked}
                      onClick={() => onAlignDecoration(decoration.id, btn.id)}
                      title={btn.title}
                      aria-label={btn.title}
                      className="flex items-center justify-center py-1.5 rounded text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-white dark:hover:bg-[#2A2A30] transition-colors disabled:opacity-35 disabled:pointer-events-none"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">X</span>
                  <input
                    type="number"
                    disabled={decoration.locked}
                    value={decoration.x}
                    onChange={(e) =>
                      updateShape({ x: Number(e.target.value) || 0 }, `sx-${decoration.id}`)
                    }
                    className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">Y</span>
                  <input
                    type="number"
                    disabled={decoration.locked}
                    value={decoration.y}
                    onChange={(e) =>
                      updateShape({ y: Number(e.target.value) || 0 }, `sy-${decoration.id}`)
                    }
                    className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* 3. Fill & Blend */}
          <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
            {!meta.strokeOnly && (
              <div className={`space-y-3 ${decoration.fillEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                    Shape Fill
                  </h3>
                  <ToggleSwitch
                    checked={decoration.fillEnabled}
                    onChange={(v) => updateShape({ fillEnabled: v })}
                    label="Toggle shape fill"
                  />
                </div>

                {decoration.fillEnabled && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Fill Mode</span>
                      <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
                        {(['solid', 'gradient'] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => updateShape({ fillType: type })}
                            className={`px-2 py-0.5 text-[11px] rounded capitalize ${
                              decoration.fillType === type
                                ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                                : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                            }`}
                          >
                            {type}
                          </button>
                        ))}
                      </div>
                    </div>

                    {decoration.fillType === 'solid' ? (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {TEXT_COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => updateShape({ color: hex })}
                              className={`w-5 h-5 rounded-sm border ${
                                decoration.color.toLowerCase() === hex.toLowerCase()
                                  ? 'border-[#7C3AED] ring-1 ring-[#7C3AED]'
                                  : 'border-black/15 dark:border-white/15'
                              }`}
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                        <input
                          type="color"
                          value={decoration.color}
                          onChange={(e) =>
                            updateShape({ color: e.target.value }, `scol-${decoration.id}`)
                          }
                          className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer shrink-0"
                          aria-label="Custom shape color"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                            <input
                              type="color"
                              value={decoration.gradientColors[0]}
                              onChange={(e) =>
                                updateShape(
                                  {
                                    gradientColors: [e.target.value, decoration.gradientColors[1]],
                                  },
                                  `sg0-${decoration.id}`
                                )
                              }
                              className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                            />
                            <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                              {decoration.gradientColors[0]}
                            </span>
                          </label>
                          <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                            <input
                              type="color"
                              value={decoration.gradientColors[1]}
                              onChange={(e) =>
                                updateShape(
                                  {
                                    gradientColors: [decoration.gradientColors[0], e.target.value],
                                  },
                                  `sg1-${decoration.id}`
                                )
                              }
                              className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                            />
                            <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                              {decoration.gradientColors[1]}
                            </span>
                          </label>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-[#A1A1AA]">Angle</span>
                            <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                              {decoration.gradientAngle}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={360}
                            value={decoration.gradientAngle}
                            onChange={(e) =>
                              updateShape(
                                { gradientAngle: Number(e.target.value) },
                                `sga-${decoration.id}`
                              )
                            }
                            className="w-full studio-slider"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">Opacity</span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                  {Math.round(decoration.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={decoration.opacity}
                onChange={(e) =>
                  updateShape({ opacity: Number(e.target.value) }, `sop-${decoration.id}`)
                }
                className="w-full studio-slider"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <label
                htmlFor="shape-blend-mode"
                className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
              >
                Blend Mode
              </label>
              <select
                id="shape-blend-mode"
                value={decoration.blendMode || 'normal'}
                onChange={(e) =>
                  updateShape({ blendMode: e.target.value as TextBlendMode })
                }
                className="w-36 px-2.5 py-1 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
              >
                {BLEND_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* 4. Shape Outline / Stroke */}
          <section className="pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
            <div
              className={`space-y-3 ${
                meta.strokeOnly || decoration.strokeEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Outline / Stroke
                </h3>
                {!meta.strokeOnly && (
                  <ToggleSwitch
                    checked={decoration.strokeEnabled}
                    onChange={(v) => updateShape({ strokeEnabled: v })}
                    label="Toggle shape outline"
                  />
                )}
              </div>

              {(meta.strokeOnly || decoration.strokeEnabled) && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Stroke Color</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                        {decoration.strokeColor}
                      </span>
                      <input
                        type="color"
                        value={decoration.strokeColor}
                        onChange={(e) =>
                          updateShape({ strokeColor: e.target.value }, `ssc-${decoration.id}`)
                        }
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Thickness</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {decoration.strokeWidth}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={24}
                      step={0.5}
                      value={decoration.strokeWidth}
                      onChange={(e) =>
                        updateShape({ strokeWidth: Number(e.target.value) }, `ssw-${decoration.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 5. Drop Shadow */}
          <section className="pt-4 border-t border-zinc-300 dark:border-[#3A3A44] pb-4">
            <div className={`space-y-3 ${decoration.shadowEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Drop Shadow
                </h3>
                <ToggleSwitch
                  checked={decoration.shadowEnabled}
                  onChange={(v) => updateShape({ shadowEnabled: v })}
                  label="Toggle shape drop shadow"
                />
              </div>

              {decoration.shadowEnabled && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Shadow Color</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                        {decoration.shadowColor}
                      </span>
                      <input
                        type="color"
                        value={decoration.shadowColor}
                        onChange={(e) =>
                          updateShape({ shadowColor: e.target.value }, `sshc-${decoration.id}`)
                        }
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Edge</span>
                      <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
                        <button
                          type="button"
                          onClick={() =>
                            updateShape({ shadowBlur: 16, shadowOpacity: 0.45 })
                          }
                          className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                            decoration.shadowBlur > 0
                              ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                              : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                          }`}
                        >
                          Soft
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateShape({
                              shadowBlur: 0,
                              shadowOpacity: 1,
                              shadowColor: '#09090B',
                              shadowOffsetX: decoration.shadowOffsetX || 8,
                              shadowOffsetY: decoration.shadowOffsetY || 8,
                            })
                          }
                          className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                            decoration.shadowBlur === 0
                              ? 'bg-[#7C3AED] text-white shadow-xs'
                              : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                          }`}
                        >
                          Hard
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600 dark:text-[#A1A1AA]">Blur</span>
                          <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                            {decoration.shadowBlur}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={48}
                          value={decoration.shadowBlur}
                          onChange={(e) =>
                            updateShape({ shadowBlur: Number(e.target.value) }, `sshb-${decoration.id}`)
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600 dark:text-[#A1A1AA]">Opacity</span>
                          <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                            {Math.round(decoration.shadowOpacity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={decoration.shadowOpacity}
                          onChange={(e) =>
                            updateShape(
                              { shadowOpacity: Number(e.target.value) },
                              `ssho-${decoration.id}`
                            )
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset X</span>
                          <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                            {decoration.shadowOffsetX}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={decoration.shadowOffsetX}
                          onChange={(e) =>
                            updateShape(
                              { shadowOffsetX: Number(e.target.value) },
                              `sshx-${decoration.id}`
                            )
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset Y</span>
                          <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                            {decoration.shadowOffsetY}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={decoration.shadowOffsetY}
                          onChange={(e) =>
                            updateShape(
                              { shadowOffsetY: Number(e.target.value) },
                              `sshy-${decoration.id}`
                            )
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  </div>
                )}
            </div>
          </section>
        </div>
      </aside>
    );
  }

  if (!layer) {
    return (
      <aside className="w-full lg:w-[328px] shrink-0 bg-white dark:bg-[#1E1E22] lg:border-l border-zinc-200 dark:border-[#2A2A30] flex flex-col items-center justify-center p-8 text-center h-full">
        <div className="space-y-3 max-w-[240px]">
          <img
            src="/assets/aistudio/t_navicon_871691dc.png"
            alt=""
            aria-hidden="true"
            className="w-11 h-11 mx-auto rounded-xl bg-white border border-zinc-200/80 dark:border-white/15 shadow-xs object-contain"
          />
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-[#F4F4F5]">
            Nothing Selected
          </h2>
          <p className="text-xs text-zinc-500 dark:text-[#A1A1AA] leading-relaxed">
            Click any Burmese text box or decorative shape on the canvas to style its layout, fill, stroke, and shadow.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onAddTextLayer}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Burmese Text</span>
            </button>
            <button
              type="button"
              onClick={onOpenShapesTab}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-zinc-900 dark:text-[#F4F4F5] text-xs font-medium transition-colors"
            >
              <Shapes className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
              <span>Add Shape or Quote Mark</span>
            </button>
            {hasCopiedItem && (
              <button
                type="button"
                onClick={onPasteItem}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-zinc-900 dark:text-[#F4F4F5] text-xs font-medium transition-colors"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
                <span>Paste Copied Item</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  const update = (patch: Partial<TextLayer>, coalesceKey?: string) => {
    onUpdateLayer(layer.id, patch, { record: true, coalesceKey });
  };

  const getActiveTextTarget = (): HTMLTextAreaElement | null => {
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLTextAreaElement &&
      activeEl !== textareaRef.current &&
      activeEl.dataset.layerId === layer.id
    ) {
      return activeEl;
    }
    if (activeEl === textareaRef.current && textareaRef.current !== null) {
      return textareaRef.current;
    }
    return null;
  };

  const insertBurmeseMark = (mark: string) => {
    const target = getActiveTextTarget();
    let start: number;
    let end: number;

    if (target) {
      start = target.selectionStart ?? layer.text.length;
      end = target.selectionEnd ?? layer.text.length;
    } else if (lastSelectionRef.current && lastSelectionRef.current.layerId === layer.id) {
      start = Math.min(lastSelectionRef.current.start, layer.text.length);
      end = Math.min(lastSelectionRef.current.end, layer.text.length);
    } else {
      start = layer.text.length;
      end = layer.text.length;
    }

    const nextText = layer.text.slice(0, start) + mark + layer.text.slice(end);
    const nextPos = start + mark.length;
    update({ text: nextText });

    const focusTarget = target ?? textareaRef.current;
    if (focusTarget === textareaRef.current) {
      lastSelectionRef.current = { layerId: layer.id, start: nextPos, end: nextPos };
    }
    if (focusTarget) {
      requestAnimationFrame(() => {
        focusTarget.focus();
        focusTarget.setSelectionRange(nextPos, nextPos);
      });
    }
  };

  const wrapBurmeseQuotes = (openMark: string, closeMark: string) => {
    const target = getActiveTextTarget();
    const selStart = target
      ? target.selectionStart ?? 0
      : lastSelectionRef.current?.layerId === layer.id
      ? Math.min(lastSelectionRef.current.start, layer.text.length)
      : 0;
    const selEnd = target
      ? target.selectionEnd ?? 0
      : lastSelectionRef.current?.layerId === layer.id
      ? Math.min(lastSelectionRef.current.end, layer.text.length)
      : 0;

    if (selEnd > selStart) {
      const selected = layer.text.slice(selStart, selEnd);
      const wrapped = `${openMark}${selected}${closeMark}`;
      const nextText = layer.text.slice(0, selStart) + wrapped + layer.text.slice(selEnd);
      const nextPos = selStart + wrapped.length;
      update({ text: nextText });
      const focusTarget = target ?? textareaRef.current;
      if (focusTarget === textareaRef.current) {
        lastSelectionRef.current = { layerId: layer.id, start: selStart, end: nextPos };
      }
      if (focusTarget) {
        requestAnimationFrame(() => {
          focusTarget.focus();
          focusTarget.setSelectionRange(selStart, nextPos);
        });
      }
      return;
    }

    const trimmed = layer.text.trim();
    if (trimmed.startsWith(openMark) && trimmed.endsWith(closeMark)) {
      const unwrapped = trimmed.slice(openMark.length, trimmed.length - closeMark.length).trim();
      update({ text: unwrapped });
    } else {
      update({ text: `${openMark} ${trimmed} ${closeMark}` });
    }
  };

  const hasActiveEffects = Boolean(
    layer.strokeEnabled ||
      layer.curveEnabled ||
      layer.extrudeEnabled ||
      layer.shadowEnabled ||
      layer.boxEnabled
  );

  return (
    <aside className="w-full lg:w-[328px] shrink-0 bg-white dark:bg-[#1E1E22] lg:border-l border-zinc-200 dark:border-[#2A2A30] flex flex-col h-full overflow-hidden">
      {/* Sticky Quick Actions + Inspector Sub-Tabs */}
      <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-zinc-200 dark:border-[#2A2A30] space-y-2.5 bg-white dark:bg-[#1E1E22]">
        {renderQuickActionBar('text box')}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
          {(
            [
              { id: 'type', label: 'Type', dot: false },
              { id: 'color', label: 'Color', dot: false },
              { id: 'effects', label: 'Effects', dot: hasActiveEffects },
            ] as const
          ).map((tab) => {
            const active = inspectorTab === tab.id;
            const pulsing = tabPulse?.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setTabPulse({ id: tab.id, nonce: Date.now() + Math.random() });
                  setInspectorTab(tab.id);
                }}
                className={`relative overflow-hidden flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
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
                <span className="relative z-10">{tab.label}</span>
                {tab.dot && (
                  <span className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-8 lg:pb-4 space-y-4">
        {inspectorTab === 'type' && (
          <>
        {/* 1. Text Input */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="burmese-text-input"
              className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]"
            >
              Text
            </label>
            <select
              aria-label="Insert sample Burmese phrase"
              value=""
              onChange={(e) => {
                const chosen = BURMESE_SAMPLE_PHRASES.find((p) => p.label === e.target.value);
                if (chosen) update({ text: chosen.text });
              }}
              className="text-[11px] bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] rounded px-2 py-1 text-zinc-600 dark:text-[#A1A1AA] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
            >
              <option value="" disabled>
                Sample phrases...
              </option>
              {BURMESE_SAMPLE_PHRASES.map((phrase) => (
                <option key={phrase.label} value={phrase.label}>
                  {phrase.label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            ref={textareaRef}
            id="burmese-text-input"
            dir="auto"
            lang="my"
            spellCheck={false}
            rows={3}
            value={layer.text}
            onChange={(e) => {
              const el = e.currentTarget;
              lastSelectionRef.current = {
                layerId: layer.id,
                start: el.selectionStart ?? e.target.value.length,
                end: el.selectionEnd ?? e.target.value.length,
              };
              update({ text: e.target.value }, `text-${layer.id}`);
            }}
            onSelect={(e) => {
              const el = e.currentTarget;
              lastSelectionRef.current = {
                layerId: layer.id,
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            onKeyUp={(e) => {
              const el = e.currentTarget;
              lastSelectionRef.current = {
                layerId: layer.id,
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            onMouseUp={(e) => {
              const el = e.currentTarget;
              lastSelectionRef.current = {
                layerId: layer.id,
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            placeholder="မြန်မာယူနီကုဒ် စာသားရိုက်ထည့်ပါ..."
            className="w-full rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] focus:border-[#7C3AED] focus:outline-none p-2.5 text-sm text-zinc-900 dark:text-[#F4F4F5] leading-[1.7] resize-y"
          />

          {/* Quick Inline Burmese Quote Marks & Punctuation */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => wrapBurmeseQuotes('«', '»')}
              title="Wrap text in Burmese « » quotes"
              className="px-2 py-1 rounded bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] transition-colors whitespace-nowrap"
            >
              « » Wrap
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => wrapBurmeseQuotes('“', '”')}
              title="Wrap text in curly “ ” quotes"
              className="px-2 py-1 rounded bg-zinc-100 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-[11px] font-medium text-violet-700 dark:text-[#A78BFA] transition-colors whitespace-nowrap"
            >
              “ ” Wrap
            </button>
            {(['«', '»', '“', '”', '၊', '။', '—'] as const).map((mark) => (
              <button
                key={mark}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertBurmeseMark(mark)}
                title={`Insert ${mark}`}
                className="min-w-[26px] px-1.5 py-1 rounded bg-zinc-50 hover:bg-zinc-200 dark:bg-[#121214] dark:hover:bg-[#26262D] border border-zinc-200 dark:border-[#2A2A30] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors"
              >
                {mark}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Fonts */}
        <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
          <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
            Fonts
          </h3>
          {(() => {
            const { myanmarFont, englishFont, primaryIsEnglish } = resolveLayerFonts(
              layer,
              fonts
            );
            const hasBurmese = /[\u1000-\u109F\uAA60-\uAA7F\uA9E0-\uA9FF]/.test(layer.text);
            const hasEnglish = /[A-Za-z]/.test(layer.text);
            const fallbackMyanmarId =
              fonts.find((f) => f.source === 'github')?.id || 'Pyidaungsu/pyidaungsu.ttf';

            return (
              <div className="space-y-2.5">
                {hasBurmese && hasEnglish && (
                  <p className="text-[11px] text-violet-700 dark:text-[#C4B5FD] bg-[#7C3AED]/[0.08] dark:bg-[#8B5CF6]/[0.12] border border-[#7C3AED]/25 rounded-md px-2.5 py-1.5 leading-snug">
                    Mixed Burmese + English detected — pick a separate font for each below.
                  </p>
                )}

                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-[#A1A1AA]">
                    Myanmar
                  </span>
                  <FontPicker
                    fonts={fonts}
                    selectedFontId={myanmarFont?.id ?? null}
                    defaultScriptFilter="myanmar"
                    showUpload={false}
                    emptyLabel="Noto Sans Myanmar (Default)"
                    catalogSource={catalogSource}
                    onSelectFont={(pickedId) => {
                      const picked = fonts.find((f) => f.id === pickedId);
                      if (picked?.script === 'english') {
                        update({
                          englishFontId: pickedId,
                          ...(primaryIsEnglish ? { fontId: fallbackMyanmarId } : {}),
                        });
                      } else {
                        update({
                          fontId: pickedId,
                          ...(primaryIsEnglish && !layer.englishFontId
                            ? { englishFontId: layer.fontId }
                            : {}),
                        });
                      }
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-[#A1A1AA]">
                      English
                    </span>
                    {englishFont && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          update({
                            englishFontId: null,
                            ...(primaryIsEnglish ? { fontId: fallbackMyanmarId } : {}),
                          })
                        }
                        className="text-[11px] text-violet-700 dark:text-[#A78BFA] hover:underline"
                      >
                        Match Myanmar
                      </button>
                    )}
                  </div>
                  <FontPicker
                    fonts={fonts}
                    selectedFontId={englishFont?.id ?? null}
                    defaultScriptFilter="english"
                    showUpload
                    emptyLabel="Same as Myanmar Font"
                    emptyPreview="Uses Myanmar font for English letters"
                    clearLabel="Same as Myanmar Font"
                    onClear={() =>
                      update({
                        englishFontId: null,
                        ...(primaryIsEnglish ? { fontId: fallbackMyanmarId } : {}),
                      })
                    }
                    catalogSource={catalogSource}
                    onSelectFont={(pickedId) => {
                      const picked = fonts.find((f) => f.id === pickedId);
                      if (picked?.script === 'english' || picked?.source === 'custom') {
                        update({
                          englishFontId: pickedId,
                          ...(primaryIsEnglish ? { fontId: fallbackMyanmarId } : {}),
                        });
                      } else {
                        update({
                          fontId: pickedId,
                          ...(primaryIsEnglish && !layer.englishFontId
                            ? { englishFontId: layer.fontId }
                            : {}),
                        });
                      }
                    }}
                    onUploadCustomFont={(file) =>
                      onUploadCustomFont(file, hasEnglish && !hasBurmese ? 'english' : 'myanmar')
                    }
                  />
                </div>
              </div>
            );
          })()}

          {/* Font Size Slider + Numeric Input */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Size</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={12}
                  max={320}
                  value={layer.fontSize}
                  onChange={(e) =>
                    update(
                      { fontSize: Math.max(12, Math.min(320, Number(e.target.value) || 12)) },
                      `size-${layer.id}`
                    )
                  }
                  className="w-14 px-2 py-0.5 text-right text-xs font-mono tabular-nums bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] rounded text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">px</span>
              </div>
            </div>
            <input
              type="range"
              min={12}
              max={240}
              value={Math.min(240, layer.fontSize)}
              onChange={(e) => update({ fontSize: Number(e.target.value) }, `size-${layer.id}`)}
              className="w-full studio-slider"
            />
          </div>

          {/* Bold, Italic & Alignment */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#121214] p-1 rounded-md border border-zinc-200 dark:border-[#2A2A30]">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  update({ fontWeight: layer.fontWeight === 'bold' ? 'normal' : 'bold' })
                }
                className={`p-1.5 rounded transition-colors ${
                  layer.fontWeight === 'bold'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                }`}
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  update({ fontStyle: layer.fontStyle === 'italic' ? 'normal' : 'italic' })
                }
                className={`p-1.5 rounded transition-colors ${
                  layer.fontStyle === 'italic'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                }`}
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#121214] p-1 rounded-md border border-zinc-200 dark:border-[#2A2A30]">
              {(
                [
                  { id: 'left', icon: AlignLeft },
                  { id: 'center', icon: AlignCenter },
                  { id: 'right', icon: AlignRight },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => update({ textAlign: item.id })}
                    className={`p-1.5 rounded transition-colors ${
                      layer.textAlign === item.id
                        ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                    title={`Align ${item.id}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Spacing */}
        <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
          <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
            Spacing
          </h3>

          {/* Line Height (1.0 - 2.5 for Burmese diacritics) */}
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="layer-line-height-select"
              className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
            >
              Line Height
            </label>
            <select
              id="layer-line-height-select"
              value={layer.lineHeight}
              onChange={(e) =>
                update({ lineHeight: Number(e.target.value) }, `lh-${layer.id}`)
              }
              className={SELECT_CLS}
            >
              {buildOptions(
                [1, 1.15, 1.25, 1.35, 1.5, 1.65, 1.8, 2, 2.25, 2.5],
                layer.lineHeight
              ).map((lh) => (
                <option key={lh} value={lh}>
                  {lh.toFixed(2)}
                </option>
              ))}
            </select>
          </div>

          {/* Letter Spacing & Word Spacing */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">Letter</span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                  {layer.letterSpacing}px
                </span>
              </div>
              <input
                type="range"
                min={-4}
                max={24}
                step={0.5}
                value={layer.letterSpacing}
                onChange={(e) =>
                  update({ letterSpacing: Number(e.target.value) }, `ls-${layer.id}`)
                }
                className="w-full studio-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">Word</span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                  {layer.wordSpacing}px
                </span>
              </div>
              <input
                type="range"
                min={-8}
                max={36}
                step={1}
                value={layer.wordSpacing}
                onChange={(e) =>
                  update({ wordSpacing: Number(e.target.value) }, `ws-${layer.id}`)
                }
                className="w-full studio-slider"
              />
            </div>
          </div>

          {/* Rotation */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-600 dark:text-[#A1A1AA]">Rotation</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                  {layer.rotation}°
                </span>
                {layer.rotation !== 0 && (
                  <button
                    type="button"
                    onClick={() => update({ rotation: 0 })}
                    className="p-0.5 text-zinc-400 dark:text-[#71717A] hover:text-zinc-900 dark:hover:text-[#F4F4F5]"
                    title="Reset rotation"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={layer.rotation}
              onChange={(e) =>
                update({ rotation: Number(e.target.value) }, `rot-${layer.id}`)
              }
              className="w-full studio-slider"
            />
          </div>

          {/* Alignment Toolbar & Position */}
          <div className="space-y-2.5 pt-3 border-t border-zinc-300/80 dark:border-[#3A3A44]/80">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Align to Canvas</span>
              <span className="text-[11px] text-zinc-400 dark:text-[#71717A]">
                Arrow keys nudge
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1 p-1 rounded-md bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
              {(
                [
                  { id: 'left', icon: AlignHorizontalJustifyStart, title: 'Align Left' },
                  { id: 'center-h', icon: AlignHorizontalJustifyCenter, title: 'Align Center Horizontally' },
                  { id: 'right', icon: AlignHorizontalJustifyEnd, title: 'Align Right' },
                  { id: 'top', icon: AlignVerticalJustifyStart, title: 'Align Top' },
                  { id: 'middle-v', icon: AlignVerticalJustifyCenter, title: 'Align Middle Vertically' },
                  { id: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Align Bottom' },
                ] as const
              ).map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={layer.locked}
                    onClick={() => onAlignLayer(layer.id, btn.id)}
                    title={btn.title}
                    aria-label={btn.title}
                    className="flex items-center justify-center py-1.5 rounded text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-white dark:hover:bg-[#2A2A30] transition-colors disabled:opacity-35 disabled:pointer-events-none"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">X</span>
                <input
                  type="number"
                  disabled={layer.locked}
                  value={layer.x}
                  onChange={(e) =>
                    update({ x: Number(e.target.value) || 0 }, `posx-${layer.id}`)
                  }
                  className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                />
              </label>
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">Y</span>
                <input
                  type="number"
                  disabled={layer.locked}
                  value={layer.y}
                  onChange={(e) =>
                    update({ y: Number(e.target.value) || 0 }, `posy-${layer.id}`)
                  }
                  className="w-16 text-right text-xs font-mono tabular-nums bg-transparent text-zinc-900 dark:text-[#F4F4F5] focus:outline-none"
                />
              </label>
            </div>
          </div>
        </section>
          </>
        )}

        {inspectorTab === 'color' && (
          <>
        {/* 4. Tweaks */}
        <section className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                {
                  id: 'clean',
                  label: 'Clean',
                  patch: {
                    fillType: 'solid' as const,
                    color: '#FFFFFF',
                    strokeEnabled: false,
                    extrudeEnabled: false,
                    shadowEnabled: true,
                    shadowColor: '#000000',
                    shadowBlur: 18,
                    shadowOffsetX: 0,
                    shadowOffsetY: 5,
                    shadowOpacity: 0.55,
                    boxEnabled: false,
                    boxBorderEnabled: false,
                    boxShadowEnabled: false,
                  },
                },
                {
                  id: '3d-pop',
                  label: '3D Pop',
                  patch: {
                    fillType: 'solid' as const,
                    color: '#FFFFFF',
                    strokeEnabled: true,
                    strokeColor: '#18181B',
                    strokeWidth: 3,
                    extrudeEnabled: true,
                    extrudeDepth: 12,
                    extrudeAngle: 135,
                    extrudeColor: '#6D28D9',
                    shadowEnabled: true,
                    shadowColor: '#000000',
                    shadowBlur: 16,
                    shadowOffsetX: 6,
                    shadowOffsetY: 8,
                    shadowOpacity: 0.45,
                    boxEnabled: false,
                    boxBorderEnabled: false,
                    boxShadowEnabled: false,
                  },
                },
                {
                  id: 'neon',
                  label: 'Neon',
                  patch: {
                    fillType: 'solid' as const,
                    color: '#67E8F9',
                    strokeEnabled: true,
                    strokeColor: '#0891B2',
                    strokeWidth: 1.5,
                    extrudeEnabled: false,
                    shadowEnabled: true,
                    shadowColor: '#06B6D4',
                    shadowBlur: 28,
                    shadowOffsetX: 0,
                    shadowOffsetY: 0,
                    shadowOpacity: 0.9,
                    boxEnabled: false,
                    boxBorderEnabled: false,
                    boxShadowEnabled: false,
                  },
                },
              ] as const
            ).map((tweak) => (
              <button
                key={tweak.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => update(tweak.patch)}
                className="py-2 lg:py-1.5 px-2 rounded-md bg-zinc-50 hover:bg-violet-500/[0.08] dark:bg-[#121214] dark:hover:bg-[#8B5CF6]/[0.14] border border-zinc-200 dark:border-[#2E2E36] hover:border-[#7C3AED]/60 text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap"
              >
                {tweak.label}
              </button>
            ))}
          </div>
        </section>

        {/* 5. Fill */}
        <section className="space-y-3 pt-4 border-t border-zinc-300 dark:border-[#3A3A44]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
              Fill
            </h3>
            <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
              {(['solid', 'gradient'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => update({ fillType: type })}
                  className={`px-2 py-0.5 text-[11px] rounded capitalize ${
                    layer.fillType === type
                      ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                      : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {layer.fillType === 'solid' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {TEXT_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => update({ color: hex })}
                      className={`w-5 h-5 rounded-sm border ${
                        layer.color.toLowerCase() === hex.toLowerCase()
                          ? 'border-[#7C3AED] ring-1 ring-[#7C3AED]'
                          : 'border-black/15 dark:border-white/15'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
                <input
                  type="color"
                  value={layer.color}
                  onChange={(e) => update({ color: e.target.value }, `color-${layer.id}`)}
                  className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer shrink-0"
                  aria-label="Custom text color"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                  <input
                    type="color"
                    value={layer.gradientColors[0]}
                    onChange={(e) =>
                      update(
                        { gradientColors: [e.target.value, layer.gradientColors[1]] },
                        `tgrad0-${layer.id}`
                      )
                    }
                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                    {layer.gradientColors[0]}
                  </span>
                </label>
                <label className="flex items-center gap-2 p-1.5 rounded bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] cursor-pointer">
                  <input
                    type="color"
                    value={layer.gradientColors[1]}
                    onChange={(e) =>
                      update(
                        { gradientColors: [layer.gradientColors[0], e.target.value] },
                        `tgrad1-${layer.id}`
                      )
                    }
                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-zinc-600 dark:text-[#A1A1AA] uppercase">
                    {layer.gradientColors[1]}
                  </span>
                </label>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-600 dark:text-[#A1A1AA]">Gradient Angle</span>
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                    {layer.gradientAngle}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={layer.gradientAngle}
                  onChange={(e) =>
                    update({ gradientAngle: Number(e.target.value) }, `tgradA-${layer.id}`)
                  }
                  className="w-full studio-slider"
                />
              </div>
            </div>
          )}

          {/* Layer Opacity */}
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="layer-opacity-select"
              className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
            >
              Opacity
            </label>
            <select
              id="layer-opacity-select"
              value={Math.round(layer.opacity * 100)}
              onChange={(e) =>
                update({ opacity: Number(e.target.value) / 100 }, `op-${layer.id}`)
              }
              className={SELECT_CLS}
            >
              {buildOptions(
                [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
                Math.round(layer.opacity * 100)
              ).map((pct) => (
                <option key={pct} value={pct}>
                  {pct}%
                </option>
              ))}
            </select>
          </div>

          {/* Text Blend Mode */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <label
              htmlFor="layer-blend-mode"
              className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
            >
              Blend Mode
            </label>
            <select
              id="layer-blend-mode"
              value={layer.blendMode || 'normal'}
              onChange={(e) =>
                update({ blendMode: e.target.value as TextBlendMode })
              }
              className="w-36 px-2.5 py-1 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] text-xs text-zinc-900 dark:text-[#F4F4F5] focus:outline-none focus:border-[#7C3AED] hover:border-[#7C3AED]/60 dark:hover:border-[#8B5CF6]/65 hover:ring-1 hover:ring-[#7C3AED]/20 dark:hover:ring-[#8B5CF6]/25 transition-all cursor-pointer"
            >
              {BLEND_MODE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </section>
          </>
        )}

        {inspectorTab === 'effects' && (
          <>
        {/* 5. Outline */}
        <section>
          <div className={`space-y-3 ${layer.strokeEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => layer.strokeEnabled && toggleEffectPanel('outline')}
                className={`no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1 ${
                  layer.strokeEnabled ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {layer.strokeEnabled && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      collapsedEffects.outline ? '-rotate-90' : ''
                    }`}
                  />
                )}
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Outline
                </h3>
              </button>
              <ToggleSwitch
                checked={layer.strokeEnabled}
                onChange={(v) => {
                  update({ strokeEnabled: v });
                  if (v) expandEffectPanel('outline');
                }}
                label="Toggle text outline"
              />
            </div>

            {layer.strokeEnabled && !collapsedEffects.outline && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Stroke Color</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                      {layer.strokeColor}
                    </span>
                    <input
                      type="color"
                      value={layer.strokeColor}
                      onChange={(e) => update({ strokeColor: e.target.value }, `sc-${layer.id}`)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="outline-thickness-select"
                    className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                  >
                    Thickness
                  </label>
                  <select
                    id="outline-thickness-select"
                    value={layer.strokeWidth}
                    onChange={(e) =>
                      update({ strokeWidth: Number(e.target.value) }, `sw-${layer.id}`)
                    }
                    className={SELECT_CLS}
                  >
                    {buildOptions(
                      [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16],
                      layer.strokeWidth
                    ).map((val) => (
                      <option key={val} value={val}>
                        {val} px
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 6. Curve */}
        <section>
          <div className={`space-y-3 ${layer.curveEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => layer.curveEnabled && toggleEffectPanel('curve')}
                className={`no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1 ${
                  layer.curveEnabled ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {layer.curveEnabled && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      collapsedEffects.curve ? '-rotate-90' : ''
                    }`}
                  />
                )}
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Curve
                </h3>
              </button>
              <ToggleSwitch
                checked={Boolean(layer.curveEnabled)}
                onChange={(v) => {
                  update({
                    curveEnabled: v,
                    curveAmount:
                      v && (!layer.curveAmount || layer.curveAmount === 0)
                        ? 45
                        : layer.curveAmount ?? 45,
                  });
                  if (v) expandEffectPanel('curve');
                }}
                label="Toggle curved arc text"
              />
            </div>

            {layer.curveEnabled && !collapsedEffects.curve && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-zinc-100/90 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  <button
                    type="button"
                    onClick={() =>
                      update({ curveAmount: Math.abs(layer.curveAmount || 45) || 45 })
                    }
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      (layer.curveAmount ?? 45) >= 0
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    Arch Up ∩
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update({ curveAmount: -(Math.abs(layer.curveAmount || 45) || 45) })
                    }
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      (layer.curveAmount ?? 45) < 0
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    Curve Down ∪
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-[#A1A1AA]">Arc Bend</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                      {(layer.curveAmount ?? 45) > 0
                        ? `+${layer.curveAmount}%`
                        : `${layer.curveAmount ?? 0}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    step={1}
                    value={layer.curveAmount ?? 45}
                    onChange={(e) =>
                      update({ curveAmount: Number(e.target.value) }, `curve-${layer.id}`)
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 8. 3D */}
        <section>
          <div className={`space-y-3 ${layer.extrudeEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => layer.extrudeEnabled && toggleEffectPanel('extrude')}
                className={`no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1 ${
                  layer.extrudeEnabled ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {layer.extrudeEnabled && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      collapsedEffects.extrude ? '-rotate-90' : ''
                    }`}
                  />
                )}
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  3D
                </h3>
              </button>
              <ToggleSwitch
                checked={Boolean(layer.extrudeEnabled)}
                onChange={(v) => {
                  update({
                    extrudeEnabled: v,
                    extrudeDepth: layer.extrudeDepth ?? 10,
                    extrudeAngle: layer.extrudeAngle ?? 135,
                    extrudeColor: layer.extrudeColor ?? '#4C1D95',
                  });
                  if (v) expandEffectPanel('extrude');
                }}
                label="Toggle 3D extrude"
              />
            </div>

            {layer.extrudeEnabled && !collapsedEffects.extrude && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Extrude Color</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                      {layer.extrudeColor ?? '#4C1D95'}
                    </span>
                    <input
                      type="color"
                      value={layer.extrudeColor ?? '#4C1D95'}
                      onChange={(e) => update({ extrudeColor: e.target.value }, `exc-${layer.id}`)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="extrude-depth-select"
                      className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                    >
                      Depth
                    </label>
                    <select
                      id="extrude-depth-select"
                      value={layer.extrudeDepth ?? 10}
                      onChange={(e) =>
                        update({ extrudeDepth: Number(e.target.value) }, `exd-${layer.id}`)
                      }
                      className={SELECT_CLS}
                    >
                      {buildOptions(
                        [1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28],
                        layer.extrudeDepth ?? 10
                      ).map((val) => (
                        <option key={val} value={val}>
                          {val} px
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Angle</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.extrudeAngle ?? 135}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={layer.extrudeAngle ?? 135}
                      onChange={(e) =>
                        update({ extrudeAngle: Number(e.target.value) }, `exa-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-zinc-100/90 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  {(
                    [
                      { label: '↘', angle: 135, title: 'Bottom Right' },
                      { label: '↓', angle: 180, title: 'Straight Down' },
                      { label: '↙', angle: 225, title: 'Bottom Left' },
                      { label: '↗', angle: 45, title: 'Top Right' },
                    ] as const
                  ).map((dir) => (
                    <button
                      key={dir.angle}
                      type="button"
                      title={dir.title}
                      onClick={() => update({ extrudeAngle: dir.angle })}
                      className={`py-1 rounded text-xs font-medium transition-colors ${
                        (layer.extrudeAngle ?? 135) === dir.angle
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                      }`}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 9. Shadow */}
        <section>
          <div className={`space-y-3 ${layer.shadowEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => layer.shadowEnabled && toggleEffectPanel('shadow')}
                className={`no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1 ${
                  layer.shadowEnabled ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {layer.shadowEnabled && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      collapsedEffects.shadow ? '-rotate-90' : ''
                    }`}
                  />
                )}
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Shadow
                </h3>
              </button>
              <ToggleSwitch
                checked={layer.shadowEnabled}
                onChange={(v) => {
                  update({ shadowEnabled: v });
                  if (v) expandEffectPanel('shadow');
                }}
                label="Toggle drop shadow"
              />
            </div>

            {layer.shadowEnabled && !collapsedEffects.shadow && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Shadow Color</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                      {layer.shadowColor}
                    </span>
                    <input
                      type="color"
                      value={layer.shadowColor}
                      onChange={(e) => update({ shadowColor: e.target.value }, `shc-${layer.id}`)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Style</span>
                  <div className="flex gap-1 bg-zinc-100 dark:bg-[#121214] p-0.5 rounded border border-zinc-200 dark:border-[#2A2A30]">
                    <button
                      type="button"
                      onClick={() => update({ shadowBlur: 18, shadowOpacity: 0.55 })}
                      className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                        layer.shadowBlur > 0
                          ? 'bg-white dark:bg-[#2A2A30] text-zinc-900 dark:text-[#F4F4F5] shadow-xs'
                          : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                      }`}
                    >
                      Soft Glow
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          shadowBlur: 0,
                          shadowOpacity: 0.95,
                          shadowOffsetX: layer.shadowOffsetX || 5,
                          shadowOffsetY: layer.shadowOffsetY || 5,
                        })
                      }
                      className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                        layer.shadowBlur === 0
                          ? 'bg-[#7C3AED] text-white shadow-xs'
                          : 'text-zinc-500 dark:text-[#71717A] hover:text-zinc-800 dark:hover:text-[#D4D4D8]'
                      }`}
                    >
                      Hard Comic
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Blur</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.shadowBlur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      value={layer.shadowBlur}
                      onChange={(e) =>
                        update({ shadowBlur: Number(e.target.value) }, `shb-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="shadow-opacity-select"
                      className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                    >
                      Opacity
                    </label>
                    <select
                      id="shadow-opacity-select"
                      value={Math.round(layer.shadowOpacity * 100)}
                      onChange={(e) =>
                        update({ shadowOpacity: Number(e.target.value) / 100 }, `sho-${layer.id}`)
                      }
                      className={SELECT_CLS}
                    >
                      {buildOptions(
                        [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
                        Math.round(layer.shadowOpacity * 100)
                      ).map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset X</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.shadowOffsetX}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      value={layer.shadowOffsetX}
                      onChange={(e) =>
                        update({ shadowOffsetX: Number(e.target.value) }, `shx-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset Y</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.shadowOffsetY}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      value={layer.shadowOffsetY}
                      onChange={(e) =>
                        update({ shadowOffsetY: Number(e.target.value) }, `shy-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 10. Box */}
        <section className="pb-4">
          <div className={`space-y-3 ${layer.boxEnabled ? TOGGLE_BOX_ON : TOGGLE_BOX_OFF}`}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => layer.boxEnabled && toggleEffectPanel('box')}
                className={`no-hover-ring flex items-center gap-1.5 text-left min-w-0 flex-1 ${
                  layer.boxEnabled ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {layer.boxEnabled && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#A1A1AA] transition-transform shrink-0 ${
                      collapsedEffects.box ? '-rotate-90' : ''
                    }`}
                  />
                )}
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-[#E4E4E7]">
                  Box
                </h3>
              </button>
              <ToggleSwitch
                checked={layer.boxEnabled}
                onChange={(v) => {
                  update({ boxEnabled: v });
                  if (v) expandEffectPanel('box');
                }}
                label="Toggle background pill box"
              />
            </div>

            {layer.curveEnabled && layer.curveAmount !== 0 && !collapsedEffects.box && (
              <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">
                Box backdrop applies to straight text layers.
              </p>
            )}

            {layer.boxEnabled &&
              !collapsedEffects.box &&
              !(layer.curveEnabled && layer.curveAmount !== 0) && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-zinc-100/90 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30]">
                  <button
                    type="button"
                    onClick={() => update({ boxRadius: 16 })}
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      layer.boxRadius > 0
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    Rounded Pill
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ boxRadius: 0 })}
                    className={`py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                      layer.boxRadius === 0
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5]'
                    }`}
                  >
                    Sharp Square
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Box Fill</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                      {layer.boxColor}
                    </span>
                    <input
                      type="color"
                      value={layer.boxColor}
                      onChange={(e) => update({ boxColor: e.target.value }, `bc-${layer.id}`)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="box-opacity-select"
                      className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                    >
                      Opacity
                    </label>
                    <select
                      id="box-opacity-select"
                      value={Math.round(layer.boxOpacity * 100)}
                      onChange={(e) =>
                        update({ boxOpacity: Number(e.target.value) / 100 }, `bo-${layer.id}`)
                      }
                      className={SELECT_CLS}
                    >
                      {buildOptions(
                        [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
                        Math.round(layer.boxOpacity * 100)
                      ).map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Radius</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.boxRadius}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={layer.boxRadius}
                      onChange={(e) =>
                        update({ boxRadius: Number(e.target.value) }, `br-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Pad X</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.boxPaddingX}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={80}
                      value={layer.boxPaddingX}
                      onChange={(e) =>
                        update({ boxPaddingX: Number(e.target.value) }, `bpx-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-[#A1A1AA]">Pad Y</span>
                      <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                        {layer.boxPaddingY}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={60}
                      value={layer.boxPaddingY}
                      onChange={(e) =>
                        update({ boxPaddingY: Number(e.target.value) }, `bpy-${layer.id}`)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                {/* Box Border Sub-section */}
                <div className="pt-2.5 border-t border-zinc-200/80 dark:border-[#2E2E36] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                      Box Border
                    </span>
                    <ToggleSwitch
                      checked={Boolean(layer.boxBorderEnabled)}
                      onChange={(v) =>
                        update({
                          boxBorderEnabled: v,
                          boxBorderColor: layer.boxBorderColor ?? '#09090B',
                          boxBorderWidth: layer.boxBorderWidth ?? 3,
                        })
                      }
                      label="Toggle box border"
                    />
                  </div>
                  {layer.boxBorderEnabled && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Color</span>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                            {layer.boxBorderColor ?? '#09090B'}
                          </span>
                          <input
                            type="color"
                            value={layer.boxBorderColor ?? '#09090B'}
                            onChange={(e) =>
                              update({ boxBorderColor: e.target.value }, `bbc-${layer.id}`)
                            }
                            className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="box-border-width-select"
                          className="text-xs text-zinc-600 dark:text-[#A1A1AA]"
                        >
                          Width
                        </label>
                        <select
                          id="box-border-width-select"
                          value={layer.boxBorderWidth ?? 3}
                          onChange={(e) =>
                            update({ boxBorderWidth: Number(e.target.value) }, `bbw-${layer.id}`)
                          }
                          className={SELECT_CLS}
                        >
                          {buildOptions(
                            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
                            layer.boxBorderWidth ?? 3
                          ).map((val) => (
                            <option key={val} value={val}>
                              {val} px
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Hard Block Shadow Sub-section */}
                <div className="pt-2.5 border-t border-zinc-200/80 dark:border-[#2E2E36] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                      Block Shadow
                    </span>
                    <ToggleSwitch
                      checked={Boolean(layer.boxShadowEnabled)}
                      onChange={(v) =>
                        update({
                          boxShadowEnabled: v,
                          boxShadowColor: layer.boxShadowColor ?? '#09090B',
                          boxShadowOffsetX: layer.boxShadowOffsetX ?? 8,
                          boxShadowOffsetY: layer.boxShadowOffsetY ?? 8,
                        })
                      }
                      label="Toggle block shadow"
                    />
                  </div>
                  {layer.boxShadowEnabled && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-zinc-600 dark:text-[#A1A1AA]">Color</span>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-[11px] font-mono uppercase text-zinc-600 dark:text-[#A1A1AA]">
                            {layer.boxShadowColor ?? '#09090B'}
                          </span>
                          <input
                            type="color"
                            value={layer.boxShadowColor ?? '#09090B'}
                            onChange={(e) =>
                              update({ boxShadowColor: e.target.value }, `bsc-${layer.id}`)
                            }
                            className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset X</span>
                            <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                              {layer.boxShadowOffsetX ?? 8}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-24}
                            max={24}
                            value={layer.boxShadowOffsetX ?? 8}
                            onChange={(e) =>
                              update({ boxShadowOffsetX: Number(e.target.value) }, `bsx-${layer.id}`)
                            }
                            className="w-full studio-slider"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-[#A1A1AA]">Offset Y</span>
                            <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                              {layer.boxShadowOffsetY ?? 8}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-24}
                            max={24}
                            value={layer.boxShadowOffsetY ?? 8}
                            onChange={(e) =>
                              update({ boxShadowOffsetY: Number(e.target.value) }, `bsy-${layer.id}`)
                            }
                            className="w-full studio-slider"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
          </>
        )}
      </div>
    </aside>
  );
};
