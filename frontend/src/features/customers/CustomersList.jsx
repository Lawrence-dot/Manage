// src/features/customers/CustomersList.jsx
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Users } from 'lucide-react';
import { PageHeader, Button, LoadingState, EmptyState, SearchInput } from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { customersService } from '../../services/customers';
import { transactionsService } from '../../services/transactions';
import { repaymentsService } from '../../services/repayments';
import { formatNaira, formatDate, cn } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

/**
 * Date filter behaviour:
 *  - "All time" (default): no filtering. Outstanding = current balance,
 *    Total credit / Total paid = all-time figures.
 *  - Any other preset or custom range: only customers with activity in the
 *    range are shown. Outstanding stays as the current balance (semantically
 *    it cannot be period-scoped); Credit given and Paid become period-scoped.
 *
 * The Customers API may or may not yet support the new params
 * (fromUtc, toUtc, profileType, onlyWithActivityInPeriod) and response
 * fields (currentOutstanding, creditGivenInPeriod, paidInPeriod). This
 * component detects which shape the backend returned and either uses the
 * computed values directly or falls back to aggregating client-side.
 */
export function CustomersList() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | permanent | one-time
  const [range, setRange] = useState(ALL_TIME);
  const [open, setOpen] = useState(false);

  const isFiltered = Boolean(range.from || range.to);
  const profileTypeParam =
    filter === 'all' ? undefined : filter === 'one-time' ? 'oneTime' : 'permanent';

  /* --- Customer query (sends all new params; ignored if backend doesn't support) --- */

  const customersQ = useQuery({
    queryKey: ['customers', { search, profileTypeParam, from: range.from, to: range.to, isFiltered }],
    queryFn: () =>
      customersService.list({
        search: search || undefined,
        profileType: profileTypeParam,
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        onlyWithActivityInPeriod: isFiltered,
        pageSize: 100,
      }),
  });

  const items = customersQ.data || [];
  const hasBackendAggregates =
    items.length > 0 && items[0].currentOutstanding !== undefined;

  /* --- Fallback queries (only when backend didn't aggregate) --- */

  const needsFallback = !customersQ.isLoading && !hasBackendAggregates;

  const txnsQ = useQuery({
    queryKey: ['transactions-enriched'],
    queryFn: () => transactionsService.listWithRepayments(),
    enabled: needsFallback,
  });

  const paymentsQ = useQuery({
    queryKey: ['payments-all-fallback'],
    queryFn: () => repaymentsService.list(),
    enabled: needsFallback && isFiltered,
  });

  /* --- Date range helper --- */

  const inRange = (dateStr) => {
    if (!dateStr) return false;
    const t = new Date(dateStr).getTime();
    if (Number.isNaN(t)) return false;
    if (range.from && t < new Date(range.from).getTime()) return false;
    if (range.to && t > new Date(range.to).getTime()) return false;
    return true;
  };

  /* --- Build display rows --- */

  const rows = useMemo(() => {
    if (items.length === 0) return [];

    // Path 1 — backend returned aggregates. Use them directly.
    if (hasBackendAggregates) {
      return items.map((c) => ({
        ...c,
        outstanding: c.currentOutstanding ?? 0,
        totalCredit: c.creditGivenInPeriod ?? 0,
        totalPaid: c.paidInPeriod ?? 0,
      }));
    }

    // Path 2 — fallback: aggregate client-side from transactions + payments.
    const txns = txnsQ.data || [];
    const payments = paymentsQ.data || [];

    const perCustomer = {};
    items.forEach((c) => {
      perCustomer[c.id] = { currentOutstanding: 0, creditGiven: 0, paid: 0 };
    });

    const txnToCustomer = {};

    txns.forEach((t) => {
      if (t.kind !== 'customer-credit' || !t.customerId) return;
      const agg = perCustomer[t.customerId];
      if (!agg) return;

      txnToCustomer[t.id] = t.customerId;

      // Outstanding is always the current balance — never period-scoped.
      agg.currentOutstanding += Math.max(0, t.remaining ?? 0);

      const dateInRange = !isFiltered || (t.date && inRange(t.date));

      if (dateInRange) {
        agg.creditGiven += t.amount ?? 0;
      }

      if (!isFiltered) {
        // No filter — totalPaid is the sum of per-transaction paidAmount (all-time)
        agg.paid += t.paidAmount ?? 0;
      }
    });

    if (isFiltered) {
      // Period-scoped paid comes from individual payment records
      payments.forEach((p) => {
        const custId = txnToCustomer[p.transactionId];
        if (!custId) return;
        const agg = perCustomer[custId];
        if (!agg) return;
        if (p.date && inRange(p.date)) {
          agg.paid += p.amount ?? 0;
        }
      });
    }

    let out = items.map((c) => {
      const agg = perCustomer[c.id] || { currentOutstanding: 0, creditGiven: 0, paid: 0 };
      return {
        ...c,
        outstanding: agg.currentOutstanding,
        totalCredit: agg.creditGiven,
        totalPaid: agg.paid,
        hasActivity: agg.creditGiven > 0 || agg.paid > 0,
      };
    });

    if (isFiltered) {
      out = out.filter((r) => r.hasActivity);
    }

    return out;
  }, [items, hasBackendAggregates, txnsQ.data, paymentsQ.data, isFiltered, range]);

  /* --- Shared handlers --- */

  const clearAllFilters = () => {
    setSearch('');
    setFilter('all');
    setRange(ALL_TIME);
  };

  const isLoading = customersQ.isLoading;
  const period = periodLabel(range);
  const hasActiveFilters = Boolean(search) || filter !== 'all' || isFiltered;

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone who buys from you on credit."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangeFilter value={range} onChange={setRange} />
            <Button onClick={() => setOpen(true)}>
              <Plus size={16} /> Record credit sale
            </Button>
          </div>
        }
      />

      {/* Filters row */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search customers…"
          className="flex-1"
        />
        <div className="flex gap-1 bg-surface-2 rounded-md p-1">
          {['all', 'permanent', 'one-time'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                'px-3 py-1.5 text-sm rounded capitalize min-h-[44px]',
                filter === f ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink'
              )}
            >
              {f === 'one-time' ? 'One-time' : f}
            </button>
          ))}
        </div>
      </div>

      {/* Period indicator */}
      {isFiltered && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>
            Showing customers with activity in{' '}
            <strong className="text-ink">{period}</strong>. Outstanding is the
            current balance; Credit given and Paid reflect the selected period.
          </span>
          <button
            onClick={() => setRange(ALL_TIME)}
            className="text-accent hover:underline"
          >
            Clear date filter
          </button>
        </div>
      )}

      {/* Table or empty state */}
      {isLoading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasActiveFilters ? 'No customers match your filters' : 'No customers yet'}
          description={
            hasActiveFilters
              ? 'Try a wider date range, a different search, or clear the filters.'
              : 'Record your first credit sale and LManage will track the balance for you.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={clearAllFilters}>
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => setOpen(true)}>Record a credit sale</Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Customer</th>
                  <th className="py-3 px-5 font-medium">Type</th>
                  <th
                    className="py-3 px-5 font-medium text-right"
                    title="Current balance owed — not period-scoped"
                  >
                    Outstanding
                  </th>
                  <th
                    className="py-3 px-5 font-medium text-right"
                    title={isFiltered ? `Credit given in ${period}` : 'All-time credit given'}
                  >
                    Credit given{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                  <th
                    className="py-3 px-5 font-medium text-right"
                    title={isFiltered ? `Paid in ${period}` : 'All-time paid'}
                  >
                    Paid{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                  <th className="py-3 px-5 font-medium text-right">Credit limit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-line last:border-0 hover:bg-surface/50 transition-colors"
                  >
                    <td className="py-3 px-5">
                      <Link
                        to={`/app/customers/${c.id}`}
                        className="text-ink hover:text-accent font-medium"
                      >
                        {c.name}
                      </Link>
                      {c.phone && (
                        <p className="text-xs text-muted">{c.phone}</p>
                      )}
                    </td>
                    <td className="py-3 px-5 text-muted capitalize">{c.type}</td>
                    <td className="py-3 px-5 text-right tabular font-medium">
                      {formatNaira(c.outstanding)}
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">
                      {formatNaira(c.totalCredit)}
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">
                      {formatNaira(c.totalPaid)}
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">
                      {c.creditLimit ? formatNaira(c.creditLimit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TransactionModal
        open={open}
        onClose={() => setOpen(false)}
        kind="customer-credit"
      />
    </>
  );
}