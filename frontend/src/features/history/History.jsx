// src/features/history/History.jsx
import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight, ArrowUpRight, History as HistoryIcon, Download, Loader2, X,
} from 'lucide-react';
import {
  PageHeader, LoadingState, EmptyState, ErrorState, StatCard, SearchInput,
} from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { historyService } from '../../services/history';
import { formatNaira, formatDate, cn } from '../../lib/utils';

/* --------------------------- config --------------------------- */

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

const KIND_OPTIONS = [
  { key: 'all', label: 'All activities', kinds: null },
  { key: 'receivable-created', label: 'Customer credits', kinds: ['receivable-created'] },
  { key: 'receivable-payment', label: 'Customer payments', kinds: ['receivable-payment'] },
  { key: 'payable-created', label: 'Supplier credits', kinds: ['payable-created'] },
  { key: 'payable-payment', label: 'Supplier payments', kinds: ['payable-payment'] },
];

const SORT_OPTIONS = [
  { key: 'date_desc', label: 'Newest first' },
  { key: 'date_asc', label: 'Oldest first' },
];

const KIND_META = {
  'receivable-created': {
    label: 'Customer credit created',
    short: 'Credit given',
    icon: ArrowUpRight,
    iconClass: 'bg-[#7293A0]/10 text-[#7293A0]',
    badgeClass: 'bg-[#7293A0]/10 text-[#7293A0]',
    amountClass: 'text-ink',
    prefix: '',
  },
  'receivable-payment': {
    label: 'Customer payment received',
    short: 'Payment in',
    icon: ArrowDownRight,
    iconClass: 'bg-accent/10 text-accent',
    badgeClass: 'bg-success/10 text-success',
    amountClass: 'text-success',
    prefix: '+',
  },
  'payable-created': {
    label: 'Supplier credit recorded',
    short: 'Credit received',
    icon: ArrowDownRight,
    iconClass: 'bg-warning/10 text-warning',
    badgeClass: 'bg-warning/10 text-warning',
    amountClass: 'text-ink',
    prefix: '',
  },
  'payable-payment': {
    label: 'Supplier payment made',
    short: 'Supplier paid',
    icon: ArrowUpRight,
    iconClass: 'bg-accent/10 text-accent',
    badgeClass: 'bg-accent/10 text-accent',
    amountClass: 'text-ink',
    prefix: '',
  },
};

const DATE_PRESETS = [
  { key: 'today', label: 'Today', days: 0 },
  { key: 'last-7', label: 'Last 7 days', days: 7 },
  { key: 'last-30', label: 'Last 30 days', days: 30 },
  { key: 'this-month', label: 'This month', month: 'this' },
  { key: 'last-month', label: 'Last month', month: 'last' },
];

/** Computes { from, to } ISO strings for a preset. */
function presetRange(key) {
  const now = new Date();
  const endOfToday = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
    23, 59, 59, 999
  ));

  if (key === 'today') {
    const start = new Date(Date.UTC(
      now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0
    ));
    return { from: start.toISOString(), to: endOfToday.toISOString() };
  }
  if (key === 'this-month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    return { from: start.toISOString(), to: endOfToday.toISOString() };
  }
  if (key === 'last-month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    return { from: start.toISOString(), to: end.toISOString() };
  }
  const days = DATE_PRESETS.find((p) => p.key === key)?.days;
  if (days != null) {
    const start = new Date(endOfToday.getTime() - days * 86_400_000);
    return { from: start.toISOString(), to: endOfToday.toISOString() };
  }
  return { from: null, to: null };
}

/* --------------------------- component --------------------------- */

