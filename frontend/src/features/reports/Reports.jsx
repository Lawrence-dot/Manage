import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { PageHeader, LoadingState, StatCard, ErrorState } from '../../components/ui';
import { reportsService } from '../../services/reports';
import { formatNaira, formatDate, daysUntil } from '../../lib/utils';

const unwrap = (data) => {
  if (Array.isArray(data)) return data;
  return data?.items || data?.rows || [];
};

export function Reports() {
  const cashFlowQ = useQuery({
    queryKey: ['reports', 'cashFlow'],
    queryFn: () => reportsService.cashFlow({}),
  });
  const perfQ = useQuery({
    queryKey: ['reports', 'performance'],
    queryFn: reportsService.customerPerformance,
  });
  const overdueQ = useQuery({
    queryKey: ['reports', 'overdue'],
    queryFn: () => reportsService.overdue({}),
  });

  if (cashFlowQ.isLoading || perfQ.isLoading || overdueQ.isLoading) {
    return <LoadingState label="Loading reports…" />;
  }
  if (cashFlowQ.error) {
    return <ErrorState description={cashFlowQ.error.message} onRetry={() => cashFlowQ.refetch()} />;
  }

  const cashFlow = (unwrap(cashFlowQ.data) || []).map((m) => ({
    month: m.month ?? m.label ?? m.monthName ?? '',
    creditCreated: m.creditCreated ?? m.created ?? m.credit ?? 0,
    paymentsReceived: m.paymentsReceived ?? m.paid ?? m.received ?? m.payments ?? 0,
  }));

  const performance = unwrap(perfQ.data) || [];
  const overdue = unwrap(overdueQ.data) || [];

  const totalReceivables = overdue.reduce((s, o) => s + (o.remainingAmount ?? o.remaining ?? o.amount ?? 0), 0);
  const totalCollected = cashFlow.reduce((s, m) => s + (m.paymentsReceived || 0), 0);

  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[Reports] cashFlow[0]:', cashFlow[0]);
    // eslint-disable-next-line no-console
    console.debug('[Reports] performance[0]:', performance[0]);
    // eslint-disable-next-line no-console
    console.debug('[Reports] overdue[0]:', overdue[0]);
  }

  return (
    <>
      <PageHeader title="Reports" description="Receivables, collections and repayment performance." />

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <StatCard label="Overdue balance" value={formatNaira(totalReceivables)} tone="danger"
          hint={`${overdue.length} item${overdue.length === 1 ? '' : 's'}`} />
        <StatCard label="Collected (6 months)" value={formatNaira(totalCollected)} tone="success" />
        <StatCard label="Customers tracked" value={String(performance.length)} />
      </div>

      <div className="rounded-lg border border-line bg-paper p-5 mb-6">
        <h2 className="font-display text-lg text-ink mb-4">Credit and payments by month</h2>
        {cashFlow.length === 0 ? (
          <p className="text-sm text-muted py-8 text-center">No data yet.</p>
        ) : (
          <div className="h-56">
            <ResponsiveContainer>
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

      <div className="rounded-lg border border-line bg-paper p-5 mb-6">
        <h2 className="font-display text-lg text-ink mb-4">Customer repayment performance</h2>
        {performance.length === 0 ? (
          <p className="text-sm text-muted">Not enough transaction history yet.</p>
        ) : (
          <div className="space-y-3">
            {performance.map((p, i) => {
              const name = p.customerName ?? p.name ?? p.counterpartyName ?? '—';
              const rate = p.repaymentRate ?? p.onTimePercent ?? p.rate ?? p.performancePercent ?? 0;
              return (
                <div key={p.customerId ?? p.id ?? i} className="grid grid-cols-[1fr_auto] items-center gap-3">
                  <div>
                    <p className="text-sm text-ink">{name}</p>
                    <div className="mt-1.5 h-1.5 bg-surface-2 rounded-full overflow-hidden max-w-xs">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(100, rate)}%` }} />
                    </div>
                  </div>
                  <span className="text-sm tabular text-ink font-medium">{Math.round(rate)}%</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {overdue.length > 0 && (
        <div className="rounded-lg border border-line bg-paper p-5">
          <h2 className="font-display text-lg text-ink mb-4">Overdue debts</h2>
          <div className="divide-y divide-line">
            {overdue.map((t, i) => {
              const due = t.dueDateUtc ?? t.dueDate;
              const days = due ? daysUntil(due) : null;
              return (
                <div key={t.id ?? i} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-ink">
                      {t.counterpartyName ?? t.customerName ?? '—'}
                      {t.description ? ` — ${t.description}` : ''}
                    </p>
                    {days != null && (
                      <p className="text-xs text-danger">
                        {Math.abs(days)} days overdue · due {formatDate(due)}
                      </p>
                    )}
                  </div>
                  <span className="text-sm tabular font-medium text-ink">
                    {formatNaira(t.remainingAmount ?? t.remaining ?? t.amount ?? 0)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
