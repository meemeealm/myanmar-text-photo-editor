import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search, Upload } from 'lucide-react';
import { BURMESE_FONT_SAMPLE } from '../constants/presets';
import { ensureFontLoaded, isFontLoaded } from '../services/fontService';
import type { FontItem } from '../types/editor';

interface FontPickerProps {
  fonts: FontItem[];
  selectedFontId: string;
  onSelectFont: (fontId: string) => void;
  onUploadCustomFont: (file: File) => Promise<void>;
  catalogSource: 'loading' | 'github-live' | 'github-cache' | 'fallback';
}

interface FontRowProps {
  font: FontItem;
  isSelected: boolean;
  onSelect: () => void;
  scrollRoot: HTMLElement | null;
}

const FontRow: React.FC<FontRowProps> = ({ font, isSelected, onSelect, scrollRoot }) => {
  const rowRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState<boolean>(() => isFontLoaded(font.family));
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || loaded) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setLoading(true);
            ensureFontLoaded(font).then((ok) => {
              setLoading(false);
              if (ok) setLoaded(true);
            });
            observer.disconnect();
            break;
          }
        }
      },
      { root: scrollRoot, rootMargin: '120px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [font, loaded, scrollRoot]);

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={onSelect}
      className={`w-full text-left px-3 py-2.5 min-h-[48px] rounded-md transition-colors border ${
        isSelected
          ? 'bg-[#7C3AED]/12 dark:bg-[#8B5CF6]/18 border-[#7C3AED]/70 text-zinc-900 dark:text-[#F4F4F5]'
          : 'bg-transparent border-transparent hover:bg-zinc-100 dark:hover:bg-[#27272D] text-zinc-800 dark:text-[#E4E4E7]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs font-medium truncate">
          {font.name}
          {font.source === 'custom' && (
            <span className="ml-2 text-[11px] text-violet-700 dark:text-[#A78BFA] font-normal">
              Local
            </span>
          )}
        </span>
        <span className="shrink-0 flex items-center gap-1.5">
          {loading && <Loader2 className="w-3 h-3 animate-spin text-zinc-400 dark:text-[#A1A1AA]" />}
          {isSelected && <Check className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />}
        </span>
      </div>
      <div
        className="text-[15px] leading-[1.6] text-zinc-700 dark:text-[#D4D4D8] truncate"
        style={{
          fontFamily: loaded
            ? `"${font.family}", "Noto Sans Myanmar", sans-serif`
            : '"Noto Sans Myanmar", sans-serif',
          opacity: loaded ? 1 : 0.65,
        }}
        lang="my"
      >
        {BURMESE_FONT_SAMPLE}
      </div>
    </button>
  );
};

export const FontPicker: React.FC<FontPickerProps> = ({
  fonts,
  selectedFontId,
  onSelectFont,
  onUploadCustomFont,
  catalogSource,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedFont = useMemo(
    () => fonts.find((f) => f.id === selectedFontId) || fonts[0],
    [fonts, selectedFontId]
  );

  const [selectedReady, setSelectedReady] = useState(false);
  useEffect(() => {
    if (!selectedFont) return;
    let active = true;
    ensureFontLoaded(selectedFont).then((ok) => {
      if (active) setSelectedReady(ok);
    });
    return () => {
      active = false;
    };
  }, [selectedFont]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const filteredFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fonts;
    return fonts.filter(
      (f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
    );
  }, [fonts, query]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      await onUploadCustomFont(file);
      setOpen(false);
    } catch {
      setUploadError('Could not load font file. Use valid .ttf, .otf, or .woff2.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      {/* Selector Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] hover:border-zinc-300 dark:hover:border-[#3F3F46] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
      >
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-zinc-900 dark:text-[#F4F4F5] truncate">
            {selectedFont?.name || 'Select Burmese Font'}
          </div>
          <div
            className="text-xs text-zinc-500 dark:text-[#A1A1AA] truncate mt-0.5 leading-[1.5]"
            style={{
              fontFamily:
                selectedReady && selectedFont
                  ? `"${selectedFont.family}", "Noto Sans Myanmar", sans-serif`
                  : '"Noto Sans Myanmar", sans-serif',
            }}
            lang="my"
          >
            မင်္ဂလာပါ · မြန်မာယူနီကုဒ်
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-zinc-500 dark:text-[#A1A1AA] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Custom Font Upload Row */}
      <div className="flex items-center justify-between gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,.woff2"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-zinc-200 dark:bg-[#26262C] dark:hover:bg-[#303038] border border-zinc-200 dark:border-[#32323A] text-xs font-medium text-zinc-800 dark:text-[#E4E4E7] transition-colors whitespace-nowrap"
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-violet-600 dark:text-[#A78BFA]" />
          )}
          <span>Upload Custom Font (.ttf / .otf / .woff2)</span>
        </button>
      </div>

      {uploadError && (
        <p className="text-[11px] text-rose-600 dark:text-rose-400">{uploadError}</p>
      )}

      {/* Searchable Popover List */}
      {open && (
        <div className="absolute left-0 right-0 top-[54px] z-50 rounded-lg bg-white dark:bg-[#1A1A1E] border border-zinc-200 dark:border-[#32323A] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-zinc-200 dark:border-[#2A2A30] space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus={
                  typeof window !== 'undefined' &&
                  typeof window.matchMedia === 'function' &&
                  !window.matchMedia('(pointer: coarse)').matches
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Myanmar Unicode fonts..."
                className="w-full pl-8 pr-3 py-2 sm:py-1.5 text-xs bg-zinc-50 dark:bg-[#121214] border border-zinc-200 dark:border-[#2A2A30] rounded text-zinc-900 dark:text-[#F4F4F5] placeholder:text-zinc-400 dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500 dark:text-[#71717A] tabular-nums">
              <span>{filteredFonts.length} fonts</span>
              <span>
                {catalogSource === 'loading'
                  ? 'Syncing GitHub catalog...'
                  : catalogSource === 'fallback'
                  ? 'Curated catalog'
                  : 'GitHub Myanmar-Unicode-Fonts'}
              </span>
            </div>
          </div>

          <div ref={listRef} className="max-h-[45dvh] sm:max-h-72 overflow-y-auto p-1.5 space-y-0.5">
            {filteredFonts.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 dark:text-[#71717A]">
                No matching fonts found.
              </div>
            ) : (
              filteredFonts.map((font) => (
                <FontRow
                  key={font.id}
                  font={font}
                  isSelected={font.id === selectedFontId}
                  scrollRoot={listRef.current}
                  onSelect={() => {
                    onSelectFont(font.id);
                    ensureFontLoaded(font);
                    setOpen(false);
                  }}
                />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
