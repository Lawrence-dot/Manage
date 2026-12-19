// src/features/history/History.jsx
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight, ArrowUpRight, History as HistoryIcon,
  Download, Search,
} from 'lucide-react';
import {
  PageHeader, LoadingState, EmptyState, ErrorState, StatCard, SearchInput,
} from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { historyService } from '../../services/history';
import { formatNaira, formatDate, cn } from '../../lib/utils';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

const KIND_OPTIONS = [
  {
    key: 'all',
    label: 'All activity',
    short: 'All',
    icon: HistoryIcon,
    tone: null,
    queryValue: undefined,
  },
  {
    key: 'receivable-created',
    label: 'Credit given to customers',
    short: 'Credit given',
    icon: ArrowUpRight,
    tone: 'blue',
    queryValue: 'receivable-created',
  },
  {
    key: 'receivable-payment',
    label: 'Payments received',
    short: 'Payments in',
    icon: ArrowDownRight,
    tone: 'mint',
    queryValue: 'receivable-payment',
  },
  {
    key: 'payable-created',
    label: 'Credit received from suppliers',
    short: 'Credit received',
    icon: ArrowDownRight,
    tone: 'warning',
    queryValue: 'payable-created',
  },
  {
    key: 'payable-payment',
    label: 'Payments to suppliers',
    short: 'Supplier paid',
    icon: ArrowUpRight,
    tone: 'accent',
    queryValue: 'payable-payment',
  },
];

const KIND_META = {
  'receivable-created': {
    label: 'Credit given',
    fullLabel: 'Credit given to customer',
    icon: ArrowUpRight,
    iconClass: 'bg-[#7293A0]/10 text-[#7293A0]',
    amountClass: 'text-ink',
    prefix: '+',
  },
  'receivable-payment': {
    label: 'Payment in',
    fullLabel: 'Payment received from customer',
    icon: ArrowDownRight,
    iconClass: 'bg-accent/10 text-accent',
    amountClass: 'text-success',
    prefix: '+',
  },
  'payable-created': {
    label: 'Credit received',
    fullLabel: 'Credit received from supplier',
    icon: ArrowDownRight,
    iconClass: 'bg-warning/10 text-warning',
    amountClass: 'text-ink',
    prefix: '+',
  },
  'payable-payment': {
    label: 'Supplier paid',
    fullLabel: 'Payment made to supplier',
    icon: ArrowUpRight,
    iconClass: 'bg-accent/10 text-accent',
    amountClass: 'text-ink',
    prefix: '−',
  },
  unknown: {
    label: 'Activity',
    fullLabel: 'Activity',
    icon: HistoryIcon,
    iconClass: 'bg-surface-2 text-muted',
    amountClass: 'text-ink',
    prefix: '',
  },
};

