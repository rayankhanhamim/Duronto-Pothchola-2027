import { useState, useEffect } from 'react';
import { isValidHex } from '../lib/timeUtils';

export default function HexColorInput({ label, value, onChange, helpText }) {
  const [text, setText] = useState(value || '#0E473A');

  useEffect(() => {
    setText(value || '#0E473A');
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
        <label className="block text-[11px] font-medium uppercase tracking-wider text-muted mb-1.5">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <div className="relative w-10 h-10 border border-rule overflow-hidden shrink-0">
          <input
            type="color"
            value={isValidHex(value) ? value : '#0E473A'}
            onChange={handlePickerChange}
            className="absolute -inset-2 w-14 h-14 cursor-pointer border-0 p-0 bg-transparent"
            aria-label={label || 'Pick color'}
          />
        </div>
        <input
          type="text"
          value={text}
          onChange={handleTextChange}
          placeholder="#0E473A"
          maxLength={7}
          className={`w-full border px-3 py-2 text-sm font-mono tabular uppercase tracking-wider outline-none transition ${
            valid
              ? 'border-rule focus:border-forest bg-white text-ink'
              : 'border-signal bg-red-50/40 text-signal'
          }`}
        />
      </div>
      {!valid && (
        <p className="text-[11px] text-signal mt-1">
          Enter a valid 6-digit hex code (e.g., #0E473A)
        </p>
      )}
      {valid && helpText && (
        <p className="text-[11px] text-muted mt-1">{helpText}</p>
      )}
    </div>
  );
}
