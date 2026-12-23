import type { FontItem } from '../types/editor';

const GITHUB_TREE_API =
  'https://api.github.com/repos/AungMyoKyaw/Myanmar-Unicode-Fonts/git/trees/master?recursive=1';
const GITHUB_RAW_BASE =
  'https://raw.githubusercontent.com/AungMyoKyaw/Myanmar-Unicode-Fonts/master/';
const CACHE_KEY = 'kabyar_github_myanmar_fonts_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

// Verified paths from AungMyoKyaw/Myanmar-Unicode-Fonts (master) used as instant fallback
const FALLBACK_FONT_PATHS: string[] = [
  'Pyidaungsu/pyidaungsu.ttf',
  'Pyidaungsu/pyidaungsu-1.3.ttf',
  'Padauk/Padauk.ttf',
  'Padauk/Padauk-bold.ttf',
  'Padauk/padauk-book.ttf',
  'Padauk/padauk-bookbold.ttf',
  'Tharlon/TharLon.ttf',
  'NotoSansMyanmar/NotoSansMyanmar-Regular.ttf',
  'NotoSansMyanmar/NotoSansMyanmar-Bold.ttf',
  'NotoSansMyanmar/NotoSansMyanmarUI-Regular.ttf',
  'NotoSansMyanmar/NotoSansMyanmarUI-Bold.ttf',
  'CherryUnicode/Cherry_Unicode.ttf',
  'Gantgaw/Gantgaw-Regular.ttf',
  'JasmineUnicode/Jasmine_Unicode.ttf',
  'MasterpieceUniRound/MasterpieceUniRound.ttf',
  'MyanmarAngoun/MyanmarAngoun.ttf',
  'MyanmarBlack/MyanmarBlack.ttf',
  'MyanmarGantGaw/MyanmarGantGaw.ttf',
  'MyanmarKhway/MyanmarKhway.ttf',
  'MyanmarKuttar/MyanmarKuttar.ttf',
  'MyanmarNayone/MyanmarNayone.ttf',
  'MyanmarNjaun/MyanmarNjaun.ttf',
  'MyanmarPaOhOne/MyanmarPaOhOne.ttf',
  'MyanmarPauklay/MyanmarPauklay.ttf',
  'MyanmarPhetsot/MyanmarPhetsot.ttf',
  'MyanmarPixel/MyanmarPixelSmooth.ttf',
  'MyanmarPonenyet/MyanmarPonenyet.ttf',
  'MyanmarPunk/Myanmar_Punk.ttf',
  'MyanmarRosemarry/Myanmar_Rosemarry.ttf',
  'MyanmarSabae/MyanmarSabae.ttf',
  'MyanmarSagar/MyanmarSagar.ttf',
  'MyanmarSansPro/MyanmarSansPro.ttf',
  'MyanmarSquare/MyanmarSquare.ttf',
  'MyanmarSquare/MyanmarSquareLight.ttf',
  'MyanmarTagu/MyanmarTagu.ttf',
  'MyanmarTaungyi/MyanmarTaungyi.ttf',
  'MyanmarText/mmrtext.ttf',
  'MyanmarText/mmrtextb.ttf',
  'MyanmarThuriya/MyanmarThuriya.ttf',
  'MyanmarYinmar/MyanmarYinmar.ttf',
  'YoeYarOne/YoeYar-One Regular.ttf',
  'YoeYarOne/YoeYar-One Bold.ttf',
  'YoeYarOne/YoeYar-One Light.ttf',
  'WinUniInnwa/WinUniInnwa.ttf',
  'Namkhon/NamKhoneUnicode.ttf',
  'Thanlwin/ThanLwin.ttf',
  'Yunghkio/Yunghkio.ttf',
  'MON3_Anonta/MON3Anonta1.ttf',
];

const POPULAR_PRIORITY = new Set([
  'Pyidaungsu/pyidaungsu.ttf',
  'NotoSansMyanmar/NotoSansMyanmar-Regular.ttf',
  'NotoSansMyanmar/NotoSansMyanmar-Bold.ttf',
  'Padauk/Padauk.ttf',
  'Padauk/Padauk-bold.ttf',
  'Tharlon/TharLon.ttf',
  'MyanmarBlack/MyanmarBlack.ttf',
  'MyanmarSquare/MyanmarSquare.ttf',
  'YoeYarOne/YoeYar-One Bold.ttf',
  'YoeYarOne/YoeYar-One Regular.ttf',
  'MasterpieceUniRound/MasterpieceUniRound.ttf',
  'MyanmarSansPro/MyanmarSansPro.ttf',
  'CherryUnicode/Cherry_Unicode.ttf',
  'Gantgaw/Gantgaw-Regular.ttf',
  'MyanmarAngoun/MyanmarAngoun.ttf',
  'MyanmarSabae/MyanmarSabae.ttf',
  'WinUniInnwa/WinUniInnwa.ttf',
]);

function encodeRepoPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function toSafeFamilyName(id: string): string {
  const hash = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `KabyarFont_${hash}`;
}

export function deriveFontDisplayName(path: string): string {
  const fileName = path.split('/').pop() || path;
  const base = fileName.replace(/\.(ttf|otf|woff2?)$/i, '');

  // Friendly normalizations for common shorthand filenames
  const aliases: Record<string, string> = {
    mmrtext: 'Myanmar Text',
    mmrtextb: 'Myanmar Text Bold',
    'mm3-multi-os': 'Myanmar3 Multi-OS',
    'pyidaungsu': 'Pyidaungsu',
    'pyidaungsu-1.2': 'Pyidaungsu 1.2',
    'pyidaungsu-1.3': 'Pyidaungsu 1.3',
    MON3Anonta1: 'MON3 Anonta',
  };
  if (aliases[base]) {
    return aliases[base];
  }

  // Insert spaces between camelCase / PascalCase boundaries, underscores, hyphens
  const spaced = base
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  return spaced
    .split(' ')
    .map((w) => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

interface EnglishFontSeed {
  name: string;
  googleQuery: string;
  category: NonNullable<FontItem['category']>;
  weights: string[];
}

const ENGLISH_FONT_SEEDS: EnglishFontSeed[] = [
  // Display / Headlines
  { name: 'Bebas Neue', googleQuery: 'Bebas+Neue', category: 'display', weights: ['400'] },
  { name: 'Oswald', googleQuery: 'Oswald:wght@400;700', category: 'display', weights: ['400', '700'] },
  { name: 'Anton', googleQuery: 'Anton', category: 'display', weights: ['400'] },
  { name: 'Archivo Black', googleQuery: 'Archivo+Black', category: 'display', weights: ['400'] },
  { name: 'Abril Fatface', googleQuery: 'Abril+Fatface', category: 'display', weights: ['400'] },
  { name: 'Righteous', googleQuery: 'Righteous', category: 'display', weights: ['400'] },
  { name: 'Syne', googleQuery: 'Syne:wght@400;700', category: 'display', weights: ['400', '700'] },
  { name: 'Space Grotesk', googleQuery: 'Space+Grotesk:wght@400;700', category: 'display', weights: ['400', '700'] },
  { name: 'Unbounded', googleQuery: 'Unbounded:wght@400;700', category: 'display', weights: ['400', '700'] },

  // Serif / Editorial
  { name: 'Playfair Display', googleQuery: 'Playfair+Display:ital,wght@0,400;0,700;1,400;1,700', category: 'serif', weights: ['400', '700'] },
  { name: 'Cormorant Garamond', googleQuery: 'Cormorant+Garamond:ital,wght@0,400;0,700;1,400;1,700', category: 'serif', weights: ['400', '700'] },
  { name: 'DM Serif Display', googleQuery: 'DM+Serif+Display:ital@0;1', category: 'serif', weights: ['400'] },
  { name: 'Bodoni Moda', googleQuery: 'Bodoni+Moda:ital,wght@0,400;0,700;1,400;1,700', category: 'serif', weights: ['400', '700'] },
  { name: 'Libre Baskerville', googleQuery: 'Libre+Baskerville:ital,wght@0,400;0,700;1,400', category: 'serif', weights: ['400', '700'] },
  { name: 'Cinzel', googleQuery: 'Cinzel:wght@400;700', category: 'serif', weights: ['400', '700'] },
  { name: 'Lora', googleQuery: 'Lora:ital,wght@0,400;0,700;1,400;1,700', category: 'serif', weights: ['400', '700'] },
  { name: 'Merriweather', googleQuery: 'Merriweather:ital,wght@0,400;0,700;1,400;1,700', category: 'serif', weights: ['400', '700'] },

  // Sans-Serif / Modern
  { name: 'Inter', googleQuery: 'Inter:wght@400;700', category: 'sans', weights: ['400', '700'] },
  { name: 'Montserrat', googleQuery: 'Montserrat:ital,wght@0,400;0,700;1,400;1,700', category: 'sans', weights: ['400', '700'] },
  { name: 'Poppins', googleQuery: 'Poppins:ital,wght@0,400;0,700;1,400;1,700', category: 'sans', weights: ['400', '700'] },
  { name: 'Raleway', googleQuery: 'Raleway:ital,wght@0,400;0,700;1,400;1,700', category: 'sans', weights: ['400', '700'] },
  { name: 'DM Sans', googleQuery: 'DM+Sans:ital,wght@0,400;0,700;1,400;1,700', category: 'sans', weights: ['400', '700'] },
  { name: 'Plus Jakarta Sans', googleQuery: 'Plus+Jakarta+Sans:wght@400;700', category: 'sans', weights: ['400', '700'] },
  { name: 'Manrope', googleQuery: 'Manrope:wght@400;700', category: 'sans', weights: ['400', '700'] },
  { name: 'Outfit', googleQuery: 'Outfit:wght@400;700', category: 'sans', weights: ['400', '700'] },

  // Script / Handwriting
  { name: 'Great Vibes', googleQuery: 'Great+Vibes', category: 'handwriting', weights: ['400'] },
  { name: 'Pacifico', googleQuery: 'Pacifico', category: 'handwriting', weights: ['400'] },
  { name: 'Dancing Script', googleQuery: 'Dancing+Script:wght@400;700', category: 'handwriting', weights: ['400', '700'] },
  { name: 'Caveat', googleQuery: 'Caveat:wght@400;700', category: 'handwriting', weights: ['400', '700'] },
  { name: 'Sacramento', googleQuery: 'Sacramento', category: 'handwriting', weights: ['400'] },
  { name: 'Allura', googleQuery: 'Allura', category: 'handwriting', weights: ['400'] },
  { name: 'Pinyon Script', googleQuery: 'Pinyon+Script', category: 'handwriting', weights: ['400'] },

  // Monospace
  { name: 'JetBrains Mono', googleQuery: 'JetBrains+Mono:wght@400;700', category: 'mono', weights: ['400', '700'] },
  { name: 'Space Mono', googleQuery: 'Space+Mono:ital,wght@0,400;0,700;1,400;1,700', category: 'mono', weights: ['400', '700'] },
  { name: 'IBM Plex Mono', googleQuery: 'IBM+Plex+Mono:ital,wght@0,400;0,700;1,400;1,700', category: 'mono', weights: ['400', '700'] },
];

const ENGLISH_FONT_ITEMS: FontItem[] = ENGLISH_FONT_SEEDS.map((seed) => ({
  id: `google:${seed.name.toLowerCase().replace(/\s+/g, '-')}`,
  name: seed.name,
  family: seed.name,
  path: `english/${seed.category}/${seed.name}`,
  url: `https://fonts.googleapis.com/css2?family=${seed.googleQuery}&display=swap`,
  source: 'google',
  script: 'english',
  category: seed.category,
  weights: seed.weights,
}));

export function getEnglishFonts(): FontItem[] {
  return ENGLISH_FONT_ITEMS;
}

export function createGitHubFontItem(path: string): FontItem {
  return {
    id: path,
    name: deriveFontDisplayName(path),
    family: toSafeFamilyName(path),
    path,
    url: `${GITHUB_RAW_BASE}${encodeRepoPath(path)}`,
    source: 'github',
    script: 'myanmar',
  };
}

export function getFallbackFonts(): FontItem[] {
  return sortFontItems(FALLBACK_FONT_PATHS.map(createGitHubFontItem));
}

function sortFontItems(items: FontItem[]): FontItem[] {
  return [...items].sort((a, b) => {
    const aPop = POPULAR_PRIORITY.has(a.id) ? 0 : 1;
    const bPop = POPULAR_PRIORITY.has(b.id) ? 0 : 1;
    if (aPop !== bPop) return aPop - bPop;
    return a.name.localeCompare(b.name);
  });
}

export async function fetchGitHubMyanmarFonts(): Promise<{
  fonts: FontItem[];
  source: 'github-live' | 'github-cache' | 'fallback';
}> {
  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as { timestamp: number; paths: string[] };
      if (Date.now() - cached.timestamp < CACHE_TTL_MS && Array.isArray(cached.paths) && cached.paths.length > 0) {
        return {
          fonts: sortFontItems(cached.paths.map(createGitHubFontItem)),
          source: 'github-cache',
        };
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }

  try {
    const response = await fetch(GITHUB_TREE_API, {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });
    if (!response.ok) {
      throw new Error(`GitHub API HTTP ${response.status}`);
    }
    const data = (await response.json()) as {
      tree?: Array<{ path: string; type: string }>;
    };
    const paths = (data.tree || [])
      .filter((entry) => entry.type === 'blob' && /\.(ttf|otf)$/i.test(entry.path))
      // Exclude explicit Zawgyi compatibility file unless desired, keep Unicode fonts clean
      .filter((entry) => !/zawgyi/i.test(entry.path))
      .map((entry) => entry.path);

    if (paths.length === 0) {
      throw new Error('No font files found in repository tree');
    }

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), paths }));
    } catch {
      // Ignore quota issues
    }

    return {
      fonts: sortFontItems(paths.map(createGitHubFontItem)),
      source: 'github-live',
    };
  } catch {
    return {
      fonts: getFallbackFonts(),
      source: 'fallback',
    };
  }
}

