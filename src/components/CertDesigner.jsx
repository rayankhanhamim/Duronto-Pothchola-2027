import { useState, useRef, useEffect } from 'react';
import { Upload, Save, RotateCcw, Move, Eye } from 'lucide-react';
import HexColorInput from './HexColorInput';
import {
  DEFAULT_FIELDS_CONFIG,
  FONT_OPTIONS,
  mergeFieldsConfig,
  renderCertificateToCanvas,
} from '../lib/certificateCanvas';
import { formatElapsedTime } from '../lib/timeUtils';

const FIELD_META = [
  { key: 'full_name', label: 'Runner Name' },
  { key: 'bib_number', label: 'BIB Number' },
  { key: 'finish_time', label: 'Finish Time (min)' },
];

export default function CertDesigner({ settings, onUploadBackground, onSave, brandColor }) {
  const [backgroundUrl, setBackgroundUrl] = useState(settings?.background_url || '');
  const [timeFormat, setTimeFormat] = useState(settings?.time_format || 'mm:ss_min');
  const [allowNameSave, setAllowNameSave] = useState(Boolean(settings?.allow_name_save));
  const [fields, setFields] = useState(() => mergeFieldsConfig(settings?.fields_config));
  const [selectedKey, setSelectedKey] = useState('full_name');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [sampleName, setSampleName] = useState('Rahim Uddin');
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

  const handlePointerDown = (e, key) => {
    e.preventDefault();
    setSelectedKey(key);
    draggingRef.current = key;
    stageRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const key = draggingRef.current;
    if (!key || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.min(98, Math.max(2, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.min(98, Math.max(2, ((e.clientY - rect.top) / rect.height) * 100));
    updateField(key, {
      xPct: Math.round(xPct * 10) / 10,
      yPct: Math.round(yPct * 10) / 10,
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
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
        setStatusMsg('Background uploaded. Click "Save Layout" to apply everywhere.');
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
      setStatusMsg('Certificate layout saved successfully.');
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
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-rule p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-rule bg-paper hover:bg-mint-wash text-xs font-semibold uppercase tracking-wider text-ink cursor-pointer transition">
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : backgroundUrl ? 'Replace Canva Image' : 'Upload Canva PNG/JPG'}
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
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-rule bg-white hover:bg-paper text-xs font-semibold uppercase tracking-wider text-ink transition"
          >
            <Eye className="w-3.5 h-3.5" />
            High-Res Preview
          </button>

          <button
            type="button"
            onClick={() => setFields(mergeFieldsConfig(DEFAULT_FIELDS_CONFIG))}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase text-muted hover:text-ink hover:bg-paper transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-white text-xs font-semibold uppercase tracking-wider transition disabled:opacity-50"
          style={{ backgroundColor: brandColor || '#0E473A' }}
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Layout'}
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 bg-mint-wash border border-forest/20 text-xs font-medium text-forest">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 border border-rule bg-white">
        {/* Interactive Drag-and-Drop Stage */}
        <div className="lg:col-span-8 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-rule bg-paper">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5" />
              Drag any label onto your Canva template
            </p>
            <span className="text-[11px] font-mono tabular text-muted">
              {selectedKey}: X {activeField.xPct}% · Y {activeField.yPct}%
            </span>
          </div>

          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full overflow-hidden border border-rule bg-white select-none touch-none"
          >
            {backgroundUrl ? (
              <img
                src={backgroundUrl}
                alt="Certificate template"
                className="w-full h-auto block pointer-events-none"
                draggable={false}
              />
            ) : (
              <div className="w-full aspect-[1.414/1] flex flex-col items-center justify-center bg-white border border-dashed border-rule text-center p-6">
                <p className="text-sm font-medium text-ink">
                  No Canva background uploaded yet
                </p>
                <p className="text-xs text-muted mt-1">
                  Upload a blank PNG/JPG exported from Canva — or drag labels on this A4 placeholder first.
                </p>
              </div>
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
                  className={`absolute cursor-move px-2 py-0.5 whitespace-nowrap ${
                    isSelected
                      ? 'ring-2 ring-forest bg-mint/25'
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
        <div className="lg:col-span-4 p-5 space-y-5 bg-white">
          <div>
            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted mb-2">
              Select Field
            </p>
            <div className="grid grid-cols-1 border-t border-l border-rule">
              {FIELD_META.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`text-left px-3 py-2.5 text-xs font-semibold uppercase tracking-wider border-r border-b border-rule transition ${
                    selectedKey === key
                      ? 'bg-forest text-white'
                      : 'bg-paper text-ink hover:bg-mint-wash'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-rule">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                Font Family
              </label>
              <select
                value={activeField.fontFamily}
                onChange={(e) => updateField(selectedKey, { fontFamily: e.target.value })}
                className="w-full border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-forest"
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
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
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
                  className="w-full mt-2 accent-forest"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                  Weight
                </label>
                <select
                  value={activeField.fontWeight}
                  onChange={(e) => updateField(selectedKey, { fontWeight: e.target.value })}
                  className="w-full border border-rule px-2.5 py-2 text-sm bg-white outline-none focus:border-forest"
                >
                  <option value="500">Medium</option>
                  <option value="600">SemiBold</option>
                  <option value="700">Bold</option>
                  <option value="800">ExtraBold</option>
                </select>
              </div>
            </div>

            <HexColorInput
              label="Text Color (Hex)"
              value={activeField.color}
              onChange={(hex) => updateField(selectedKey, { color: hex })}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                  Alignment
                </label>
                <select
                  value={activeField.align}
                  onChange={(e) => updateField(selectedKey, { align: e.target.value })}
                  className="w-full border border-rule px-2.5 py-2 text-sm bg-white outline-none focus:border-forest"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                  Prefix
                </label>
                <input
                  type="text"
                  value={activeField.prefix || ''}
                  onChange={(e) => updateField(selectedKey, { prefix: e.target.value })}
                  placeholder="BIB #"
                  className="w-full border border-rule px-2.5 py-2 text-sm outline-none focus:border-forest"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                  X Position (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={activeField.xPct}
                  onChange={(e) =>
                    updateField(selectedKey, { xPct: Number(e.target.value) })
                  }
                  className="w-full border border-rule px-2.5 py-1.5 text-sm font-mono tabular outline-none focus:border-forest"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                  Y Position (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={activeField.yPct}
                  onChange={(e) =>
                    updateField(selectedKey, { yPct: Number(e.target.value) })
                  }
                  className="w-full border border-rule px-2.5 py-1.5 text-sm font-mono tabular outline-none focus:border-forest"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-rule">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                Finish Time Format (Minutes)
              </label>
              <select
                value={timeFormat}
                onChange={(e) => setTimeFormat(e.target.value)}
                className="w-full border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-forest"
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
                className="mt-0.5 accent-forest"
              />
              <span className="text-xs text-muted leading-relaxed">
                Allow runners to <strong className="text-ink">save</strong> name spelling edits to database
                (when unchecked, edits apply only to their downloaded file).
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* High-Res Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
          <div className="bg-white border border-rule max-w-4xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-rule">
              <h3 className="font-display font-bold text-base text-ink">
                Exact Rendered Output Preview
              </h3>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="px-3 py-1.5 border border-rule bg-paper hover:bg-mint-wash text-xs font-mono uppercase"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                placeholder="Sample Name"
                className="border border-rule px-3 py-2 text-sm outline-none focus:border-forest"
              />
              <input
                type="text"
                value={sampleBib}
                onChange={(e) => setSampleBib(e.target.value)}
                placeholder="Sample BIB"
                className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
              />
              <input
                type="number"
                value={sampleSeconds}
                onChange={(e) => setSampleSeconds(e.target.value)}
                placeholder="Elapsed Seconds"
                className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
              />
            </div>

            <div className="border border-rule bg-paper">
              <canvas ref={previewCanvasRef} className="w-full h-auto block" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
