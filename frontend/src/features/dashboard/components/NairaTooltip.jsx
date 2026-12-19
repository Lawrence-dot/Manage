// src/features/dashboard/components/NairaTooltip.jsx
import { formatNaira } from '../../../lib/utils';

export function NairaTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-line rounded-md shadow-lg p-3 text-xs">
      {label && <p className="font-medium text-ink mb-2">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-muted">{entry.name}</span>
          </span>
          <span className="tabular font-medium text-ink">
            {formatNaira(entry.value ?? 0)}
          </span>
        </p>
      ))}
    </div>
  );
}