// Track loaded and in-flight FontFace registrations
const loadedFontFamilies = new Set<string>();
const pendingFontLoads = new Map<string, Promise<boolean>>();
const failedFontFamilies = new Set<string>();

export function isFontLoaded(family: string): boolean {
  return loadedFontFamilies.has(family);
}

export function isFontFailed(family: string): boolean {
  return failedFontFamilies.has(family);
}

function ensureGoogleStylesheet(id: string, href: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const existing = document.querySelector<HTMLLinkElement>(`link[data-google-font="${id}"]`);
  if (existing) {
    if (existing.sheet) return Promise.resolve();
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Stylesheet failed')), {
        once: true,
      });
    });
  }

  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.googleFont = id;
    const timeoutId = window.setTimeout(() => resolve(), 6000);
    link.addEventListener(
      'load',
      () => {
        window.clearTimeout(timeoutId);
        resolve();
      },
      { once: true }
    );
    link.addEventListener(
      'error',
      () => {
        window.clearTimeout(timeoutId);
        reject(new Error('Stylesheet failed'));
      },
      { once: true }
    );
    document.head.appendChild(link);
  });
}

export async function ensureFontLoaded(font: FontItem): Promise<boolean> {
  if (loadedFontFamilies.has(font.family)) {
    return true;
  }
  if (failedFontFamilies.has(font.family)) {
    return false;
  }
  const existing = pendingFontLoads.get(font.family);
  if (existing) {
    return existing;
  }

  const loadPromise = (async () => {
    try {
      if (font.source === 'google') {
        await ensureGoogleStylesheet(font.id, font.url);
        const weights = font.weights && font.weights.length > 0 ? font.weights : ['400'];
        await Promise.allSettled(
          weights.map((w) => document.fonts.load(`${w} 32px "${font.family}"`))
        );
        await document.fonts.ready;
        loadedFontFamilies.add(font.family);
        return true;
      }

      const face = new FontFace(font.family, `url("${font.url}")`, {
        display: 'swap',
      });
      const loadedFace = await face.load();
      document.fonts.add(loadedFace);
      await document.fonts.ready;
      loadedFontFamilies.add(font.family);
      return true;
    } catch {
      failedFontFamilies.add(font.family);
      return false;
    } finally {
      pendingFontLoads.delete(font.family);
    }
  })();

  pendingFontLoads.set(font.family, loadPromise);
  return loadPromise;
}