export function History() {
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState(ALL_TIME);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const isFiltered = Boolean(range.from || range.to) || kind !== 'all' || search;

  const query = useQuery({
    queryKey: ['history', { kind, search, from: range.from, to: range.to, page }],
    queryFn: () => {
      const kindOpt = KIND_OPTIONS.find((k) => k.key === kind);
      return historyService.list({
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        kind: kindOpt?.queryValue,
        search: search || undefined,
        page,
        pageSize,
        sort: 'date_desc',
      });
    },
    keepPreviousData: true,
  });

  const items = query.data?.items || [];
  const totalCount = query.data?.totalCount ?? items.length;
  const summary = query.data?.summary || null;
  const period = periodLabel(range);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Fallback summary from visible items when backend doesn't send one
  const computedSummary = useMemo(() => {
    if (summary) return summary;
    const byKind = {
      'receivable-created': 0,
      'receivable-payment': 0,
      'payable-created': 0,
      'payable-payment': 0,
    };
    let total = 0;
    items.forEach((e) => {
      if (byKind[e.kind] !== undefined) byKind[e.kind] += e.amount;
      total += e.amount;
    });
    return {
      totalAmount: total,
      byKind,
      count: items.length,
    };
  }, [summary, items]);

  const clearAll = () => {
    setKind('all');
    setSearch('');
    setRange(ALL_TIME);
    setPage(1);
  };

  const kindOpt = KIND_OPTIONS.find((k) => k.key === kind);
  const activeKindLabel = kindOpt?.short ?? 'All';

  return (
    <>
      <PageHeader
        title="History"
        description="Every credit and payment across customers and suppliers."
        actions={
          <DateRangeFilter value={range} onChange={(r) => { setRange(r); setPage(1); }} />
        }
      />

      {/* Summary cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard
          label={kind === 'receivable-created' ? `Credit given · ${period}` : 'Credit given'}
          value={formatNaira(
            computedSummary.byKind?.['receivable-created'] ??
            items.filter((e) => e.kind === 'receivable-created').reduce((s, e) => s + e.amount, 0)
          )}
          hint={isFiltered ? period : 'All-time'}
        />
        <StatCard
          label={kind === 'receivable-payment' ? `Payments in · ${period}` : 'Payments received'}
          value={formatNaira(
            computedSummary.byKind?.['receivable-payment'] ??
            items.filter((e) => e.kind === 'receivable-payment').reduce((s, e) => s + e.amount, 0)
          )}
          tone="success"
          hint={isFiltered ? period : 'All-time'}
        />
        <StatCard
          label={kind === 'payable-created' ? `Credit received · ${period}` : 'Credit received'}
          value={formatNaira(
            computedSummary.byKind?.['payable-created'] ??
            items.filter((e) => e.kind === 'payable-created').reduce((s, e) => s + e.amount, 0)
          )}
          hint={isFiltered ? period : 'All-time'}
        />
        <StatCard
          label={kind === 'payable-payment' ? `Supplier paid · ${period}` : 'Supplier payments'}
          value={formatNaira(
            computedSummary.byKind?.['payable-payment'] ??
            items.filter((e) => e.kind === 'payable-payment').reduce((s, e) => s + e.amount, 0)
          )}
          hint={isFiltered ? period : 'All-time'}
        />
      </div>

      {/* Kind filter — segmented pills */}
      <div className="mb-4 flex flex-wrap gap-2 items-center">
        <div className="flex gap-1 bg-surface-2 rounded-md p-1 flex-wrap">
          {KIND_OPTIONS.map(({ key, short, icon: Icon }) => (
            <button
              key={key}
              onClick={() => { setKind(key); setPage(1); }}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded min-h-[36px] transition-colors',
                kind === key
                  ? 'bg-paper text-ink font-medium'
                  : 'text-muted hover:text-ink'
              )}
            >
              <Icon size={14} />
              {short}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="mb-4 flex flex-col sm:flex-row gap-3">
        <SearchInput
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Search by name or description…"
          className="flex-1"
        />
        {isFiltered && (
          <button
            onClick={clearAll}
            className="text-xs text-accent hover:underline self-start sm:self-center px-3"
          >
            Clear all filters
          </button>
        )}
      </div>

      {isFiltered && (
        <p className="mb-3 text-xs text-muted">
          Showing <strong className="text-ink">{totalCount}</strong> event{totalCount === 1 ? '' : 's'}
          {kind !== 'all' && <> · filtered by <strong className="text-ink">{activeKindLabel}</strong></>}
          {isFiltered && range.from && <> · <strong className="text-ink">{period}</strong></>}
        </p>
      )}

      {/* Results */}
      {query.isLoading ? (
        <LoadingState />
      ) : query.error ? (
        <ErrorState
          description={query.error.message}
          onRetry={() => query.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title={isFiltered ? 'No activity matches your filters' : 'No activity yet'}
          description={
            isFiltered
              ? 'Try a wider date range, a different activity type, or clear your search.'
              : 'Record a credit sale or purchase to see it in your history.'
          }
          action={
            isFiltered ? (
              <button
                onClick={clearAll}
                className="text-sm text-accent hover:underline"
              >
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Activity</th>
                  <th className="py-3 px-5 font-medium">Counterparty</th>
                  <th className="py-3 px-5 font-medium">Description</th>
                  <th className="py-3 px-5 font-medium text-right">Amount</th>
                  <th className="py-3 px-5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e, i) => {
                  const meta = KIND_META[e.kind] ?? KIND_META.unknown;
                  const Icon = meta.icon;
                  const link =
                    e.kind.startsWith('receivable')
                      ? `/app/customers/${e.counterpartyId}`
                      : e.kind.startsWith('payable')
                        ? `/app/suppliers/${e.counterpartyId}`
                        : null;

                  return (
                    <tr key={e.id ?? i} className="border-b border-line last:border-0 hover:bg-surface/50">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'h-8 w-8 rounded-full flex items-center justify-center shrink-0',
                              meta.iconClass
                            )}
                            aria-hidden
                          >
                            <Icon size={14} strokeWidth={2} />
                          </span>
                          <span className="text-xs font-medium text-ink">
                            {meta.label}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-5">
                        {link && e.counterpartyId ? (
                          <Link to={link} className="text-ink hover:text-accent font-medium">
                            {e.counterpartyName}
                          </Link>
                        ) : (
                          <span className="text-muted">{e.counterpartyName}</span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-muted text-xs">
                        {e.description || '—'}
                      </td>
                      <td className={cn('py-3 px-5 text-right tabular font-medium', meta.amountClass)}>
                        {meta.prefix}{formatNaira(e.amount)}
                      </td>
                      <td className="py-3 px-5 text-xs text-muted whitespace-nowrap">
                        {e.date ? formatDate(e.date) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-line bg-surface/30">
              <p className="text-xs text-muted">
                Page <strong className="text-ink">{page}</strong> of{' '}
                <strong className="text-ink">{totalPages}</strong> ·{' '}
                {totalCount} total event{totalCount === 1 ? '' : 's'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="px-3 py-1.5 text-sm rounded-md border border-line bg-white text-ink hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-3 py-1.5 text-sm rounded-md border border-line bg-white text-ink hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}