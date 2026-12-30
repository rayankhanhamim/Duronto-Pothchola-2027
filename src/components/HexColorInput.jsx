import { useState, useEffect } from 'react';
import { isValidHex } from '../lib/timeUtils';

export default function HexColorInput({ label, value, onChange, helpText }) {
  const [text, setText] = useState(value || '#111827');

  useEffect(() => {
    setText(value || '#111827');
  }, [value]);

  const handleTextChange = (e) => {
    let v = e.target.value.trim();
    if (v && !v.startsWith('#')) v = `#${v}`;
    setText(v);
    if (isValidHex(v)) {
      onChange(v.toUpperCase());
    }
  };

  const handlePickerChange = (e) => {
    const v = e.target.value.toUpperCase();
    setText(v);
    onChange(v);
  };

  const valid = isValidHex(text);

  return (
    <div>
      {label && (
        <label className="block text-xs font-medium text-neutral-600 mb-1.5">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <div className="relative w-10 h-10 rounded-lg border border-neutral-200 overflow-hidden shrink-0 shadow-sm">
          <input
            type="color"
            value={isValidHex(value) ? value : '#111827'}
            onChange={handlePickerChange}
            className="absolute -inset-2 w-14 h-14 cursor-pointer border-0 p-0 bg-transparent"
            aria-label={label || 'Pick color'}
          />
        </div>
        <input
          type="text"
          value={text}
          onChange={handleTextChange}
          placeholder="#2563EB"
          maxLength={7}
          className={`w-full rounded-lg border px-3 py-2 text-sm font-mono uppercase tracking-wider outline-none transition ${
            valid
              ? 'border-neutral-200 focus:border-neutral-900 bg-white'
              : 'border-red-400 bg-red-50/40'
          }`}
        />
      </div>
      {!valid && (
        <p className="text-[11px] text-red-600 mt-1">
          Enter a valid 6-digit hex code (e.g., #2563EB)
        </p>
      )}
      {valid && helpText && (
        <p className="text-[11px] text-neutral-500 mt-1">{helpText}</p>
      )}
    </div>
  );
}
