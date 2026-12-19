// src/features/dashboard/components/AttentionSection.jsx
import { Link } from 'react-router-dom';
import { ArrowDownRight } from 'lucide-react';
import { AttentionRow } from './AttentionRow';
import { formatNaira, formatDate } from '../../../lib/utils';

export function AttentionSection({ overdueItems, upcomingItems, recentPayments }) {
  return (
    <section className="mt-4 grid lg:grid-cols-2 gap-4">
      <div className="rounded-lg border border-line bg-white p-5">
        <h2 className="font-display text-lg text-ink mb-4">Needs attention</h2>
        {overdueItems.length === 0 && upcomingItems.length === 0 ? (
          <p className="text-sm text-muted">Nothing overdue or due this week.</p>
        ) : (
          <div className="space-y-2">
            {overdueItems.slice(0, 4).map((t, i) => (
              <AttentionRow key={t.id ?? i} item={t} tone="danger" />
            ))}
            {upcomingItems.slice(0, 4).map((t, i) => (
              <AttentionRow key={t.id ?? i} item={t} tone="warning" />
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-line bg-white p-5">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-lg text-ink">Recent payments</h2>
          <Link to="/app/debts" className="text-xs text-accent hover:underline">View all</Link>
        </div>
        {recentPayments.length === 0 ? (
          <p className="text-sm text-muted">No payments in this period.</p>
        ) : (
          <div className="divide-y divide-line">
            {recentPayments.map((r, i) => (
              <div key={r.id ?? i} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-ink truncate">
                    {r.counterpartyName ?? r.customerName ?? r.supplierName ?? r.description ?? 'Payment'}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {formatDate(r.date ?? r.paidAtUtc)}
                  </p>
                </div>
                <span className="text-sm tabular text-success shrink-0 flex items-center gap-1">
                  <ArrowDownRight size={14} />
                  {formatNaira(r.amount ?? 0)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}