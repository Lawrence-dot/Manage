import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDownRight } from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { PageHeader, StatCard, LoadingState, ErrorState } from '../../components/ui';
import { dashboardService } from '../../services/dashboard';
import { formatNaira, formatDate, daysUntil } from '../../lib/utils';

const pick = (obj, ...keys) => {
  for (const k of keys) if (obj && obj[k] != null) return obj[k];
  return null;
};

export function Dashboard() {
  const summaryQ = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: dashboardService.summary,
  });
  const recentQ = useQuery({
    queryKey: ['dashboard', 'recent'],
    queryFn: () => dashboardService.recentActivity(15),
  });
  const cashFlowQ = useQuery({
    queryKey: ['dashboard', 'cashFlow'],
    queryFn: () => dashboardService.cashFlow(6),
  });
  const attentionQ = useQuery({
    queryKey: ['dashboard', 'attention'],
    queryFn: () => dashboardService.attentionItems(7),
  });

  if (summaryQ.isLoading) return <LoadingState label="Loading dashboard…" />;
  if (summaryQ.error) return <ErrorState description={summaryQ.error.message} onRetry={() => summaryQ.refetch()} />;

  const summary = summaryQ.data || {};
  const receivables = pick(summary, 'totalReceivables', 'receivables', 'receivableAmount', 'totalReceivable') ?? 0;
  const payables = pick(summary, 'totalPayables', 'payables', 'payableAmount', 'totalPayable') ?? 0;
  const net = pick(summary, 'netOutstanding', 'netPosition', 'net') ?? (receivables - payables);
  const overdue = pick(summary, 'overdueAmount', 'overdueTotal', 'overdueBalance', 'overdue') ?? 0;
  const overdueCount = pick(summary, 'overdueCount') ?? 0;

  const recent = recentQ.data || [];
  const cashFlow = (cashFlowQ.data || []).map((m) => ({
    month: m.month ?? m.label ?? m.monthName ?? '',
    creditCreated: m.creditCreated ?? m.created ?? m.credit ?? m.creditsCreated ?? 0,
    paymentsReceived: m.paymentsReceived ?? m.paid ?? m.received ?? m.payments ?? 0,
  }));
  const attention = attentionQ.data || {};
  const overdueItems = attention.overdueItems ?? attention.overdue ?? [];
  const upcomingItems = attention.upcomingItems ?? attention.upcoming ?? [];

  // Debug helper — remove once field names are confirmed
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] raw summary:', summary);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] recent[0]:', recent[0]);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] cashFlow[0]:', cashFlow[0]);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] attention:', attention);
  }

  return (
    <>
      <PageHeader title="Dashboard" description="Your money at a glance." />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total receivables" value={formatNaira(receivables)} hint="Customers owe you" />
        <StatCard label="Total payables" value={formatNaira(payables)} hint="You owe suppliers" />
        <StatCard label="Net position" value={formatNaira(net)}
          tone={net >= 0 ? 'success' : 'danger'}
          hint={net >= 0 ? 'In your favour' : 'Behind'} />
        <StatCard label="Overdue" value={formatNaira(overdue)} tone="danger"
          hint={overdueCount ? `${overdueCount} item${overdueCount === 1 ? '' : 's'}` : undefined} />
      </div>

      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-line bg-paper p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg text-ink">Cash flow</h2>
            <span className="text-xs text-muted">Credit created vs payments received, last 6 months</span>
          </div>
          {cashFlow.length === 0 ? (
            <p className="text-sm text-muted py-8 text-center">No cash flow data yet.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlow} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="month" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false}
                    tickFormatter={(v) => formatNaira(v, { compact: true })} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }}
                    contentStyle={{ borderRadius: 8, border: '1px solid var(--line)', fontSize: 12 }}
                    formatter={(v) => formatNaira(v)} />
                  <Bar dataKey="creditCreated" name="Credit given" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paymentsReceived" name="Payments in" fill="var(--accent-bright)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-paper p-5">
          <h2 className="font-display text-lg text-ink mb-4">Needs attention</h2>
          {overdueItems.length === 0 && upcomingItems.length === 0 ? (
            <p className="text-sm text-muted">Nothing overdue or due this week.</p>
          ) : (
            <div className="space-y-2">
              {overdueItems.slice(0, 3).map((t, i) => (
                <AttentionRow key={t.id ?? i} item={t} tone="danger" />
              ))}
              {upcomingItems.slice(0, 3).map((t, i) => (
                <AttentionRow key={t.id ?? i} item={t} tone="warning" />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-line bg-paper p-5">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-display text-lg text-ink">Recent activity</h2>
          <Link to="/app/debts" className="text-xs text-accent hover:underline">View all</Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">No activity yet.</p>
        ) : (
          <div className="divide-y divide-line">
            {recent.map((r, i) => (
              <div key={r.id ?? i} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-ink truncate">
                    {r.counterpartyName ?? r.customerName ?? r.supplierName ?? r.description ?? 'Activity'}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {r.description ?? r.type ?? ''}
                    {r.date || r.paidAtUtc || r.transactionDateUtc || r.createdAtUtc
                      ? ` · ${formatDate(r.date ?? r.paidAtUtc ?? r.transactionDateUtc ?? r.createdAtUtc)}`
                      : ''}
                  </p>
                </div>
                <span className="text-sm tabular text-success shrink-0 flex items-center gap-1">
                  <ArrowDownRight size={14} />
                  {formatNaira(r.amount ?? r.paidAmount ?? 0)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function AttentionRow({ item, tone }) {
  const name = item.counterpartyName ?? item.customerName ?? item.supplierName ?? '—';
  const amount = item.remainingAmount ?? item.remaining ?? item.amount ?? 0;
  const due = item.dueDateUtc ?? item.dueDate;
  const days = due ? daysUntil(due) : null;
  const label = days === null ? '' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `Due in ${days}d`;
  return (
    <div className="p-2 -mx-1 rounded-md hover:bg-surface">
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <p className="text-sm text-ink truncate">{name}</p>
          {label && <p className={`text-xs ${tone === 'danger' ? 'text-danger' : 'text-warning'}`}>{label}</p>}
        </div>
        <span className="text-sm tabular text-ink shrink-0">{formatNaira(amount)}</span>
      </div>
    </div>
  );
}
