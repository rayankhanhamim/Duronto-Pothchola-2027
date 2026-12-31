import { Delete } from 'lucide-react';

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
    <div className={`select-none space-y-2 ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      {/* BIB display */}
      <div className="bg-white border border-rule rounded-lg px-4 py-4 flex items-center justify-between">
        <span className="text-xs font-medium text-muted">Bib</span>
        <span className="text-4xl font-bold tracking-[0.1em] font-mono tabular text-ink min-h-[2.5rem] flex items-center">
          {value || <span className="text-rule">0000</span>}
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={!value || disabled}
          className="text-xs font-medium text-muted hover:text-ink disabled:opacity-30 px-2 py-1"
        >
          Clear
        </button>
      </div>

      {/* Tactile touch keypad */}
      <div className="grid grid-cols-3 gap-2">
        {keys.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => append(digit)}
            disabled={disabled}
            className="h-16 rounded-lg border border-rule bg-white text-2xl font-mono tabular font-semibold text-ink active:bg-paper transition"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={backspace}
          disabled={disabled || !value}
          aria-label="Backspace"
          className="h-16 rounded-lg border border-rule bg-paper text-ink flex items-center justify-center active:bg-rule transition disabled:opacity-40"
        >
          <Delete className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => append('0')}
          disabled={disabled}
          className="h-16 rounded-lg border border-rule bg-white text-2xl font-mono tabular font-semibold text-ink active:bg-paper transition"
        >
          0
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={disabled || !value.trim()}
          className="h-16 rounded-lg text-white font-semibold text-base active:opacity-90 transition disabled:opacity-35"
          style={{ backgroundColor: accentColor }}
        >
          Save
        </button>
      </div>
    </div>
  );
}
