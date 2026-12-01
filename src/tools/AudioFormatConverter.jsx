import { useRef, useState } from 'react';
import { fetchFile } from '@ffmpeg/util';
import { getFFmpeg } from '../lib/ffmpegClient.js';

const OUTPUT_FORMATS = [
  { value: 'mp3', label: 'MP3', mime: 'audio/mpeg', args: ['-c:a', 'libmp3lame', '-q:a', '2'] },
  { value: 'wav', label: 'WAV', mime: 'audio/wav', args: ['-c:a', 'pcm_s16le'] },
  { value: 'ogg', label: 'OGG (Vorbis)', mime: 'audio/ogg', args: ['-c:a', 'libvorbis', '-q:a', '5'] },
  { value: 'flac', label: 'FLAC (lossless)', mime: 'audio/flac', args: ['-c:a', 'flac'] },
  { value: 'aac', label: 'AAC (.m4a)', mime: 'audio/mp4', args: ['-c:a', 'aac', '-b:a', '192k'] }
];

export default function AudioFormatConverter() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [outputFormat, setOutputFormat] = useState('mp3');
  const [status, setStatus] = useState('idle'); // idle | loading-engine | converting | done
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState(null);
  const [resultSize, setResultSize] = useState(null);
  const [error, setError] = useState('');
  const ffmpegRef = useRef(null);

  function handleFile(e) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setError('');
    setResultUrl(null);
    setResultSize(null);
    setStatus('idle');
    setProgress(0);
    setFile(picked);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(picked));
  }

  async function handleConvert() {
    if (!file) return;
    setError('');
    setResultUrl(null);
    setResultSize(null);
    setStatus('loading-engine');
    setProgress(0);
    try {
      if (!ffmpegRef.current) {
        ffmpegRef.current = await getFFmpeg();
      }
      const ffmpeg = ffmpegRef.current;
      const formatMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);
      const offProgress = ffmpeg.on('progress', ({ progress: p }) => {
        setProgress(Math.min(100, Math.round((p || 0) * 100)));
      });
      setStatus('converting');
      const inputName = `input.${(file.name.split('.').pop() || 'mp3').toLowerCase()}`;
      const outputName = formatMeta.value === 'aac' ? 'output.m4a' : `output.${formatMeta.value}`;
      await ffmpeg.writeFile(inputName, await fetchFile(file));
      await ffmpeg.exec(['-i', inputName, ...formatMeta.args, outputName]);
      const data = await ffmpeg.readFile(outputName);
      const blob = new Blob([data.buffer], { type: formatMeta.mime });
      setResultUrl(URL.createObjectURL(blob));
      setResultSize(blob.size);
      setStatus('done');
      await ffmpeg.deleteFile(inputName).catch(() => {});
      await ffmpeg.deleteFile(outputName).catch(() => {});
      if (typeof offProgress === 'function') offProgress();
    } catch (err) {
      console.error(err);
      setError('Conversion failed. The file may be in a format FFmpeg could not read, or too large for your browser\'s available memory.');
      setStatus('idle');
    }
  }

  function handleDownload() {
    if (!resultUrl || !file) return;
    const formatMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);
    const ext = formatMeta.value === 'aac' ? 'm4a' : formatMeta.value;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = resultUrl;
    a.download = `${baseName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  const isBusy = status === 'loading-engine' || status === 'converting';
  const selectedMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);

  return (
    <div className="tool-page">
      <h1>Audio Format Converter</h1>
      <p className="tool-description">
        Convert an audio file between MP3, WAV, OGG, FLAC, and AAC (.m4a) using a real FFmpeg
        engine compiled to WebAssembly, running entirely in your browser tab - nothing is
        uploaded anywhere. The first conversion on a page load downloads the FFmpeg engine itself
        (~30MB, from a public CDN, cached after that).
      </p>
      <div className="tool-controls">
        <input type="file" accept="audio/*" onChange={handleFile} disabled={isBusy} />
      </div>
      {error && <div className="tool-error">{error}</div>}
      {file && (
        <>
          <div className="tool-controls">
            <label>
              Convert to:
              <select value={outputFormat} onChange={(e) => setOutputFormat(e.target.value)} disabled={isBusy}>
                {OUTPUT_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </label>
            <button onClick={handleConvert} disabled={isBusy}>
              {isBusy ? 'Converting...' : `Convert to ${selectedMeta.label}`}
            </button>
          </div>
          {isBusy && (
            <div style={{ margin: '12px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85em', marginBottom: 4 }}>
                <span>{status === 'loading-engine' ? 'Loading FFmpeg engine...' : 'Converting...'}</span>
                <span>{status === 'converting' ? `${progress}%` : ''}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: 'var(--border)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: status === 'converting' ? `${progress}%` : '100%',
                    background: 'var(--accent)',
                    transition: 'width 0.2s ease',
                    animation: status === 'loading-engine' ? 'pulse 1.4s ease-in-out infinite' : 'none'
                  }}
                />
              </div>
            </div>
          )}
          <div className="tool-grid">
            <div className="tool-panel">
              <label>Original ({file.type || 'unknown type'})</label>
              {previewUrl && (
                /* eslint-disable-next-line jsx-a11y/media-has-caption */
                <audio src={previewUrl} controls style={{ width: '100%' }} />
              )}
            </div>
            {resultUrl && (
              <div className="tool-panel">
                <label>
                  {selectedMeta.label} result
                  {resultSize !== null && <small style={{ marginLeft: 8, fontWeight: 400 }}>({formatBytes(resultSize)})</small>}
                </label>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <audio src={resultUrl} controls style={{ width: '100%' }} />
                <button onClick={handleDownload}>Download {selectedMeta.label}</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
