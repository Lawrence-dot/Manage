// src/features/dashboard/Dashboard.jsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight, ArrowUpRight, TrendingUp,
} from 'lucide-react';
import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  PieChart, Pie, Cell,
} from 'recharts';
import { PageHeader, StatCard, LoadingState, ErrorState } from '../../components/ui';
import { DateRangeFilter, initDateRange, periodLabel } from './DateRangeFilter';
import { dashboardService } from '../../services/dashboard';
import { reportsService } from '../../services/reports';
import { debtTransactionsService } from '../../services/debtTransactions';
import { creditManagementService } from '../../services/creditManagement';
import { paymentsService } from '../../services/payments';
import { formatNaira, formatDate, daysUntil, cn } from '../../lib/utils';

/* --------------------------- palette --------------------------- */

const COLORS = {
  mint: '#21D19F',
  ocean: '#45B69C',
  accent: '#0E8F6E',
  blue: '#7293A0',
  lavender: '#A0A4B8',
  lavenderLight: '#D8DDEF',
  warning: '#B45309',
  danger: '#C73838',
};

/* --------------------------- helpers --------------------------- */

const pick = (obj, ...keys) => {
  for (const k of keys) if (obj && obj[k] != null) return obj[k];
  return null;
};

const unwrap = (data) => {
  if (Array.isArray(data)) return data;
  return data?.items || data?.rows || [];
};

function sumAmounts(data) {
  if (!data) return { total: 0, count: 0 };
  if (Array.isArray(data)) {
    const total = data.reduce((s, r) => s + (pick(r, 'amount', 'totalAmount', 'value') ?? 0), 0);
    return { total, count: data.length };
  }
  const total = pick(data, 'totalAmount', 'total', 'amount', 'sum') ?? 0;
  const count = pick(data, 'count', 'totalCount', 'rowCount') ?? 0;
  return { total, count: typeof count === 'number' ? count : 0 };
}

function NairaTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-line rounded-md shadow-lg p-3 text-xs">
      {label && <p className="font-medium text-ink mb-2">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-muted">{entry.name}</span>
          </span>
          <span className="tabular font-medium text-ink">{formatNaira(entry.value ?? 0)}</span>
        </p>
      ))}
    </div>
  );
}

/* --------------------------- component --------------------------- */

