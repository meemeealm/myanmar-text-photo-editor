import React, { useEffect, useState } from 'react';
import { Check, Clipboard, Download, Loader2, X } from 'lucide-react';
import type {
  BackgroundConfig,
  BorderConfig,
  DecorativeLayer,
  ExportFormat,
  ExportOptions,
  ExportScale,
  FontItem,
  TextLayer,
  WatermarkConfig,
} from '../types/editor';
import {
  getExportDimensions,
  getGifExportDimensions,
  renderCompositionToBlob,
} from '../utils/canvasRenderer';
import { isGifSource } from '../utils/gifCodec';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  background: BackgroundConfig;
  layers: TextLayer[];
  decorations: DecorativeLayer[];
  fonts: FontItem[];
  border: BorderConfig;
  watermark: WatermarkConfig;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  background,
  layers,
  decorations,
  fonts,
  border,
  watermark,
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<ExportScale>(
    background.mode === 'image' && background.imageNaturalWidth ? 'original' : '2x'
  );
  const [jpegQuality, setJpegQuality] = useState<number>(0.92);
  const [gifMaxSize, setGifMaxSize] = useState<480 | 720 | 1080>(720);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    stage: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && background.mode === 'transparent') {
      setFormat('png');
    }
  }, [isOpen, background.mode]);

  if (!isOpen) return null;

  const hasOriginalImage =
    background.mode === 'image' &&
    Boolean(background.imageNaturalWidth && background.imageNaturalHeight);

  const isAnimatedCandidate =
    (background.mode === 'image' && isGifSource(background.imageUrl, background.imageName)) ||
    (watermark.enabled &&
      watermark.mode === 'image' &&
      isGifSource(watermark.imageUrl, watermark.imageName));

  const dims1x = getExportDimensions(background, '1x');
  const dims2x = getExportDimensions(background, '2x');
  const dimsOrig = getExportDimensions(background, 'original');
  const gifDims480 = getGifExportDimensions(background, 480);
  const gifDims720 = getGifExportDimensions(background, 720);
  const gifDims1080 = getGifExportDimensions(background, 1080);
  const activeDims =
    format === 'gif'
      ? getGifExportDimensions(background, gifMaxSize)
      : getExportDimensions(background, scale);

  const options: ExportOptions = {
    format,
    scale,
    jpegQuality,
    gifMaxSize,
  };

  const handleDownload = async () => {
    setError(null);
    setProgress(null);
    setBusyAction('download');
    try {
      const blob = await renderCompositionToBlob(
        background,
        layers,
        fonts,
        options,
        border,
        watermark,
        decorations,
        format === 'gif'
          ? (current, total, stage) => setProgress({ current, total, stage })
          : undefined
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const ext = format === 'jpeg' ? 'jpg' : format === 'gif' ? 'gif' : 'png';
      link.href = url;
      link.download = `myanmar-typography-studio-${activeDims.width}x${activeDims.height}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setProgress(null);
      setBusyAction(null);
    }
  };

  const handleCopyToClipboard = async () => {
    setError(null);
    setCopied(false);
    setBusyAction('copy');
    try {
      const blob = await renderCompositionToBlob(
        background,
        layers,
        fonts,
        {
          ...options,
          format: 'png',
        },
        border,
        watermark,
        decorations
      );
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image copy is not supported in this browser.');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not copy image to clipboard. Try downloading instead.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl sm:rounded-xl bg-white dark:bg-[#1E1E22] border border-zinc-200 dark:border-[#2E2E36] shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-[#2A2A30]">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/t_navicon_871691dc.png"
              alt=""
              aria-hidden="true"
              className="w-6 h-6 rounded-md bg-white border border-zinc-200/80 dark:border-white/15 object-contain shrink-0"
            />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-[#F4F4F5]">
              Save As
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 sm:p-1.5 rounded-md text-zinc-500 dark:text-[#A1A1AA] hover:text-zinc-900 dark:hover:text-[#F4F4F5] hover:bg-zinc-100 dark:hover:bg-[#2A2A30] transition-colors"
            aria-label="Close export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-5">
          {/* Format */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">Format</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'png',
                    label: 'PNG',
                    desc:
                      background.mode === 'transparent'
                        ? 'Alpha · Crisp'
                        : 'Lossless',
                  },
                  { id: 'jpeg', label: 'JPG', desc: 'Compact photo' },
                  {
                    id: 'gif',
                    label: 'GIF',
                    desc: isAnimatedCandidate ? 'Animated · Loop' : 'Static · Compact',
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    format === item.id
                      ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                  }`}
                >
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5 leading-tight">
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>
            {background.mode === 'transparent' && format === 'jpeg' && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                JPG does not support transparency and will fill with white. Choose PNG or GIF for a transparent export.
              </p>
            )}
            {format === 'gif' && (
              <div className="space-y-1 text-[11px] text-zinc-600 dark:text-[#A1A1AA]">
                <p>
                  {isAnimatedCandidate
                    ? 'Preserves animation frames and loops seamlessly.'
                    : 'Exports as a single-frame GIF. Import a GIF photo or logo to animate.'}
                </p>
                {background.mode === 'transparent' && (
                  <p className="text-amber-600 dark:text-amber-400">
                    GIF supports crisp 1-bit transparency. Soft glow shadows look smoother in PNG.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* JPEG Quality */}
          {format === 'jpeg' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">JPG Quality</span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-[#E4E4E7]">
                  {Math.round(jpegQuality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1}
                step={0.02}
                value={jpegQuality}
                onChange={(e) => setJpegQuality(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          )}

          {/* Resolution Scale / GIF Size */}
          {format === 'gif' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                  GIF Size
                </span>
                <span className="text-xs font-mono tabular-nums text-violet-700 dark:text-[#A78BFA]">
                  {activeDims.width} × {activeDims.height} px
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { size: 480 as const, label: 'Small', dims: gifDims480 },
                    { size: 720 as const, label: 'Medium', dims: gifDims720 },
                    { size: 1080 as const, label: 'Full', dims: gifDims1080 },
                  ]
                ).map((preset) => (
                  <button
                    key={preset.size}
                    type="button"
                    onClick={() => setGifMaxSize(preset.size)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      gifMaxSize === preset.size
                        ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                        : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A] mt-0.5">
                      {preset.dims.width}×{preset.dims.height}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700 dark:text-[#D4D4D8]">
                  Resolution
                </span>
                <span className="text-xs font-mono tabular-nums text-violet-700 dark:text-[#A78BFA]">
                  {activeDims.width} × {activeDims.height} px
                </span>
              </div>
              <div className={`grid gap-2 ${hasOriginalImage ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => setScale('1x')}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    scale === '1x'
                      ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                  }`}
                >
                  <div className="text-xs font-semibold">1x</div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A] mt-0.5">
                    {dims1x.width}×{dims1x.height}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setScale('2x')}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    scale === '2x'
                      ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                      : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                  }`}
                >
                  <div className="text-xs font-semibold">2x High-Res</div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A] mt-0.5">
                    {dims2x.width}×{dims2x.height}
                  </div>
                </button>

                {hasOriginalImage && (
                  <button
                    type="button"
                    onClick={() => setScale('original')}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      scale === 'original'
                        ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED] text-zinc-900 dark:text-[#F4F4F5]'
                        : 'bg-zinc-50 dark:bg-[#121214] border-zinc-200 dark:border-[#2A2A30] text-zinc-600 dark:text-[#A1A1AA] hover:border-zinc-300 dark:hover:border-[#3F3F46]'
                    }`}
                  >
                    <div className="text-xs font-semibold">Original</div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A] mt-0.5">
                      {dimsOrig.width}×{dimsOrig.height}
                    </div>
                  </button>
                )}
              </div>
            </div>
          )}

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          {busyAction === 'download' && progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-600 dark:text-[#A1A1AA]">{progress.stage}</span>
                <span className="font-mono tabular-nums text-violet-700 dark:text-[#A78BFA]">
                  {progress.total > 0
                    ? `${Math.round((progress.current / progress.total) * 100)}%`
                    : '…'}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-[#2A2A30] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#7C3AED] transition-all duration-150"
                  style={{
                    width:
                      progress.total > 0
                        ? `${Math.min(100, Math.round((progress.current / progress.total) * 100))}%`
                        : '100%',
                  }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCopyToClipboard}
              className="flex-1 min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-xs font-semibold text-zinc-900 dark:text-[#F4F4F5] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {busyAction === 'copy' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : copied ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Clipboard className="w-4 h-4 text-zinc-500 dark:text-[#A1A1AA]" />
              )}
              <span>{copied ? 'Copied Image' : format === 'gif' ? 'Copy PNG' : 'Copy Image'}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownload}
              className="flex-1 min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {busyAction === 'download' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {busyAction === 'download' && format === 'gif'
                  ? 'Encoding…'
                  : `Download ${format.toUpperCase()}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
