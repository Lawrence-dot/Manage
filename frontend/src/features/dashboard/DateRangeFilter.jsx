// src/features/dashboard/DateRangeFilter.jsx
import { useState, useEffect } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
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

export function initDateRange(presetKey = 'last-30') {
  const range = computeRange(presetKey);
  return { preset: presetKey, customFrom: '', customTo: '', ...range };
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

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 h-11 px-4 rounded-md border border-line bg-white text-sm text-ink hover:bg-surface transition-colors max-w-[220px]"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Calendar size={16} className="text-muted shrink-0" />
        <span className="truncate">{buttonLabel}</span>
        <ChevronDown size={14} className="text-muted shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Select date range"
        >
          <div
            className={cn(
              'bg-white shadow-xl w-full sm:max-w-md',
              'rounded-t-lg sm:rounded-lg',
              'max-h-[85vh] overflow-y-auto',
              'p-4 sm:p-5'
            )}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header — visible only on mobile for affordance */}
            <div className="flex items-center justify-between mb-3 sm:hidden">
              <p className="font-display text-lg text-ink">Date range</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 -m-2 text-muted hover:text-ink rounded"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Preset pills — wrap on mobile */}
            <div className="flex flex-wrap gap-2 mb-4">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => handlePreset(p.key)}
                  className={cn(
                    'px-3 py-2 text-sm rounded-md border transition-colors min-h-[44px]',
                    value.preset === p.key
                      ? 'border-accent bg-accent/5 text-ink font-medium'
                      : 'border-line bg-white text-muted hover:text-ink hover:border-muted'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Divider */}
            <div className="border-t border-line pt-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted mb-3">
                Custom range
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dr-from" className="text-xs text-muted block mb-1.5">
                    From
                  </label>
                  <input
                    id="dr-from"
                    type="date"
                    value={value.customFrom}
                    onChange={handleCustomFrom}
                    max={value.customTo || undefined}
                    className="w-full h-11 px-3 text-sm rounded-md border border-line bg-white text-ink focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
                  />
                </div>
                <div>
                  <label htmlFor="dr-to" className="text-xs text-muted block mb-1.5">
                    To
                  </label>
                  <input
                    id="dr-to"
                    type="date"
                    value={value.customTo}
                    onChange={handleCustomTo}
                    min={value.customFrom || undefined}
                    className="w-full h-11 px-3 text-sm rounded-md border border-line bg-white text-ink focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
                  />
                </div>
              </div>
            </div>

            {/* Footer action */}
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-md text-sm font-medium bg-accent text-white hover:bg-accent-hover transition-colors min-h-[44px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}