// src/features/suppliers/SuppliersList.jsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Truck } from 'lucide-react';
import { PageHeader, Button, LoadingState, EmptyState, SearchInput, StatCard } from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { suppliersService } from '../../services/suppliers';
import { formatNaira, formatDate, cn } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

export function SuppliersList() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [range, setRange] = useState(ALL_TIME);
  const [open, setOpen] = useState(false);

  const isFiltered = Boolean(range.from || range.to);
  const profileTypeParam =
    filter === 'all' ? undefined : filter === 'one-time' ? 'oneTime' : 'permanent';

  const { data, isLoading } = useQuery({
    queryKey: ['suppliers-with-summary', { search, profileTypeParam, from: range.from, to: range.to, isFiltered }],
    queryFn: () =>
      suppliersService.listWithSummary({
        search: search || undefined,
        profileType: profileTypeParam,
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        onlyWithActivityInPeriod: isFiltered,
        pageSize: 100,
      }),
  });

  const rows = data?.items || [];
  const summary = data?.summary || null;
  const period = periodLabel(range);
  const hasActiveFilters = Boolean(search) || filter !== 'all' || isFiltered;

  const clearAll = () => {
    setSearch('');
    setFilter('all');
    setRange(ALL_TIME);
  };

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Everyone you buy from on credit."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangeFilter value={range} onChange={setRange} />
            <Button onClick={() => setOpen(true)}>
              <Plus size={16} /> Record credit purchase
            </Button>
          </div>
        }
      />

      {/* Summary cards */}
      {summary && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <StatCard
            label="Outstanding to suppliers"
            value={formatNaira(summary.totalCurrentOutstanding ?? 0)}
            hint="Current balance owed"
          />
          <StatCard
            label={isFiltered ? `Credit received · ${period}` : 'Credit received'}
            value={formatNaira(summary.totalCreditReceivedInPeriod ?? 0)}
            hint={isFiltered ? 'In this period' : 'All-time'}
          />
          <StatCard
            label={isFiltered ? `Paid · ${period}` : 'Paid'}
            value={formatNaira(summary.totalPaidInPeriod ?? 0)}
            tone="success"
            hint={isFiltered ? 'In this period' : 'All-time'}
          />
          <StatCard
            label="Active suppliers"
            value={String(summary.activeSupplierCount ?? rows.length)}
            hint={isFiltered ? `With activity in ${period}` : 'Total suppliers'}
          />
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search suppliers…"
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

      {isFiltered && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>
            Showing suppliers with activity in <strong className="text-ink">{period}</strong>.
            Outstanding is current; Credit received and Paid are period-scoped.
          </span>
          <button onClick={() => setRange(ALL_TIME)} className="text-accent hover:underline">
            Clear date filter
          </button>
        </div>
      )}

      {isLoading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={hasActiveFilters ? 'No suppliers match your filters' : 'No suppliers yet'}
          description={
            hasActiveFilters
              ? 'Try a wider date range, a different search, or clear the filters.'
              : 'Record your first credit purchase and LManage will track what you owe.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={clearAll}>Clear filters</Button>
            ) : (
              <Button onClick={() => setOpen(true)}>Record a credit purchase</Button>
            )
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Supplier</th>
                  <th className="py-3 px-5 font-medium">Type</th>
                  <th className="py-3 px-5 font-medium">Created</th>
                  <th className="py-3 px-5 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium text-right">
                    Credit received{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                  <th className="py-3 px-5 font-medium text-right">
                    Paid{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-surface/50 transition-colors">
                    <td className="py-3 px-5">
                      <Link to={`/app/suppliers/${s.id}`} className="text-ink hover:text-accent font-medium">
                        {s.name}
                      </Link>
                      {s.phone && <p className="text-xs text-muted">{s.phone}</p>}
                    </td>
                    <td className="py-3 px-5 text-muted capitalize">{s.type}</td>
                   <td className="py-3 px-5 text-xs text-muted whitespace-nowrap">
                      {(s.createdAtUtc ?? s.createdAt) ? formatDate(s.createdAtUtc ?? s.createdAt) : '—'}
                    </td>
                    <td className="py-3 px-5 text-right tabular font-medium">
                      {formatNaira(s.currentOutstanding ?? 0)}
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">
                      {formatNaira(s.creditReceivedInPeriod ?? 0)}
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">
                      {formatNaira(s.paidInPeriod ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TransactionModal open={open} onClose={() => setOpen(false)} kind="supplier-credit" />
    </>
  );
}