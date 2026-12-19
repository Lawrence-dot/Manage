// src/features/dashboard/DateRangeFilter.jsx
import { useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { cn, formatDate } from '../../lib/utils';

const PRESETS = [
  { key: 'last-7', label: 'Last 7 days', days: 7 },
  { key: 'last-30', label: 'Last 30 days', days: 30 },
  { key: 'last-90', label: 'Last 90 days', days: 90 },
  { key: 'this-year', label: 'This year', days: null },
  { key: 'all-time', label: 'All time', days: null },
];

export function computeRange(presetKey, customFrom, customTo) {
  const now = new Date();
  const toDate = new Date(
    Date.UTC(
      now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
      now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()
    )
  );

  if (presetKey === 'all-time') return { from: null, to: null };

  if (presetKey === 'this-year') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    return { from: start.toISOString(), to: toDate.toISOString() };
  }

  if (presetKey === 'custom') {
    return {
      from: customFrom ? new Date(`${customFrom}T00:00:00Z`).toISOString() : null,
      to: customTo ? new Date(`${customTo}T23:59:59Z`).toISOString() : null,
    };
  }

  const preset = PRESETS.find((p) => p.key === presetKey);
  if (preset?.days) {
    const from = new Date(toDate.getTime() - preset.days * 86_400_000);
    return { from: from.toISOString(), to: toDate.toISOString() };
  }
  return { from: null, to: null };
}

export function initDateRange() {
  const range = computeRange('last-30');
  return { preset: 'last-30', customFrom: '', customTo: '', ...range };
}

export function periodLabel(range) {
  switch (range.preset) {
    case 'last-7': return 'Last 7 days';
    case 'last-30': return 'Last 30 days';
    case 'last-90': return 'Last 90 days';
    case 'this-year': return 'This year';
    case 'all-time': return 'All time';
    case 'custom':
      if (range.from && range.to) return `${formatDate(range.from)} – ${formatDate(range.to)}`;
      return 'Custom range';
    default: return '';
  }
}

export function DateRangeFilter({ value, onChange }) {
  const [open, setOpen] = useState(false);

  const handlePreset = (key) => {
    onChange({ ...value, preset: key, ...computeRange(key, value.customFrom, value.customTo) });
    setOpen(false);
  };

  const handleCustomFrom = (e) => {
    const customFrom = e.target.value;
    onChange({ ...value, preset: 'custom', customFrom, ...computeRange('custom', customFrom, value.customTo) });
  };

  const handleCustomTo = (e) => {
    const customTo = e.target.value;
    onChange({ ...value, preset: 'custom', customTo, ...computeRange('custom', value.customFrom, customTo) });
  };

  const activePreset = PRESETS.find((p) => p.key === value.preset);
  const buttonLabel = activePreset?.label ?? (
    value.preset === 'custom' && value.customFrom && value.customTo
      ? `${value.customFrom} → ${value.customTo}`
      : 'Custom'
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 h-11 px-4 rounded-md border border-line bg-white text-sm text-ink hover:bg-surface transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Calendar size={16} className="text-muted" />
        <span>{buttonLabel}</span>
        <ChevronDown size={14} className="text-muted" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            className="absolute right-0 top-full mt-1 z-40 w-72 bg-white border border-line rounded-md shadow-lg p-3"
            role="menu"
          >
            <div className="space-y-1">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => handlePreset(p.key)}
                  className={cn(
                    'w-full text-left px-3 py-2 text-sm rounded-md transition-colors',
                    value.preset === p.key
                      ? 'bg-surface-2 text-ink font-medium'
                      : 'text-muted hover:text-ink hover:bg-surface'
                  )}
                  role="menuitem"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-line">
              <p className="text-xs font-medium text-muted mb-2">Custom range</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="dr-from" className="text-xs text-muted block mb-1">From</label>
                  <input
                    id="dr-from"
                    type="date"
                    value={value.customFrom}
                    onChange={handleCustomFrom}
                    max={value.customTo || undefined}
                    className="w-full h-9 px-2 text-sm rounded border border-line bg-white text-ink focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
                  />
                </div>
                <div>
                  <label htmlFor="dr-to" className="text-xs text-muted block mb-1">To</label>
                  <input
                    id="dr-to"
                    type="date"
                    value={value.customTo}
                    onChange={handleCustomTo}
                    min={value.customFrom || undefined}
                    className="w-full h-9 px-2 text-sm rounded border border-line bg-white text-ink focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}