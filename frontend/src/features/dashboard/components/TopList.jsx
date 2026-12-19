// src/features/dashboard/components/TopList.jsx
import { Link } from 'react-router-dom';
import { formatNaira } from '../../../lib/utils';

export function TopList({ title, subtitle, items, color, emptyText, linkTo, itemLink }) {
  const max = items[0]?.total || 1;

  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h2 className="font-display text-lg text-ink">{title}</h2>
          <p className="text-xs text-muted mt-0.5">{subtitle}</p>
        </div>
        <Link to={linkTo} className="text-xs text-accent hover:underline">View all</Link>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const canLink = item.id && item.id !== 'unknown';
            const inner = (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-sm text-ink truncate group-hover:text-accent transition-colors">
                    {item.name}
                  </p>
                  <span className="text-sm tabular font-medium text-ink shrink-0">
                    {formatNaira(item.total)}
                  </span>
                </div>
                <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${(item.total / max) * 100}%`, backgroundColor: color }}
                  />
                </div>
              </>
            );
            return canLink ? (
              <Link key={item.id} to={itemLink(item.id)} className="block group">
                {inner}
              </Link>
            ) : (
              <div key={item.id ?? item.name}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}