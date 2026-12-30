import { jsPDF } from 'jspdf';
import { formatElapsedTime } from './timeUtils';

export const DEFAULT_FIELDS_CONFIG = {
  full_name: {
    xPct: 50,
    yPct: 44,
    fontSize: 56,
    fontFamily: 'Montserrat',
    fontWeight: '700',
    color: '#111827',
    align: 'center',
    prefix: '',
  },
  bib_number: {
    xPct: 32,
    yPct: 63,
    fontSize: 32,
    fontFamily: 'Montserrat',
    fontWeight: '600',
    color: '#374151',
    align: 'center',
    prefix: 'BIB #',
  },
  finish_time: {
    xPct: 68,
    yPct: 63,
    fontSize: 32,
    fontFamily: 'Montserrat',
    fontWeight: '700',
    color: '#2563EB',
    align: 'center',
    prefix: '',
  },
};

export const FONT_OPTIONS = [
  { label: 'Montserrat (Modern)', value: 'Montserrat' },
  { label: 'Poppins (Clean)', value: 'Poppins' },
  { label: 'Inter (Minimal)', value: 'Inter' },
  { label: 'Playfair Display (Classic)', value: 'Playfair Display' },
  { label: 'Georgia (Serif)', value: 'Georgia' },
];

export function mergeFieldsConfig(raw) {
  return {
    full_name: { ...DEFAULT_FIELDS_CONFIG.full_name, ...(raw?.full_name || {}) },
    bib_number: { ...DEFAULT_FIELDS_CONFIG.bib_number, ...(raw?.bib_number || {}) },
    finish_time: { ...DEFAULT_FIELDS_CONFIG.finish_time, ...(raw?.finish_time || {}) },
  };
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Draws the runner's certificate onto an HTML5 Canvas using percentage coordinates.
 * Font size scales proportionally to a 1600px reference width so it looks identical
 * across any Canva export resolution (portrait, landscape, A4, Instagram, etc.).
 */
export async function renderCertificateToCanvas(
  canvas,
  { backgroundUrl, fieldsConfig, timeFormat, data }
) {
  const ctx = canvas.getContext('2d');
  const fields = mergeFieldsConfig(fieldsConfig);

  let width = 1600;
  let height = 1131; // A4 landscape fallback

  if (backgroundUrl) {
    try {
      const img = await loadImage(backgroundUrl);
      width = img.naturalWidth || 1600;
      height = img.naturalHeight || 1131;
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
    } catch {
      drawFallbackBackground(ctx, canvas, width, height);
    }
  } else {
    drawFallbackBackground(ctx, canvas, width, height);
  }

  // Ensure web fonts are ready before drawing
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness issues
    }
  }

  const scale = width / 1600;

  const drawField = (key, rawText) => {
    const cfg = fields[key];
    if (!cfg) return;
    const text = `${cfg.prefix || ''}${rawText}`;
    const px = Math.max(10, Math.round((Number(cfg.fontSize) || 36) * scale));
    const family = cfg.fontFamily || 'Montserrat';
    const weight = cfg.fontWeight || '600';

    ctx.save();
    ctx.font = `${weight} ${px}px "${family}", sans-serif`;
    ctx.fillStyle = cfg.color || '#111827';
    ctx.textAlign = cfg.align || 'center';
    ctx.textBaseline = 'middle';

    const x = (Number(cfg.xPct) / 100) * width;
    const y = (Number(cfg.yPct) / 100) * height;
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  drawField('full_name', data.fullName || 'Runner Name');
  drawField('bib_number', data.bibNumber || '101');
  drawField(
    'finish_time',
    typeof data.elapsedSeconds === 'number'
      ? formatElapsedTime(data.elapsedSeconds, timeFormat)
      : data.finishTimeLabel || '24:15 min'
  );
}

function drawFallbackBackground(ctx, canvas, width, height) {
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 16;
  ctx.strokeRect(40, 40, width - 80, height - 80);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(64, 64, width - 128, height - 128);

  ctx.fillStyle = '#6B7280';
  ctx.font = '600 28px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CERTIFICATE OF COMPLETION', width / 2, 180);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '400 20px "Inter", sans-serif';
  ctx.fillText(
    'Upload your blank Canva certificate design in Admin -> Certificate Designer',
    width / 2,
    height - 110
  );
}

export function downloadCanvasAsPng(canvas, filename) {
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadCanvasAsPdf(canvas, filename) {
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const w = canvas.width;
  const h = canvas.height;
  const orientation = w >= h ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [w, h],
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, w, h);
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
