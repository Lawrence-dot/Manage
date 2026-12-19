// src/features/dashboard/components/ActivityCard.jsx
import { formatNaira } from '../../../lib/utils';

export function ActivityCard({ label, value, count, color, icon: Icon }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-center gap-2">
        <span
          className="h-8 w-8 rounded-full flex items-center justify-center"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon size={16} strokeWidth={2} />
        </span>
        <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-display tabular text-ink">{formatNaira(value)}</p>
      {count > 0 && (
        <p className="mt-1 text-xs text-muted">
          {count} item{count === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}