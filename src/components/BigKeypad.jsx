import { Delete, CornerDownLeft } from 'lucide-react';

export default function BigKeypad({
  value,
  onChange,
  onSubmit,
  accentColor = '#0E473A',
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
    <div className={`select-none ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      {/* Display screen */}
      <div className="bg-white border border-rule border-b-0 px-4 py-4 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          BIB
        </span>
        <span className="text-4xl font-bold tracking-[0.14em] font-mono tabular text-ink min-h-[2.5rem] flex items-center">
          {value || <span className="text-rule">0000</span>}
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={!value || disabled}
          className="text-xs font-medium text-muted hover:text-ink disabled:opacity-30 px-2 py-1 uppercase tracking-wider"
        >
          Clear
        </button>
      </div>

      {/* Hairline boxy keypad grid */}
      <div className="grid grid-cols-3 border-t border-l border-rule bg-white">
        {keys.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => append(digit)}
            disabled={disabled}
            className="h-16 border-r border-b border-rule bg-white text-2xl font-mono tabular font-semibold text-ink active:bg-mint-wash hover:bg-paper transition"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={backspace}
          disabled={disabled || !value}
          aria-label="Backspace"
          className="h-16 border-r border-b border-rule bg-paper text-ink flex items-center justify-center active:bg-rule transition disabled:opacity-40"
        >
          <Delete className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => append('0')}
          disabled={disabled}
          className="h-16 border-r border-b border-rule bg-white text-2xl font-mono tabular font-semibold text-ink active:bg-mint-wash hover:bg-paper transition"
        >
          0
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={disabled || !value.trim()}
          className="h-16 border-r border-b border-rule text-white font-semibold text-sm tracking-wider uppercase flex items-center justify-center gap-1.5 active:opacity-90 transition disabled:opacity-35"
          style={{ backgroundColor: accentColor }}
        >
          <CornerDownLeft className="w-4 h-4" />
          LOG
        </button>
      </div>
    </div>
  );
}
