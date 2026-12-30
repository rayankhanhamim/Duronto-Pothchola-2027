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
  { key: 'full_name', label: 'Runner Name', sample: 'Rahim Uddin' },
  { key: 'bib_number', label: 'Bib Number', sample: '1024' },
  { key: 'finish_time', label: 'Finish Time (min)', sample: null },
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
  const [sampleSeconds, setSampleSeconds] = useState(1455); // 24:15 min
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
      setStatusMsg('Certificate layout saved successfully!');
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
    <div className="space-y-6">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-neutral-200 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-sm font-medium cursor-pointer transition">
            <Upload className="w-4 h-4" />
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
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-sm font-medium transition"
          >
            <Eye className="w-4 h-4" />
            High-Res Preview
          </button>

          <button
            type="button"
            onClick={() => setFields(mergeFieldsConfig(DEFAULT_FIELDS_CONFIG))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Positions
          </button>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold shadow-sm transition disabled:opacity-50"
          style={{ backgroundColor: brandColor || '#2563EB' }}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Layout'}
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-sm text-neutral-700">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Drag-and-Drop Stage */}
        <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-neutral-500 flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5" />
              Drag any label directly onto your Canva certificate design
            </p>
            <span className="text-[11px] font-mono text-neutral-400">
              {selectedKey}: X {activeField.xPct}% · Y {activeField.yPct}%
            </span>
          </div>

          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100 select-none touch-none"
          >
            {backgroundUrl ? (
              <img
                src={backgroundUrl}
                alt="Certificate template"
                className="w-full h-auto block pointer-events-none"
                draggable={false}
              />
            ) : (
              <div className="w-full aspect-[1.414/1] flex flex-col items-center justify-center bg-white border-2 border-dashed border-neutral-200 text-center p-6">
                <p className="text-sm font-medium text-neutral-600">
                  No Canva background uploaded yet
                </p>
                <p className="text-xs text-neutral-400 mt-1">
                  Upload a blank PNG/JPG exported from Canva — or drag labels on this A4 placeholder first.
                </p>
              </div>
            )}

            {/* Draggable labels */}
            {FIELD_META.map(({ key }) => {
              const cfg = fields[key];
              const isSelected = key === selectedKey;
              const transformX =
                cfg.align === 'left'
                  ? '0%'
                  : cfg.align === 'right'
                    ? '-100%'
                    : '-50%';
              // Scale preview size smoothly relative to container
              const previewPx = Math.max(10, Math.round((cfg.fontSize / 1600) * 760));

              return (
                <div
                  key={key}
                  onPointerDown={(e) => handlePointerDown(e, key)}
                  className={`absolute cursor-move px-2 py-0.5 rounded whitespace-nowrap transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-blue-500 ring-offset-1 bg-white/30'
                      : 'hover:ring-1 hover:ring-neutral-400'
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
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 space-y-5">
          {/* Field Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
              Select Field to Edit
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {FIELD_META.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`text-left px-3 py-2 rounded-xl text-sm font-medium border transition ${
                    selectedKey === key
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Field Controls */}
          <div className="space-y-3 pt-3 border-t border-neutral-100">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Font Family
              </label>
              <select
                value={activeField.fontFamily}
                onChange={(e) => updateField(selectedKey, { fontFamily: e.target.value })}
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white"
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
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Font Size ({activeField.fontSize})
                </label>
                <input
                  type="range"
                  min={14}
                  max={120}
                  value={activeField.fontSize}
                  onChange={(e) =>
                    updateField(selectedKey, { fontSize: Number(e.target.value) })
                  }
                  className="w-full mt-2"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Weight
                </label>
                <select
                  value={activeField.fontWeight}
                  onChange={(e) => updateField(selectedKey, { fontWeight: e.target.value })}
                  className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-sm bg-white"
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
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Alignment
                </label>
                <select
                  value={activeField.align}
                  onChange={(e) => updateField(selectedKey, { align: e.target.value })}
                  className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-sm bg-white"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Prefix (optional)
                </label>
                <input
                  type="text"
                  value={activeField.prefix || ''}
                  onChange={(e) => updateField(selectedKey, { prefix: e.target.value })}
                  placeholder="e.g. BIB #"
                  className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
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
                  className="w-full rounded-lg border border-neutral-200 px-2.5 py-1.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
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
                  className="w-full rounded-lg border border-neutral-200 px-2.5 py-1.5 text-sm font-mono"
                />
              </div>
            </div>
          </div>

          {/* Global Certificate Options */}
          <div className="space-y-3 pt-3 border-t border-neutral-100">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Finish Time Format (Elapsed Minutes)
              </label>
              <select
                value={timeFormat}
                onChange={(e) => setTimeFormat(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm bg-white"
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
                className="mt-0.5 rounded border-neutral-300"
              />
              <span className="text-xs text-neutral-600 leading-relaxed">
                Allow runners to <strong>save</strong> name spelling edits to database
                (when unchecked, edits only apply to their downloaded certificate).
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* High-Res Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base">Exact Rendered Output Preview</h3>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="px-3 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-sm font-medium"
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
                className="rounded-lg border border-neutral-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={sampleBib}
                onChange={(e) => setSampleBib(e.target.value)}
                placeholder="Sample Bib"
                className="rounded-lg border border-neutral-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                value={sampleSeconds}
                onChange={(e) => setSampleSeconds(e.target.value)}
                placeholder="Elapsed Seconds"
                className="rounded-lg border border-neutral-200 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div className="border border-neutral-200 rounded-xl overflow-hidden bg-neutral-50">
              <canvas ref={previewCanvasRef} className="w-full h-auto block" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