export function History() {
  const [kindKey, setKindKey] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState(ALL_TIME);
  const [activePreset, setActivePreset] = useState(null);
  const [sort, setSort] = useState('date_desc');
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');

  /* --- Debounce search input → search query param (350ms) --- */
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  /* --- Resolve active kinds --- */
  const kindOpt = KIND_OPTIONS.find((k) => k.key === kindKey) ?? KIND_OPTIONS[0];
  const activeKinds = kindOpt.kinds;

  /* --- Query --- */
  const query = useQuery({
    queryKey: ['history', {
      fromUtc: range.from, toUtc: range.to,
      kindKey, search, page, pageSize, sort,
    }],
    queryFn: () =>
      historyService.list({
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        kind: activeKinds,
        search: search || undefined,
        page,
        pageSize,
        sort,
      }),
    keepPreviousData: true,
  });

  const items = query.data?.items || [];
  const totalCount = query.data?.totalCount ?? 0;
  const summary = query.data?.summary || null;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const period = periodLabel(range);

  /* --- Summary values — always from backend summary, never client-reduced --- */
  const totalEvents = summary?.count ?? totalCount;
  const totalAmount = summary?.totalAmount ?? 0;
  const customerActivity =
    (summary?.byKind?.['receivable-created'] ?? 0) +
    (summary?.byKind?.['receivable-payment'] ?? 0);
  const supplierActivity =
    (summary?.byKind?.['payable-created'] ?? 0) +
    (summary?.byKind?.['payable-payment'] ?? 0);

  /* --- Filter helpers --- */
  const isFiltered = Boolean(range.from || range.to) || kindKey !== 'all' || Boolean(search);

  const handlePreset = (presetKey) => {
    if (activePreset === presetKey) {
      // Toggle off
      setActivePreset(null);
      setRange(ALL_TIME);
    } else {
      setActivePreset(presetKey);
      const r = presetRange(presetKey);
      setRange({ preset: 'custom', customFrom: '', customTo: '', from: r.from, to: r.to });
    }
    setPage(1);
  };

  const handleRangeChange = (r) => {
    setRange(r);
    setActivePreset(null);
    setPage(1);
  };

  const clearAll = () => {
    setKindKey('all');
    setSearchInput('');
    setSearch('');
    setRange(ALL_TIME);
    setActivePreset(null);
    setPage(1);
  };

  /* --- PDF export --- */
  const handleExportPdf = async () => {
    setIsExporting(true);
    setExportError('');
    setExportSuccess('');
    try {
      const { filename } = await historyService.exportPdf({
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        kind: activeKinds,
        search: search || undefined,
        sort,
      });
      setExportSuccess(`Downloaded ${filename}`);
      setTimeout(() => setExportSuccess(''), 4000);
    } catch (err) {
      setExportError(err.message || 'Could not export the PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Financial History"
        description="View and track all customer and supplier financial activities in one place."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangeFilter value={range} onChange={handleRangeChange} />
            <button
              onClick={handleExportPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-md border border-line bg-paper text-sm text-ink hover:bg-surface transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting
                ? <Loader2 size={14} className="animate-spin" />
                : <Download size={14} />}
              {isExporting ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
        }
      />

      {exportError && (
        <div role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {exportError}
        </div>
      )}
      {exportSuccess && (
        <div role="status" className="mb-4 rounded-md border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
          {exportSuccess}
        </div>
      )}

      {/* Summary cards — from backend summary (covers full filtered set, not just this page) */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard
          label="Total events"
          value={String(totalEvents)}
          hint={isFiltered ? `Matching filters · ${period}` : 'All activity'}
        />
        <StatCard
          label="Total transaction amount"
          value={formatNaira(totalAmount)}
          hint="Combined activity — not net cash flow"
        />
        <StatCard
          label="Customer activity"
          value={formatNaira(customerActivity)}
          tone="success"
          hint="Credits given + payments received"
        />
        <StatCard
          label="Supplier activity"
          value={formatNaira(supplierActivity)}
          tone="warning"
          hint="Credits received + payments made"
        />
      </div>

      {/* Filters row 1 — kind + sort */}
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <div className="flex gap-1 bg-surface-2 rounded-md p-1 flex-wrap">
          {KIND_OPTIONS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => { setKindKey(key); setPage(1); }}
              className={cn(
                'px-3 py-1.5 text-sm rounded min-h-[36px] transition-colors whitespace-nowrap',
                kindKey === key
                  ? 'bg-paper text-ink font-medium'
                  : 'text-muted hover:text-ink'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={sort}
          onChange={(e) => { setSort(e.target.value); setPage(1); }}
          className="h-10 px-3 rounded-md border border-line bg-paper text-sm text-ink focus-visible:outline-none focus-visible:border-accent"
          aria-label="Sort order"
        >
          {SORT_OPTIONS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </div>

      {/* Filters row 2 — date presets + search */}
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <div className="flex gap-1 flex-wrap">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => handlePreset(p.key)}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs border transition-colors',
                activePreset === p.key
                  ? 'border-accent bg-accent/5 text-ink'
                  : 'border-line bg-paper text-muted hover:text-ink hover:border-muted'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search by customer, supplier, or description…"
          className="flex-1"
        />
        {isFiltered && (
          <button
            onClick={clearAll}
            className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink self-start sm:self-center px-2"
          >
            <X size={14} /> Clear all filters
          </button>
        )}
      </div>

      {isFiltered && (
        <p className="mb-3 text-xs text-muted">
          Showing <strong className="text-ink">{totalCount}</strong> event{totalCount === 1 ? '' : 's'}
          {kindKey !== 'all' && <> · {kindOpt.label}</>}
          {search && <> · search “{search}”</>}
          {range.from && range.to && <> · {period}</>}
        </p>
      )}

      {/* Results */}
      {query.isLoading ? (
        <LoadingState label="Loading history…" />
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
              : 'Record a credit sale, credit purchase, or payment to see it in your history.'
          }
          action={
            isFiltered ? (
              <button onClick={clearAll} className="text-sm text-accent hover:underline">
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Date</th>
                  <th className="py-3 px-5 font-medium">Activity</th>
                  <th className="py-3 px-5 font-medium">Customer / Supplier</th>
                  <th className="py-3 px-5 font-medium">Description</th>
                  <th className="py-3 px-5 font-medium">Direction</th>
                  <th className="py-3 px-5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => {
                  const meta = KIND_META[e.kind] ?? KIND_META['receivable-created'];
                  const Icon = meta.icon;
                  const link =
                    e.direction === 'receivable' && e.counterpartyId
                      ? `/app/customers/${e.counterpartyId}`
                      : e.direction === 'payable' && e.counterpartyId
                        ? `/app/suppliers/${e.counterpartyId}`
                        : null;

                  return (
                    <tr key={e.id} className="border-b border-line last:border-0 hover:bg-surface/50 transition-colors">
                      <td className="py-3 px-5 text-xs text-muted whitespace-nowrap">
                        {e.occurredAtUtc ? formatDate(e.occurredAtUtc) : '—'}
                      </td>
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
                          <span className="text-sm text-ink">{meta.label}</span>
                        </div>
                      </td>
                      <td className="py-3 px-5">
                        {link ? (
                          <Link to={link} className="text-ink hover:text-accent font-medium">
                            {e.counterpartyName}
                          </Link>
                        ) : (
                          <span className="text-muted">{e.counterpartyName}</span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-muted text-xs max-w-[320px]">
                        <p className="truncate" title={e.description}>
                          {e.description || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-5">
                        <span className={cn(
                          'inline-flex items-center px-2 py-1 rounded text-xs font-medium',
                          e.direction === 'receivable'
                            ? 'bg-accent/10 text-accent'
                            : 'bg-warning/10 text-warning'
                        )}>
                          {e.direction === 'receivable' ? 'Receivable' : 'Payable'}
                        </span>
                      </td>
                      <td className={cn('py-3 px-5 text-right tabular font-medium', meta.amountClass)}>
                        {meta.prefix}{formatNaira(e.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-line bg-surface/30 flex-wrap">
            <p className="text-xs text-muted">
              Page <strong className="text-ink">{page}</strong> of{' '}
              <strong className="text-ink">{totalPages}</strong> ·{' '}
              {totalCount} total event{totalCount === 1 ? '' : 's'}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || query.isFetching}
                className="px-3 py-1.5 text-sm rounded-md border border-line bg-paper text-ink hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || query.isFetching}
                className="px-3 py-1.5 text-sm rounded-md border border-line bg-paper text-ink hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}