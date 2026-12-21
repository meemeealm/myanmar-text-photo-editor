import { applyPalette, GIFEncoder, quantize } from 'gifenc/src/index.js';
import { decompressFrames, parseGIF } from 'gifuct-js';

export interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  delay: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
  totalDuration: number;
}

export function isGifSource(
  url: string | null | undefined,
  fileName?: string | null
): boolean {
  if (url && /^data:image\/gif[;,]/i.test(url)) return true;
  if (fileName && /\.gif$/i.test(fileName.trim())) return true;
  if (url && /\.gif(\?.*)?$/i.test(url.trim())) return true;
  return false;
}

export async function decodeGifFrames(url: string): Promise<DecodedGif> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to read GIF image data for export.');
  }
  const buffer = await response.arrayBuffer();
  const parsed = parseGIF(buffer);
  const rawFrames = decompressFrames(parsed, true);

  if (!rawFrames || rawFrames.length === 0) {
    throw new Error('No readable frames found in this GIF file.');
  }

  const width = parsed.lsd.width || rawFrames[0].dims.width || 1;
  const height = parsed.lsd.height || rawFrames[0].dims.height || 1;

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) {
    throw new Error('Could not initialize canvas for GIF decoding.');
  }

  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d');
  if (!patchCtx) {
    throw new Error('Could not initialize patch canvas for GIF decoding.');
  }

  const frames: DecodedGifFrame[] = [];
  let totalDuration = 0;

  for (const frame of rawFrames) {
    const { width: fw, height: fh, left, top } = frame.dims;
    const disposal = frame.disposalType ?? 0;

    let previousSnapshot: ImageData | null = null;
    if (disposal === 3) {
      previousSnapshot = compCtx.getImageData(0, 0, width, height);
    }

    if (fw > 0 && fh > 0 && frame.patch && frame.patch.length > 0) {
      patchCanvas.width = fw;
      patchCanvas.height = fh;
      const imageData = new ImageData(
        new Uint8ClampedArray(frame.patch),
        fw,
        fh
      );
      patchCtx.putImageData(imageData, 0, 0);
      compCtx.drawImage(patchCanvas, left, top);
    }

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = width;
    frameCanvas.height = height;
    const frameCtx = frameCanvas.getContext('2d');
    if (frameCtx) {
      frameCtx.drawImage(compCanvas, 0, 0);
    }

    const rawDelay = Number.isFinite(frame.delay) ? frame.delay : 100;
    const delay = rawDelay < 20 ? 100 : Math.min(rawDelay, 5000);
    totalDuration += delay;
    frames.push({ canvas: frameCanvas, delay });

    if (disposal === 2) {
      compCtx.clearRect(left, top, fw, fh);
    } else if (disposal === 3 && previousSnapshot) {
      compCtx.putImageData(previousSnapshot, 0, 0);
    }
  }

  return { width, height, frames, totalDuration };
}

export function getGifFrameAtTime(
  gif: DecodedGif,
  timeMs: number
): HTMLCanvasElement {
  if (gif.frames.length === 1 || gif.totalDuration <= 0) {
    return gif.frames[0].canvas;
  }
  const wrapped = ((timeMs % gif.totalDuration) + gif.totalDuration) % gif.totalDuration;
  let elapsed = 0;
  for (const frame of gif.frames) {
    elapsed += frame.delay;
    if (wrapped < elapsed) {
      return frame.canvas;
    }
  }
  return gif.frames[gif.frames.length - 1].canvas;
}

export interface GifEncodeOptions {
  width: number;
  height: number;
  transparent?: boolean;
  repeat?: number;
}

export function createGifStreamEncoder(options: GifEncodeOptions) {
  const gif = GIFEncoder();
  const format = options.transparent ? 'rgba4444' : 'rgb565';
  const repeat = options.repeat ?? 0;

  return {
    addFrame(rgba: Uint8ClampedArray, delayMs: number) {
      const palette = quantize(
        rgba,
        256,
        options.transparent
          ? {
              format,
              oneBitAlpha: 127,
              clearAlpha: true,
              clearAlphaThreshold: 127,
              clearAlphaColor: 0x00,
            }
          : { format }
      );
      const indexed = applyPalette(rgba, palette, format);

      let transparentIndex = -1;
      if (options.transparent) {
        transparentIndex = palette.findIndex((entry) => (entry[3] ?? 255) === 0);
      }
      const useTransparency = Boolean(options.transparent && transparentIndex >= 0);

      gif.writeFrame(indexed, options.width, options.height, {
        palette,
        delay: Math.max(20, Math.round(delayMs)),
        repeat,
        transparent: useTransparency,
        transparentIndex: useTransparency ? transparentIndex : 0,
        dispose: useTransparency ? 2 : -1,
      });
    },
    finish(): Blob {
      gif.finish();
      const bytes = gif.bytes();
      return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: 'image/gif',
      });
    },
  };
}