export async function registerCustomFontFile(file: File): Promise<FontItem> {
  const buffer = await file.arrayBuffer();
  const baseName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
  const cleanName = deriveFontDisplayName(file.name);
  const uniqueId = `custom-${Date.now()}-${baseName.replace(/[^a-zA-Z0-9]/g, '')}`;
  const family = toSafeFamilyName(uniqueId);

  const face = new FontFace(family, buffer, { display: 'swap' });
  const loadedFace = await face.load();
  document.fonts.add(loadedFace);
  await document.fonts.ready;
  loadedFontFamilies.add(family);

  return {
    id: uniqueId,
    name: cleanName,
    family,
    path: file.name,
    url: '',
    source: 'custom',
  };
}

export function resolveLayerFonts(
  layer: { fontId: string; englishFontId?: string | null },
  fonts: FontItem[]
): {
  myanmarFont: FontItem | undefined;
  englishFont: FontItem | undefined;
  primaryIsEnglish: boolean;
} {
  const primaryFont = fonts.find((f) => f.id === layer.fontId);
  const explicitEnglish = layer.englishFontId
    ? fonts.find((f) => f.id === layer.englishFontId)
    : undefined;
  const primaryIsEnglish = primaryFont?.script === 'english';

  if (primaryIsEnglish) {
    return {
      myanmarFont: undefined,
      englishFont: explicitEnglish || primaryFont,
      primaryIsEnglish: true,
    };
  }

  return {
    myanmarFont: primaryFont,
    englishFont: explicitEnglish,
    primaryIsEnglish: false,
  };
}

export function buildLayerFontFamily(
  layer: { fontId: string; englishFontId?: string | null },
  fonts: FontItem[]
): string {
  const { myanmarFont, englishFont } = resolveLayerFonts(layer, fonts);
  const families: string[] = [];

  if (englishFont) {
    families.push(`"${englishFont.family}"`);
  }
  if (myanmarFont && myanmarFont.family !== englishFont?.family) {
    families.push(`"${myanmarFont.family}"`);
  }
  if (!families.includes('"Noto Sans Myanmar"')) {
    families.push('"Noto Sans Myanmar"');
  }
  families.push('sans-serif');
  return families.join(', ');
}
