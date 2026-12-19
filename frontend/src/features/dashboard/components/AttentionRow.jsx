// src/features/dashboard/components/AttentionRow.jsx
import { formatNaira, daysUntil, cn } from '../../../lib/utils';

export function AttentionRow({ item, tone }) {
  const name = item.counterpartyName ?? item.customerName ?? item.supplierName ?? '—';
  const amount = item.remainingAmount ?? item.remaining ?? item.amount ?? 0;
  const due = item.dueDateUtc ?? item.dueDate;
  const days = due ? daysUntil(due) : null;
  const label =
    days === null ? ''
    : days < 0 ? `${Math.abs(days)}d overdue`
    : days === 0 ? 'Due today'
    : `Due in ${days}d`;

  return (
    <div className="p-2 -mx-1 rounded-md hover:bg-surface transition-colors">
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <p className="text-sm text-ink truncate">{name}</p>
          {label && (
            <p className={cn('text-xs', tone === 'danger' ? 'text-danger' : 'text-warning')}>
              {label}
            </p>
          )}
        </div>
        <span className="text-sm tabular text-ink shrink-0">{formatNaira(amount)}</span>
      </div>
    </div>
  );
}