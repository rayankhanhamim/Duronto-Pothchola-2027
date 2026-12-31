import { useState, useRef, useEffect } from 'react';
import { Upload, Save, RotateCcw, Eye, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import HexColorInput from './HexColorInput';
import {
  DEFAULT_FIELDS_CONFIG,
  FONT_OPTIONS,
  mergeFieldsConfig,
  renderCertificateToCanvas,
} from '../lib/certificateCanvas';
import { formatElapsedTime } from '../lib/timeUtils';

const FIELD_META = [
  { key: 'full_name', label: 'Runner name' },
  { key: 'bib_number', label: 'Bib number' },
  { key: 'finish_time', label: 'Finish time' },
];

export default function CertDesigner({ settings, onUploadBackground, onSave, brandColor }) {
  const [backgroundUrl, setBackgroundUrl] = useState(settings?.background_url || '');
  const [timeFormat, setTimeFormat] = useState(settings?.time_format || 'mm:ss_min');
  const [allowNameSave, setAllowNameSave] = useState(Boolean(settings?.allow_name_save));
  const [fields, setFields] = useState(() => mergeFieldsConfig(settings?.fields_config));
  const [selectedKey, setSelectedKey] = useState('full_name');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [sampleName, setSampleName] = useState('Sample Runner');
  const [sampleBib, setSampleBib] = useState('1024');
  const [sampleSeconds, setSampleSeconds] = useState(1455);
  const [statusMsg, setStatusMsg] = useState('');

  const stageRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const draggingRef = useRef(null);

  useEffect(() => {
    setBackgroundUrl(settings?.background_url || '');
    setTimeFormat(settings?.time_format || 'mm:ss_min');
    setAllowNameSave(Boolean(settings?.allow_name_save));
    setFields(mergeFieldsConfig(settings?.fields_config));
  }, [settings]);

  useEffect(() => {
    if (!showPreviewModal || !previewCanvasRef.current) return;
    renderCertificateToCanvas(previewCanvasRef.current, {
      backgroundUrl,
      fieldsConfig: fields,
      timeFormat,
      data: {
        fullName: sampleName,
        bibNumber: sampleBib,
        elapsedSeconds: Number(sampleSeconds) || 0,
      },
    });
  }, [showPreviewModal, backgroundUrl, fields, timeFormat, sampleName, sampleBib, sampleSeconds]);

  const updateField = (key, patch) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const nudge = (dx, dy) => {
    const cur = fields[selectedKey];
    updateField(selectedKey, {
      xPct: Math.min(98, Math.max(2, Math.round((Number(cur.xPct) + dx) * 10) / 10)),
      yPct: Math.min(98, Math.max(2, Math.round((Number(cur.yPct) + dy) * 10) / 10)),
    });
  };

  const handlePointerDown = (e, key) => {
    e.preventDefault();
    setSelectedKey(key);
    draggingRef.current = key;
    setIsDragging(true);
    stageRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const key = draggingRef.current;
    if (!key || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    let xPct = Math.min(98, Math.max(2, ((e.clientX - rect.left) / rect.width) * 100));
    let yPct = Math.min(98, Math.max(2, ((e.clientY - rect.top) / rect.height) * 100));
    // Gentle snap to center horizontally
    if (Math.abs(xPct - 50) < 1.2) xPct = 50;
    updateField(key, {
      xPct: Math.round(xPct * 10) / 10,
      yPct: Math.round(yPct * 10) / 10,
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
    setIsDragging(false);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg('');
    try {
      const url = await onUploadBackground(file);
      if (url) {
        setBackgroundUrl(url);
        setStatusMsg('Template uploaded. Click Save layout to publish.');
      }
    } catch (err) {
      setStatusMsg(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      await onSave({
        background_url: backgroundUrl || null,
        time_format: timeFormat,
        allow_name_save: allowNameSave,
        fields_config: fields,
      });
      setStatusMsg('Layout saved.');
    } catch (err) {
      setStatusMsg(`Save failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const activeField = fields[selectedKey];
  const getDisplayText = (key) => {
    const cfg = fields[key];
    const base =
      key === 'full_name'
        ? sampleName
        : key === 'bib_number'
          ? sampleBib
          : formatElapsedTime(sampleSeconds, timeFormat);
    return `${cfg.prefix || ''}${base}`;
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-rule rounded-lg p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-rule bg-paper hover:bg-rule/40 text-sm font-medium text-ink cursor-pointer transition">
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : backgroundUrl ? 'Replace template' : 'Upload Canva PNG/JPG'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>

          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-rule bg-white hover:bg-paper text-sm font-medium text-ink transition"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>

          <button
            type="button"
            onClick={() => setFields(mergeFieldsConfig(DEFAULT_FIELDS_CONFIG))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs text-muted hover:text-ink hover:bg-paper transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-md text-white text-sm font-semibold transition disabled:opacity-50"
          style={{ backgroundColor: brandColor || '#0E473A' }}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save layout'}
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-mint-wash border border-forest/20 text-sm text-forest">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Drag-and-Drop Stage */}
        <div className="lg:col-span-8 bg-white border border-rule rounded-lg p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs text-muted">
              Drag any label onto your Canva image. Snaps gently to horizontal center.
            </p>
            <span className="text-xs font-mono tabular text-muted">
              X {activeField.xPct}% · Y {activeField.yPct}%
            </span>
          </div>

          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full overflow-hidden rounded-md border border-rule bg-paper select-none touch-none"
          >
            {backgroundUrl ? (
              <img
                src={backgroundUrl}
                alt="Certificate template"
                className="w-full h-auto block pointer-events-none"
                draggable={false}
              />
            ) : (
              <div className="w-full aspect-[1.414/1] flex flex-col items-center justify-center bg-white text-center p-6">
                <p className="text-sm font-medium text-ink">No template uploaded yet</p>
                <p className="text-xs text-muted mt-1">
                  Upload a blank PNG or JPG exported from Canva.
                </p>
              </div>
            )}

            {/* Center snap guides shown while dragging */}
            {isDragging && (
              <>
                <div
                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 border-l border-dashed border-ink/40"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 border-t border-dashed border-ink/25"
                  aria-hidden="true"
                />
              </>
            )}

            {FIELD_META.map(({ key }) => {
              const cfg = fields[key];
              const isSelected = key === selectedKey;
              const transformX =
                cfg.align === 'left'
                  ? '0%'
                  : cfg.align === 'right'
                    ? '-100%'
                    : '-50%';
              const previewPx = Math.max(10, Math.round((cfg.fontSize / 1600) * 760));

              return (
                <div
                  key={key}
                  onPointerDown={(e) => handlePointerDown(e, key)}
                  className={`absolute cursor-move px-2 py-0.5 rounded whitespace-nowrap ${
                    isSelected
                      ? 'ring-2 ring-ink/70 bg-white/40'
                      : 'hover:ring-1 hover:ring-muted'
                  }`}
                  style={{
                    left: `${cfg.xPct}%`,
                    top: `${cfg.yPct}%`,
                    transform: `translate(${transformX}, -50%)`,
                    fontFamily: `"${cfg.fontFamily}", sans-serif`,
                    fontWeight: cfg.fontWeight,
                    fontSize: `clamp(10px, ${cfg.fontSize / 16}vw, ${previewPx + 6}px)`,
                    color: cfg.color,
                    textAlign: cfg.align,
                  }}
                >
                  {getDisplayText(key)}
                </div>
              );
            })}
          </div>
        </div>

        {/* Properties Sidebar */}
        <div className="lg:col-span-4 bg-white border border-rule rounded-lg p-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-muted mb-2">Field</p>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-paper border border-rule">
              {FIELD_META.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`px-2 py-1.5 rounded-md text-xs font-medium transition ${
                    selectedKey === key
                      ? 'bg-white text-ink shadow-sm border border-rule'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-rule">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Font</label>
              <select
                value={activeField.fontFamily}
                onChange={(e) => updateField(selectedKey, { fontFamily: e.target.value })}
                className="w-full rounded-md border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Size ({activeField.fontSize})
                </label>
                <input
                  type="range"
                  min={14}
                  max={120}
                  value={activeField.fontSize}
                  onChange={(e) =>
                    updateField(selectedKey, { fontSize: Number(e.target.value) })
                  }
                  className="w-full mt-2 accent-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">Weight</label>
                <select
                  value={activeField.fontWeight}
                  onChange={(e) => updateField(selectedKey, { fontWeight: e.target.value })}
                  className="w-full rounded-md border border-rule px-2.5 py-2 text-sm bg-white outline-none focus:border-ink"
                >
                  <option value="500">Medium</option>
                  <option value="600">SemiBold</option>
                  <option value="700">Bold</option>
                  <option value="800">ExtraBold</option>
                </select>
              </div>
            </div>

            <HexColorInput
              label="Text color"
              value={activeField.color}
              onChange={(hex) => updateField(selectedKey, { color: hex })}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Alignment</label>
                <select
                  value={activeField.align}
                  onChange={(e) => updateField(selectedKey, { align: e.target.value })}
                  className="w-full rounded-md border border-rule px-2.5 py-2 text-sm bg-white outline-none focus:border-ink"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">Prefix</label>
                <input
                  type="text"
                  value={activeField.prefix || ''}
                  onChange={(e) => updateField(selectedKey, { prefix: e.target.value })}
                  placeholder="BIB #"
                  className="w-full rounded-md border border-rule px-2.5 py-2 text-sm outline-none focus:border-ink"
                />
              </div>
            </div>

            {/* Position & nudge arrows */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted">Position (%)</label>
                <button
                  type="button"
                  onClick={() => updateField(selectedKey, { xPct: 50 })}
                  className="text-xs text-muted hover:text-ink underline underline-offset-2"
                >
                  Center X
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={activeField.xPct}
                  onChange={(e) =>
                    updateField(selectedKey, { xPct: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-rule px-2.5 py-1.5 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={activeField.yPct}
                  onChange={(e) =>
                    updateField(selectedKey, { yPct: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-rule px-2.5 py-1.5 text-sm font-mono tabular outline-none focus:border-ink"
                />
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => nudge(-1, 0)}
                  className="h-8 rounded-md border border-rule bg-paper hover:bg-rule/40 flex items-center justify-center"
                  title="Move left 1%"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => nudge(1, 0)}
                  className="h-8 rounded-md border border-rule bg-paper hover:bg-rule/40 flex items-center justify-center"
                  title="Move right 1%"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => nudge(0, -1)}
                  className="h-8 rounded-md border border-rule bg-paper hover:bg-rule/40 flex items-center justify-center"
                  title="Move up 1%"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => nudge(0, 1)}
                  className="h-8 rounded-md border border-rule bg-paper hover:bg-rule/40 flex items-center justify-center"
                  title="Move down 1%"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-rule">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Finish time format
              </label>
              <select
                value={timeFormat}
                onChange={(e) => setTimeFormat(e.target.value)}
                className="w-full rounded-md border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
              >
                <option value="mm:ss_min">24:15 min</option>
                <option value="mm:ss">24:15</option>
                <option value="words">24 min 15 sec</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={allowNameSave}
                onChange={(e) => setAllowNameSave(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-xs text-muted leading-relaxed">
                Let runners save name spelling edits back to the runner list.
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div className="bg-white border border-rule rounded-xl max-w-4xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-rule">
              <h3 className="font-display font-bold text-base text-ink">Preview</h3>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="px-3 py-1.5 rounded-md border border-rule bg-paper hover:bg-rule/40 text-xs font-medium"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                placeholder="Name"
                className="rounded-md border border-rule px-3 py-2 text-sm outline-none focus:border-ink"
              />
              <input
                type="text"
                value={sampleBib}
                onChange={(e) => setSampleBib(e.target.value)}
                placeholder="Bib"
                className="rounded-md border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
              />
              <input
                type="number"
                value={sampleSeconds}
                onChange={(e) => setSampleSeconds(e.target.value)}
                placeholder="Seconds"
                className="rounded-md border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
              />
            </div>

            <div className="border border-rule rounded-md overflow-hidden bg-paper">
              <canvas ref={previewCanvasRef} className="w-full h-auto block" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
