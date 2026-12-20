// src/features/debts/Debts.jsx
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader, LoadingState, StatCard, EmptyState } from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { RecordPaymentModal } from '../transactions/RecordPaymentModal';
import { debtTransactionsService } from '../../services/debtTransactions';
import { formatNaira, formatDate, cn } from '../../lib/utils';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

const STATUS_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'partial', label: 'Partial' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'paid', label: 'Paid' },
];

const DATE_FIELDS = [
  { key: 'activity', label: 'Last activity' },
  { key: 'created', label: 'Created date' },
  { key: 'due', label: 'Due date' },
];

const SORTS = [
  { key: 'dueDate', label: 'Due date' },
  { key: 'amount', label: 'Amount' },
  { key: 'remaining', label: 'Remaining' },
  { key: 'createdAt', label: 'Created' },
];

export function Debts() {
  const [tab, setTab] = useState('receivable'); // receivable | payable
  const [range, setRange] = useState(ALL_TIME);
  const [dateField, setDateField] = useState('activity');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('dueDate');
  const [payingTxn, setPayingTxn] = useState(null);
  const queryClient = useQueryClient();

  const isFiltered = Boolean(range.from || range.to);

  const query = useQuery({
    queryKey: ['debts', tab, { from: range.from, to: range.to, dateField, status, sort, isFiltered }],
    queryFn: () => {
      const params = {
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        dateField: isFiltered ? dateField : undefined,
        status: status !== 'all' ? status : undefined,
        sort,
        pageSize: 100,
      };
      return tab === 'receivable'
        ? debtTransactionsService.receivablesWithSummary(params)
        : debtTransactionsService.payablesWithSummary(params);
    },
  });

  const rows = query.data?.items || [];
  const summary = query.data?.summary || null;
  const period = periodLabel(range);
  const isReceivable = tab === 'receivable';

  const clearFilters = () => {
    setRange(ALL_TIME);
    setStatus('all');
    setDateField('activity');
  };

  const hasActiveFilters = isFiltered || status !== 'all';

  const outstandingTotal =
    summary?.totalRemainingAmount ??
    rows.reduce((s, t) => s + (t.remaining ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Debt management"
        description="What customers owe you and what you owe suppliers."
        actions={<DateRangeFilter value={range} onChange={setRange} />}
      />

      {/* Tabs */}
      <div className="flex gap-1 bg-surface-2 rounded-md p-1 mb-4 w-fit">
        {[
          { key: 'receivable', label: 'Customers owe me' },
          { key: 'payable', label: 'I owe suppliers' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'px-4 py-2 text-sm rounded min-h-[44px] transition-colors',
              tab === t.key ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Summary cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard
          label={isReceivable ? 'Total outstanding' : 'Total you owe'}
          value={formatNaira(outstandingTotal)}
          hint={isReceivable ? 'Customers owe you' : 'Owed to suppliers'}
        />
        <StatCard
          label={isFiltered ? `Paid · ${period}` : 'Paid'}
          value={formatNaira(
            isFiltered
              ? summary?.paidInPeriodAmount ?? rows.reduce((s, t) => s + (t.paidAmount ?? 0), 0)
              : summary?.totalPaidAmount ?? rows.reduce((s, t) => s + (t.paidAmount ?? 0), 0)
          )}
          tone="success"
          hint={isFiltered ? 'Payments in period' : 'All-time payments'}
        />
        <StatCard
          label="Open items"
          value={String(summary?.openCount ?? rows.filter((t) => (t.remaining ?? 0) > 0).length)}
          hint={isFiltered ? `Active in ${period}` : undefined}
        />
        <StatCard
          label="Overdue"
          value={formatNaira(
            summary?.overdueAmount ??
            rows.filter((t) => t.daysOverdue != null && t.daysOverdue > 0)
              .reduce((s, t) => s + (t.remaining ?? 0), 0)
          )}
          tone="danger"
          hint={
            summary?.overdueCount != null
              ? `${summary.overdueCount} item${summary.overdueCount === 1 ? '' : 's'}`
              : undefined
          }
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        {/* Status pills */}
        <div className="flex gap-1 bg-surface-2 rounded-md p-1">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setStatus(s.key)}
              className={cn(
                'px-3 py-1.5 text-sm rounded min-h-[36px] transition-colors',
                status === s.key
                  ? 'bg-paper text-ink font-medium'
                  : 'text-muted hover:text-ink'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Date field — only meaningful when filtered */}
        {isFiltered && (
          <select
            value={dateField}
            onChange={(e) => setDateField(e.target.value)}
            className="h-10 px-3 rounded-md border border-line bg-paper text-sm text-ink focus-visible:outline-none focus-visible:border-accent"
            aria-label="Date field"
          >
            {DATE_FIELDS.map((d) => (
              <option key={d.key} value={d.key}>{d.label}</option>
            ))}
          </select>
        )}

        {/* Sort */}
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 px-3 rounded-md border border-line bg-paper text-sm text-ink focus-visible:outline-none focus-visible:border-accent"
          aria-label="Sort"
        >
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>

        {hasActiveFilters && (
          <button onClick={clearFilters} className="text-xs text-accent hover:underline ml-auto">
            Clear filters
          </button>
        )}
      </div>

      {isFiltered && (
        <p className="text-xs text-muted mb-3">
          Filtering by <strong className="text-ink">{period}</strong> ({DATE_FIELDS.find((d) => d.key === dateField)?.label.toLowerCase()}).
        </p>
      )}

      {/* Table */}
      {query.isLoading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No debts match your filters' : 'No outstanding debts'}
          description={
            hasActiveFilters
              ? 'Try a wider date range or clear the filters.'
              : isReceivable
                ? 'Nothing owed by customers right now.'
                : 'Nothing owed to suppliers right now.'
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-paper p-5">
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted border-b border-line">
                  <th className="py-2 pr-4 font-medium">Description</th>
                  <th className="py-2 pr-4 font-medium">
                    {isReceivable ? 'Customer' : 'Supplier'}
                  </th>
                  <th className="py-2 pr-4 font-medium text-right">Amount</th>
                  <th className="py-2 pr-4 font-medium text-right">Paid</th>
                  <th className="py-2 pr-4 font-medium text-right">Remaining</th>
                  <th className="py-2 pr-4 font-medium">Due</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const name = t.counterpartyName ?? (isReceivable ? t.customerName : t.supplierName) ?? '—';
                  const partyId = t.counterpartyId ?? (isReceivable ? t.customerId : t.supplierId);
                  const link = isReceivable
                    ? `/app/customers/${partyId}`
                    : `/app/suppliers/${partyId}`;
                  const remaining = t.remaining ?? 0;
                  const paid = t.paidAmount ?? 0;
                  const overdue = (t.daysOverdue ?? 0) > 0;
                  const fullyPaid = remaining <= 0;
                  const partial = paid > 0 && remaining > 0;

                  return (
                    <tr key={t.id} className="border-b border-line last:border-0 hover:bg-surface/30">
                      <td className="py-3 pr-4">
                        <p className="text-ink">{t.description || '—'}</p>
                        <p className="text-xs text-muted">{formatDate(t.date)}</p>
                      </td>
                      <td className="py-3 pr-4">
                        {partyId ? (
                          <Link to={link} className="text-accent hover:underline">{name}</Link>
                        ) : (
                          <span className="text-muted">{name}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right tabular">{formatNaira(t.amount)}</td>
                      <td className="py-3 pr-4 text-right tabular text-muted">{formatNaira(paid)}</td>
                      <td className="py-3 pr-4 text-right tabular font-medium">{formatNaira(remaining)}</td>
                      <td className="py-3 pr-4 text-xs text-muted">
                        {t.dueDate ? formatDate(t.dueDate) : '—'}
                      </td>
                      <td className="py-3 pr-4">
                        {fullyPaid ? (
                          <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium text-success bg-success/10">
                            Paid
                          </span>
                        ) : overdue ? (
                          <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium text-danger bg-danger/10">
                            {t.daysOverdue}d overdue
                          </span>
                        ) : partial ? (
                          <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium text-warning bg-warning/10">
                            Partial
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium text-muted bg-surface-2">
                            Open
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {!fullyPaid && (
                          <button
                            onClick={() => setPayingTxn(t)}
                            className="text-xs text-accent hover:underline"
                          >
                            Record payment
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RecordPaymentModal
        open={!!payingTxn}
        onClose={() => setPayingTxn(null)}
        transaction={payingTxn}
        onSuccess={() => queryClient.invalidateQueries()}
      />
    </>
  );
}