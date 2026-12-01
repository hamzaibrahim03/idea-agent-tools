import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

const CORE_BASE_URL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

let ffmpegInstance = null;
let loadPromise = null;

/**
 * Lazily loads a single shared FFmpeg (WebAssembly) instance, fetching the
 * core engine from a public CDN the first time it's needed - same
 * on-demand, CDN-fetched pattern as the OCR tool's Tesseract worker.
 * Runs entirely in the browser; the uploaded file is never sent anywhere.
 */
export async function getFFmpeg(onLog) {
  if (ffmpegInstance) return ffmpegInstance;
  if (!loadPromise) {
    const instance = new FFmpeg();
    if (onLog) {
      instance.on('log', ({ message }) => onLog(message));
    }
    loadPromise = (async () => {
      const [coreURL, wasmURL] = await Promise.all([
        toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
        toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm')
      ]);
      await instance.load({ coreURL, wasmURL });
      ffmpegInstance = instance;
      return instance;
    })();
  }
  return loadPromise;
}

export function extensionFor(formatValue) {
  return formatValue.split('|')[0];
}

export function ffmpegArgsFor(formatValue) {
  const parts = formatValue.split('|');
  return parts.length > 1 ? parts[1].split(' ') : [];
}