export function Dashboard() {
  const [range, setRange] = useState(initDateRange());
  const { from: fromUtc, to: toUtc } = range;

  /* --- queries --- */

  const summaryQ = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => dashboardService.summary(),
  });
  const attentionQ = useQuery({
    queryKey: ['dashboard', 'attention'],
    queryFn: () => dashboardService.attentionItems(7),
  });
  const cashFlowQ = useQuery({
    queryKey: ['reports', 'cash-flow', fromUtc, toUtc],
    queryFn: () => reportsService.cashFlow({ fromUtc, toUtc }),
  });
  const collectionsQ = useQuery({
    queryKey: ['reports', 'collections', fromUtc, toUtc],
    queryFn: () => reportsService.collections({ fromUtc, toUtc }),
  });
  const supplierPaymentsQ = useQuery({
    queryKey: ['reports', 'supplier-payments', fromUtc, toUtc],
    queryFn: () => reportsService.supplierPayments({ fromUtc, toUtc }),
  });
  const receivablesReportQ = useQuery({
    queryKey: ['reports', 'receivables', fromUtc, toUtc],
    queryFn: () => reportsService.receivables({ fromUtc, toUtc }),
  });
  const payablesReportQ = useQuery({
    queryKey: ['reports', 'payables', fromUtc, toUtc],
    queryFn: () => reportsService.payables({ fromUtc, toUtc }),
  });
  const receivablesListQ = useQuery({
    queryKey: ['debts', 'receivables'],
    queryFn: () => debtTransactionsService.receivables(),
  });
  const payablesListQ = useQuery({
    queryKey: ['debts', 'payables'],
    queryFn: () => debtTransactionsService.payables(),
  });
  const creditOverviewQ = useQuery({
    queryKey: ['credit', 'overview'],
    queryFn: () => creditManagementService.overview(),
  });
  const recentPaymentsQ = useQuery({
    queryKey: ['payments', 'recent', fromUtc, toUtc],
    queryFn: () => paymentsService.list({ page: 1, pageSize: 8, fromUtc, toUtc }),
  });

  if (summaryQ.isLoading) return <LoadingState label="Loading dashboard…" />;
  if (summaryQ.error) {
    return <ErrorState description={summaryQ.error.message} onRetry={() => summaryQ.refetch()} />;
  }

  /* --- position (current, not filtered) --- */

  const summary = summaryQ.data || {};
  const receivables = pick(summary, 'totalReceivables', 'receivables', 'receivableAmount', 'totalReceivable') ?? 0;
  const payables = pick(summary, 'totalPayables', 'payables', 'payableAmount', 'totalPayable') ?? 0;
  const net = pick(summary, 'netOutstanding', 'netPosition', 'net') ?? (receivables - payables);
  const overdue = pick(summary, 'overdueAmount', 'overdueTotal', 'overdueBalance', 'overdue') ?? 0;
  const overdueCount = pick(summary, 'overdueCount') ?? 0;

  /* --- activity (filtered by date) --- */

  const creditGiven = sumAmounts(receivablesReportQ.data);
  const creditReceived = sumAmounts(payablesReportQ.data);
  const collected = sumAmounts(collectionsQ.data);
  const supplierPaid = sumAmounts(supplierPaymentsQ.data);

  /* --- cash flow chart --- */

  const cashFlow = unwrap(cashFlowQ.data).map((m) => ({
    month: m.month ?? m.label ?? m.monthName ?? '',
    creditCreated: m.creditCreated ?? m.created ?? m.credit ?? 0,
    paymentsReceived: m.paymentsReceived ?? m.paid ?? m.received ?? m.payments ?? 0,
  }));

  /* --- payments vs new credit donut --- */

  const hasCredit = creditGiven.total > 0;
  const hasPayments = collected.total > 0;
  const collectionRatio = hasCredit
    ? Math.min(100, Math.round((collected.total / creditGiven.total) * 100))
    : 0;

  let paymentDonut = [];
  if (hasCredit || hasPayments) {
    const open = Math.max(0, creditGiven.total - collected.total);
    paymentDonut = [
      { name: 'Payments received', value: collected.total, color: COLORS.mint },
      { name: 'Still open', value: open, color: COLORS.lavenderLight },
    ].filter((d) => d.value > 0);
  }

  /* --- debt aging (current) --- */

  const receivablesList = receivablesListQ.data || [];
  const aging = [
    { label: 'Not yet due', count: 0, total: 0, color: COLORS.mint },
    { label: '1–30 days', count: 0, total: 0, color: COLORS.ocean },
    { label: '31–60 days', count: 0, total: 0, color: COLORS.blue },
    { label: '61–90 days', count: 0, total: 0, color: COLORS.warning },
    { label: '90+ days', count: 0, total: 0, color: COLORS.danger },
  ];
  receivablesList.forEach((t) => {
    const remaining = t.remaining ?? 0;
    if (remaining <= 0) return;
    const due = t.dueDate ?? t.dueDateUtc;
    const days = due ? daysUntil(due) : null;
    if (days === null || days >= 0) { aging[0].count++; aging[0].total += remaining; }
    else if (days >= -30) { aging[1].count++; aging[1].total += remaining; }
    else if (days >= -60) { aging[2].count++; aging[2].total += remaining; }
    else if (days >= -90) { aging[3].count++; aging[3].total += remaining; }
    else { aging[4].count++; aging[4].total += remaining; }
  });

  /* --- top customers & suppliers (current) --- */

  const customerMap = {};
  receivablesList.forEach((t) => {
    const id = t.customerId ?? t.counterpartyId ?? 'unknown';
    const name = t.customerName ?? t.counterpartyName ?? 'Unknown';
    if (!customerMap[id]) customerMap[id] = { id, name, total: 0, count: 0 };
    customerMap[id].total += t.remaining ?? 0;
    customerMap[id].count++;
  });
  const topCustomers = Object.values(customerMap)
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const payablesList = payablesListQ.data || [];
  const supplierMap = {};
  payablesList.forEach((t) => {
    const id = t.supplierId ?? t.counterpartyId ?? 'unknown';
    const name = t.supplierName ?? t.counterpartyName ?? 'Unknown';
    if (!supplierMap[id]) supplierMap[id] = { id, name, total: 0, count: 0 };
    supplierMap[id].total += t.remaining ?? 0;
    supplierMap[id].count++;
  });
  const topSuppliers = Object.values(supplierMap)
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  /* --- credit utilisation (current) --- */

  const creditOverview = creditOverviewQ.data || {};
  const overviewItems = Array.isArray(creditOverview)
    ? creditOverview
    : (creditOverview.items || creditOverview.customers || []);
  const totalLimits = overviewItems.reduce((s, c) => s + (pick(c, 'creditLimit', 'limit') ?? 0), 0);
  const totalUsed = overviewItems.reduce(
    (s, c) => s + (pick(c, 'outstanding', 'used', 'outstandingAmount') ?? 0), 0
  );
  const utilRate = totalLimits > 0 ? Math.round((totalUsed / totalLimits) * 100) : 0;
  const utilData = [
    { name: 'Used', value: totalUsed, color: utilRate > 85 ? COLORS.danger : utilRate > 60 ? COLORS.warning : COLORS.mint },
    { name: 'Available', value: Math.max(0, totalLimits - totalUsed), color: COLORS.lavenderLight },
  ].filter((d) => d.value > 0);

  /* --- attention --- */

  const attention = attentionQ.data || {};
  const overdueItems = attention.overdueItems ?? attention.overdue ?? [];
  const upcomingItems = attention.upcomingItems ?? attention.upcoming ?? [];

  /* --- recent payments --- */

  const recentPayments = recentPaymentsQ.data?.items || [];

  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] summary:', summary);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] collections raw:', collectionsQ.data);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] receivables report raw:', receivablesReportQ.data);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] cashFlow[0]:', cashFlow[0]);
    // eslint-disable-next-line no-console
    console.debug('[Dashboard] credit overview:', creditOverview);
  }

  const period = periodLabel(range);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your money at a glance."
        actions={<DateRangeFilter value={range} onChange={setRange} />}
      />

      {/* Current position */}
      <section>
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted mb-3">
          Current position
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total receivables" value={formatNaira(receivables)} hint="Customers owe you" />
          <StatCard label="Total payables" value={formatNaira(payables)} hint="You owe suppliers" />
          <StatCard
            label="Net position"
            value={formatNaira(net)}
            tone={net >= 0 ? 'success' : 'danger'}
            hint={net >= 0 ? 'In your favour' : 'Behind'}
          />
          <StatCard
            label="Overdue"
            value={formatNaira(overdue)}
            tone="danger"
            hint={overdueCount ? `${overdueCount} item${overdueCount === 1 ? '' : 's'}` : undefined}
          />
        </div>
      </section>

      {/* Activity in period */}
      <section className="mt-8">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted mb-3">
          Activity · {period}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <ActivityCard
            label="Credit given"
            value={creditGiven.total}
            count={creditGiven.count}
            color={COLORS.blue}
            icon={ArrowUpRight}
          />
          <ActivityCard
            label="Payments received"
            value={collected.total}
            count={collected.count}
            color={COLORS.mint}
            icon={ArrowDownRight}
          />
          <ActivityCard
            label="Credit received"
            value={creditReceived.total}
            count={creditReceived.count}
            color={COLORS.warning}
            icon={ArrowDownRight}
          />
          <ActivityCard
            label="Supplier payments"
            value={supplierPaid.total}
            count={supplierPaid.count}
            color={COLORS.accent}
            icon={ArrowUpRight}
          />
        </div>
      </section>

      {/* Charts row 1: cash flow + payments vs credit */}
      <section className="mt-8 grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-line bg-white p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg text-ink">Cash flow</h2>
            <span className="text-xs text-muted">{period}</span>
          </div>
          {cashFlow.length === 0 ? (
            <p className="text-sm text-muted py-8 text-center">No cash flow data for this period.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlow} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="month" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false}
                    tickFormatter={(v) => formatNaira(v, { compact: true })}
                  />
                  <Tooltip content={<NairaTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
                  <Bar dataKey="creditCreated" name="Credit given" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paymentsReceived" name="Payments in" fill={COLORS.mint} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-white p-5">
          <h2 className="font-display text-lg text-ink mb-4">Payments vs new credit</h2>
          {paymentDonut.length === 0 ? (
            <p className="text-sm text-muted py-8 text-center">No activity in this period.</p>
          ) : (
            <>
              <div className="relative h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentDonut}
                      dataKey="value"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {paymentDonut.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<NairaTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="text-center">
                    <p className="font-display text-2xl tabular text-ink">
                      {hasCredit ? `${collectionRatio}%` : '—'}
                    </p>
                    <p className="text-xs text-muted">collected</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm">
                {paymentDonut.map((d, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="tabular text-ink">{formatNaira(d.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Charts row 2: aging + credit utilisation */}
      <section className="mt-4 grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-line bg-white p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-display text-lg text-ink">Debt aging</h2>
            <span className="text-xs text-muted">How old your receivables are</span>
          </div>
          {aging.every((a) => a.total === 0) ? (
            <p className="text-sm text-muted py-8 text-center">Nothing outstanding right now.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={aging}
                  layout="vertical"
                  margin={{ top: 8, right: 16, bottom: 0, left: 8 }}
                >
                  <CartesianGrid stroke="var(--line)" horizontal={false} />
                  <XAxis
                    type="number" stroke="var(--muted)" fontSize={12}
                    tickLine={false} axisLine={false}
                    tickFormatter={(v) => formatNaira(v, { compact: true })}
                  />
                  <YAxis
                    type="category" dataKey="label" stroke="var(--muted)" fontSize={12}
                    tickLine={false} axisLine={false} width={90}
                  />
                  <Tooltip content={<NairaTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
                  <Bar dataKey="total" name="Outstanding" radius={[0, 4, 4, 0]}>
                    {aging.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-white p-5">
          <h2 className="font-display text-lg text-ink mb-4">Credit utilisation</h2>
          {totalLimits === 0 ? (
            <p className="text-sm text-muted py-8 text-center">No credit limits set yet.</p>
          ) : (
            <>
              <div className="relative h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={utilData}
                      dataKey="value"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {utilData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<NairaTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="text-center">
                    <p className="font-display text-2xl tabular text-ink">{utilRate}%</p>
                    <p className="text-xs text-muted">used</p>
                  </div>
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm">
                {utilData.map((d, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="tabular text-ink">{formatNaira(d.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Top lists */}
      <section className="mt-4 grid lg:grid-cols-2 gap-4">
        <TopList
          title="Top customers by outstanding"
          subtitle="Who owes you the most"
          items={topCustomers}
          color={COLORS.blue}
          emptyText="No outstanding customer balances."
          linkTo="/app/customers"
          itemLink={(id) => `/app/customers/${id}`}
        />
        <TopList
          title="Top suppliers you owe"
          subtitle="What you owe the most to"
          items={topSuppliers}
          color={COLORS.warning}
          emptyText="No outstanding supplier balances."
          linkTo="/app/suppliers"
          itemLink={(id) => `/app/suppliers/${id}`}
        />
      </section>

      {/* Attention + recent */}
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
    </>
  );
}

/* --------------------------- subcomponents --------------------------- */

function ActivityCard({ label, value, count, color, icon: Icon }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-center gap-2">
        <span
          className="h-8 w-8 rounded-full flex items-center justify-center"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon size={16} strokeWidth={2} />
        </span>
        <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-display tabular text-ink">{formatNaira(value)}</p>
      {count > 0 && (
        <p className="mt-1 text-xs text-muted">
          {count} item{count === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}

function TopList({ title, subtitle, items, color, emptyText, linkTo, itemLink }) {
  const max = items[0]?.total || 1;
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <h2 className="font-display text-lg text-ink">{title}</h2>
          <p className="text-xs text-muted mt-0.5">{subtitle}</p>
        </div>
        <Link to={linkTo} className="text-xs text-accent hover:underline">View all</Link>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const canLink = item.id && item.id !== 'unknown';
            const inner = (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-sm text-ink truncate group-hover:text-accent transition-colors">
                    {item.name}
                  </p>
                  <span className="text-sm tabular font-medium text-ink shrink-0">
                    {formatNaira(item.total)}
                  </span>
                </div>
                <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${(item.total / max) * 100}%`, backgroundColor: color }}
                  />
                </div>
              </>
            );
            return canLink ? (
              <Link key={item.id} to={itemLink(item.id)} className="block group">
                {inner}
              </Link>
            ) : (
              <div key={item.id ?? item.name}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AttentionRow({ item, tone }) {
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