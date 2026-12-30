import { Delete, CornerDownLeft } from 'lucide-react';

export default function BigKeypad({
  value,
  onChange,
  onSubmit,
  accentColor = '#2563EB',
  maxLength = 6,
  disabled = false,
}) {
  const append = (digit) => {
    if (disabled) return;
    if (value.length >= maxLength) return;
    onChange(`${value}${digit}`);
  };

  const backspace = () => {
    if (disabled) return;
    onChange(value.slice(0, -1));
  };

  const clear = () => {
    if (disabled) return;
    onChange('');
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="select-none space-y-2.5">
      {/* Display screen */}
      <div className="relative rounded-2xl bg-neutral-50 border-2 border-neutral-200 px-4 py-4 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-neutral-400">
          BIB
        </span>
        <span className="text-4xl font-bold tracking-[0.12em] font-mono text-neutral-900 min-h-[2.5rem] flex items-center">
          {value || <span className="text-neutral-300">0000</span>}
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={!value || disabled}
          className="text-xs font-medium text-neutral-400 hover:text-neutral-700 disabled:opacity-30 px-2 py-1"
        >
          Clear
        </button>
      </div>

      {/* Number pad */}
      <div className="grid grid-cols-3 gap-2">
        {keys.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => append(digit)}
            disabled={disabled}
            className="h-16 rounded-xl bg-white border border-neutral-200 text-2xl font-semibold text-neutral-900 active:scale-[0.97] active:bg-neutral-100 transition shadow-sm"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={backspace}
          disabled={disabled || !value}
          aria-label="Backspace"
          className="h-16 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-700 flex items-center justify-center active:scale-[0.97] active:bg-neutral-200 transition disabled:opacity-40"
        >
          <Delete className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={() => append('0')}
          disabled={disabled}
          className="h-16 rounded-xl bg-white border border-neutral-200 text-2xl font-semibold text-neutral-900 active:scale-[0.97] active:bg-neutral-100 transition shadow-sm"
        >
          0
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={disabled || !value.trim()}
          className="h-16 rounded-xl text-white font-semibold text-base flex items-center justify-center gap-1.5 active:scale-[0.97] transition disabled:opacity-40 shadow-sm"
          style={{ backgroundColor: accentColor }}
        >
          <CornerDownLeft className="w-5 h-5" />
          LOG
        </button>
      </div>
    </div>
  );
}
