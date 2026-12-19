// src/features/credit/Credit.jsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader, LoadingState, StatCard, EmptyState, ErrorState } from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { creditManagementService } from '../../services/creditManagement';
import { formatNaira, formatDate, cn } from '../../lib/utils';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

const SORTS = [
  { key: 'score', label: 'Score (high to low)' },
  { key: 'utilisation', label: 'Utilisation' },
  { key: 'outstanding', label: 'Outstanding' },
  { key: 'name', label: 'Name' },
];

export function Credit() {
  const [range, setRange] = useState(ALL_TIME);
  const [sort, setSort] = useState('score');

  const isFiltered = Boolean(range.from || range.to);

  const query = useQuery({
    queryKey: ['credit-overview', { from: range.from, to: range.to, sort, isFiltered }],
    queryFn: () =>
      creditManagementService.overviewWithSummary({
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
        onlyWithActivityInPeriod: isFiltered,
        sort,
        pageSize: 100,
      }),
  });

  const rows = query.data?.items || [];
  const summary = query.data?.summary || null;
  const period = periodLabel(range);

  if (query.isLoading) return <LoadingState />;
  if (query.error) {
    return (
      <ErrorState
        description={query.error.message}
        onRetry={() => query.refetch()}
      />
    );
  }

  // Derived fallbacks when summary is absent
  const fallbackTotalLimit = rows.reduce((s, c) => s + (c.creditLimit ?? 0), 0);
  const fallbackTotalOut = rows.reduce(
    (s, c) => s + (c.currentOutstanding ?? c.outstanding ?? 0), 0
  );
  const totalLimit = summary?.totalCreditLimit ?? fallbackTotalLimit;
  const totalOutstanding = summary?.totalOutstanding ?? fallbackTotalOut;
  const overallUtil = summary?.overallUtilisation != null
    ? Math.round(summary.overallUtilisation * 100)
    : totalLimit > 0
      ? Math.round((totalOutstanding / totalLimit) * 100)
      : 0;
  const withScore = summary?.customersWithScore ?? rows.filter((c) => c.latestScore != null).length;
  const withLimit = summary?.customersWithLimit ?? rows.filter((c) => c.creditLimit != null).length;

  return (
    <>
      <PageHeader
        title="Credit management"
        description="Private customer scores and credit limits based on your own records."
        actions={<DateRangeFilter value={range} onChange={setRange} />}
      />

      <div className="mb-6 rounded-md border border-line bg-surface p-4 text-xs text-muted measure">
        LManage's customer score is a private indicator based on your recorded transactions.
        It is not an official credit bureau score and is not shared anywhere.
      </div>

      {/* Summary cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard
          label="Total credit limit"
          value={formatNaira(totalLimit)}
          hint={`${withLimit} customer${withLimit === 1 ? '' : 's'}`}
        />
        <StatCard
          label="Total outstanding"
          value={formatNaira(totalOutstanding)}
          hint="Current exposure"
        />
        <StatCard
          label="Overall utilisation"
          value={`${overallUtil}%`}
          tone={overallUtil > 85 ? 'danger' : overallUtil > 60 ? 'warning' : 'success'}
        />
        <StatCard
          label="Customers with score"
          value={String(withScore)}
          hint="At least 3 transactions"
        />
      </div>

      {/* Sort + period note */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 px-3 rounded-md border border-line bg-white text-sm text-ink focus-visible:outline-none focus-visible:border-accent"
          aria-label="Sort"
        >
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        {isFiltered && (
          <p className="text-xs text-muted">
            Showing customers with activity in <strong className="text-ink">{period}</strong>.
            Credit limits and scores are always current.
            {' '}
            <button
              onClick={() => setRange(ALL_TIME)}
              className="text-accent hover:underline"
            >
              Clear filter
            </button>
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={isFiltered ? 'No customer activity in this period' : 'No permanent customers yet'}
          description={
            isFiltered
              ? 'Try a wider date range, or clear the filter.'
              : 'Convert a one-time customer to permanent to start tracking credit.'
          }
        />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Customer</th>
                  <th className="py-3 px-5 font-medium text-right">Score</th>
                  <th className="py-3 px-5 font-medium text-right">Limit</th>
                  <th className="py-3 px-5 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium">Utilisation</th>
                  <th className="py-3 px-5 font-medium text-right">
                    Credit given{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                  <th className="py-3 px-5 font-medium text-right">
                    Paid{isFiltered && <span className="text-muted/70 normal-case"> · {period}</span>}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const customerId = c.customerId ?? c.id;
                  const customerName = c.customerName ?? c.name ?? '—';
                  const outstanding = c.currentOutstanding ?? c.outstanding ?? 0;
                  const limit = c.creditLimit ?? null;
                  const util = c.utilisation ?? (limit ? outstanding / limit : 0);
                  const score = c.latestScore ?? c.creditScore ?? null;
                  const paidInPeriod = c.paidInPeriod ?? null;
                  const creditGivenInPeriod = c.creditGivenInPeriod ?? null;

                  return (
                    <tr key={customerId} className="border-b border-line last:border-0 hover:bg-surface/50">
                      <td className="py-3 px-5">
                        <Link to={`/app/customers/${customerId}`} className="text-ink hover:text-accent font-medium">
                          {customerName}
                        </Link>
                        {c.scoreUpdatedAtUtc && (
                          <p className="text-xs text-muted">
                            Score updated {formatDate(c.scoreUpdatedAtUtc)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right tabular">
                        {score == null ? (
                          <span className="text-muted text-xs">Not enough history</span>
                        ) : (
                          <span className={cn(
                            'font-medium',
                            score >= 700 ? 'text-success' :
                            score >= 650 ? 'text-warning' : 'text-danger'
                          )}>
                            {score}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right tabular">
                        {limit != null ? formatNaira(limit) : '—'}
                      </td>
                      <td className="py-3 px-5 text-right tabular">
                        {formatNaira(outstanding)}
                      </td>
                      <td className="py-3 px-5">
                        {limit != null && limit > 0 ? (
                          <div className="flex items-center gap-2 min-w-[120px]">
                            <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                              <div
                                className={cn('h-full rounded-full',
                                  util >= 0.85 ? 'bg-danger' : util >= 0.6 ? 'bg-warning' : 'bg-accent')}
                                style={{ width: `${Math.min(100, util * 100)}%` }}
                              />
                            </div>
                            <span className="text-xs tabular text-muted w-9 text-right">
                              {Math.round(util * 100)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">No limit</span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right tabular text-muted">
                        {creditGivenInPeriod != null ? formatNaira(creditGivenInPeriod) : '—'}
                      </td>
                      <td className="py-3 px-5 text-right tabular text-muted">
                        {paidInPeriod != null ? formatNaira(paidInPeriod) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}