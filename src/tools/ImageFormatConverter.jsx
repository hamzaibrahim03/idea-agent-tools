import { useRef, useState } from 'react';

const OUTPUT_FORMATS = [
  { value: 'image/png', label: 'PNG', ext: 'png', lossy: false },
  { value: 'image/jpeg', label: 'JPEG', ext: 'jpg', lossy: true },
  { value: 'image/webp', label: 'WebP', ext: 'webp', lossy: true }
];

export default function ImageFormatConverter() {
  const [file, setFile] = useState(null);
  const [imageSrc, setImageSrc] = useState(null);
  const [originalDims, setOriginalDims] = useState(null);
  const [outputFormat, setOutputFormat] = useState('image/png');
  const [quality, setQuality] = useState(0.92);
  const [resultUrl, setResultUrl] = useState(null);
  const [resultSize, setResultSize] = useState(null);
  const [error, setError] = useState('');
  const [converting, setConverting] = useState(false);
  const canvasRef = useRef(null);
  const imgElRef = useRef(null);

  function handleFile(e) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setError('');
    setResultUrl(null);
    setResultSize(null);
    setFile(picked);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        imgElRef.current = img;
        setOriginalDims({ w: img.width, h: img.height });
        setImageSrc(reader.result);
      };
      img.onerror = () => setError('Could not load that file as an image. Try a different file - some formats (like HEIC or TIFF) are not decodable by the browser itself.');
      img.src = reader.result;
    };
    reader.onerror = () => setError('Could not read that file.');
    reader.readAsDataURL(picked);
  }

  function handleConvert() {
    if (!imgElRef.current) return;
    setConverting(true);
    setError('');
    const canvas = canvasRef.current;
    const { width: w, height: h } = imgElRef.current;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    // JPEG has no alpha channel - flatten onto white so transparent pixels
    // don't turn black, which is what a plain drawImage would produce.
    if (outputFormat === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(imgElRef.current, 0, 0, w, h);
    const formatMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);
    canvas.toBlob(
      (blob) => {
        setConverting(false);
        if (!blob) {
          setError(`Your browser could not produce a ${formatMeta.label} file. WebP output in particular is not supported by every browser.`);
          return;
        }
        if (resultUrl) URL.revokeObjectURL(resultUrl);
        setResultUrl(URL.createObjectURL(blob));
        setResultSize(blob.size);
      },
      outputFormat,
      formatMeta.lossy ? quality : undefined
    );
  }

  function handleDownload() {
    if (!resultUrl) return;
    const formatMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);
    const baseName = (file?.name || 'image').replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = resultUrl;
    a.download = `${baseName}.${formatMeta.ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  const selectedMeta = OUTPUT_FORMATS.find((f) => f.value === outputFormat);

  return (
    <div className="tool-page">
      <h1>Image Format Converter</h1>
      <p className="tool-description">
        Convert an image between PNG, JPEG, and WebP using the browser's real Canvas API - no
        upload, no server, nothing leaves your device. Works with any image format your browser
        can already display (PNG, JPEG, WebP, GIF, BMP, SVG). Formats the browser itself can't
        decode (like HEIC or TIFF) can't be converted here, since there's no server to do that
        decoding for you.
      </p>
      <div className="tool-controls">
        <input type="file" accept="image/*" onChange={handleFile} />
      </div>
      {error && <div className="tool-error">{error}</div>}
      {imageSrc && originalDims && (
        <>
          <div className="tool-controls">
            <label>
              Convert to:
              <select value={outputFormat} onChange={(e) => setOutputFormat(e.target.value)}>
                {OUTPUT_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </label>
            {selectedMeta?.lossy && (
              <label>
                Quality: {Math.round(quality * 100)}%
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.01"
                  value={quality}
                  onChange={(e) => setQuality(parseFloat(e.target.value))}
                />
              </label>
            )}
            <button onClick={handleConvert} disabled={converting}>
              {converting ? 'Converting...' : `Convert to ${selectedMeta.label}`}
            </button>
          </div>
          <p className="tool-placeholder">
            Original: {originalDims.w} x {originalDims.h}px ({file?.type || 'unknown type'})
          </p>
          <div className="tool-grid">
            <div className="tool-panel">
              <label>Original</label>
              <img src={imageSrc} alt="Original upload" style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
            </div>
            {resultUrl && (
              <div className="tool-panel">
                <label>
                  {selectedMeta.label} result
                  {resultSize !== null && <small style={{ marginLeft: 8, fontWeight: 400 }}>({formatBytes(resultSize)})</small>}
                </label>
                <img src={resultUrl} alt="Converted result" style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
                <button onClick={handleDownload}>Download {selectedMeta.label}</button>
              </div>
            )}
          </div>
        </>
      )}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
