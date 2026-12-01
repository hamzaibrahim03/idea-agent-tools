import { useRef, useState } from 'react';
import { fetchFile } from '@ffmpeg/util';
import { getFFmpeg } from '../lib/ffmpegClient.js';

const OUTPUT_FORMATS = [
  { value: 'mp4', label: 'MP4 (H.264)', mime: 'video/mp4', args: ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'] },
  { value: 'webm', label: 'WebM (VP9)', mime: 'video/webm', args: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-c:a', 'libopus'] },
  { value: 'mov', label: 'MOV (QuickTime)', mime: 'video/quicktime', args: ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'] },
  { value: 'avi', label: 'AVI', mime: 'video/x-msvideo', args: ['-c:v', 'mpeg4', '-c:a', 'mp3'] },
  { value: 'gif', label: 'GIF (animated)', mime: 'image/gif', args: ['-vf', 'fps=10,scale=480:-1:flags=lanczos'] }
];

const MAX_RECOMMENDED_MB = 150;

export default function VideoFormatConverter() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [outputFormat, setOutputFormat] = useState('mp4');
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
      const inputName = `input.${(file.name.split('.').pop() || 'mp4').toLowerCase()}`;
      const outputName = `output.${formatMeta.value}`;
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
      setError('Conversion failed. The file may be too large for your browser\'s available memory, or in a format FFmpeg could not read. Try a smaller or shorter clip.');
      setStatus('idle');
    }
  }

  function handleDownload() {
    if (!resultUrl || !file) return;
    const formatMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = resultUrl;
    a.download = `${baseName}.${formatMeta.value}`;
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
  const fileTooLarge = file && file.size > MAX_RECOMMENDED_MB * 1024 * 1024;

  return (
    <div className="tool-page">
      <h1>Video Format Converter</h1>
      <p className="tool-description">
        Convert a video between MP4, WebM, MOV, AVI, and animated GIF using a real FFmpeg engine
        compiled to WebAssembly, running entirely in your browser tab - your video is never
        uploaded anywhere. The first conversion on a page load downloads the FFmpeg engine itself
        (~30MB, from a public CDN, cached after that). Because this runs single-threaded in the
        browser rather than on a server, larger or longer videos will take noticeably longer than
        a native desktop encoder - keep files under about {MAX_RECOMMENDED_MB}MB for a reasonable wait.
      </p>
      <div className="tool-controls">
        <input type="file" accept="video/*" onChange={handleFile} disabled={isBusy} />
      </div>
      {error && <div className="tool-error">{error}</div>}
      {file && fileTooLarge && (
        <div className="tool-error">
          This file is {formatBytes(file.size)} - larger files are more likely to run out of
          browser memory or take a very long time. Consider trimming it first if conversion fails.
        </div>
      )}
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
                <video src={previewUrl} controls style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
              )}
            </div>
            {resultUrl && (
              <div className="tool-panel">
                <label>
                  {selectedMeta.label} result
                  {resultSize !== null && <small style={{ marginLeft: 8, fontWeight: 400 }}>({formatBytes(resultSize)})</small>}
                </label>
                {outputFormat === 'gif' ? (
                  <img src={resultUrl} alt="Converted GIF result" style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
                ) : (
                  /* eslint-disable-next-line jsx-a11y/media-has-caption */
                  <video src={resultUrl} controls style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
                )}
                <button onClick={handleDownload}>Download {selectedMeta.label}</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
