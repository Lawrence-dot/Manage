// src/features/dashboard/Dashboard.jsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader, StatCard, LoadingState, ErrorState } from '../../components/ui';
import { DateRangeFilter, initDateRange, periodLabel } from './DateRangeFilter';
import { CreditLimitModal } from '../credit/CreditLimitModal';
import { ActivitySection } from './components/ActivitySection';
import { AttentionSection } from './components/AttentionSection';
import { CashFlowChart } from './components/CashFlowChart';
import { CreditUtilisationCard } from './components/CreditUtilisationCard';
import { DebtAgingChart } from './components/DebtAgingChart';
import { PaymentsDonut } from './components/PaymentsDonut';
import { TopList } from './components/TopList';
import { AiChatWidget } from './components/AiChatWidget';
import { DailyReminders } from './components/DailyReminders';
import {
  COLORS, pick, unwrap, sumAmounts, mapCashFlowMonth,
} from './dashboardHelpers';
import { dashboardService } from '../../services/dashboard';
import { reportsService } from '../../services/reports';
import { transactionsService } from '../../services/transactions';
import { creditManagementService } from '../../services/creditManagement';
import { paymentsService } from '../../services/payments';
import { formatNaira, daysUntil } from '../../lib/utils';

export function Dashboard() {
  const [range, setRange] = useState(initDateRange());
  const [limitModalOpen, setLimitModalOpen] = useState(false);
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
  const allTxnsQ = useQuery({
    queryKey: ['debts', 'all-enriched'],
    queryFn: () => transactionsService.listWithRepayments(),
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
    return (
      <ErrorState
        description={summaryQ.error.message}
        onRetry={() => summaryQ.refetch()}
      />
    );
  }

  /* --- position --- */

  const summary = summaryQ.data || {};
  const receivables = pick(summary, 'totalReceivables', 'receivables', 'receivableAmount', 'totalReceivable') ?? 0;
  const payables = pick(summary, 'totalPayables', 'payables', 'payableAmount', 'totalPayable') ?? 0;
  const net = pick(summary, 'netOutstanding', 'netPosition', 'net') ?? receivables - payables;
  const overdue = pick(summary, 'overdueAmount', 'overdueTotal', 'overdueBalance', 'overdue') ?? 0;
  const overdueCount = pick(summary, 'overdueCount') ?? 0;

  /* --- activity --- */

  const creditGiven = sumAmounts(receivablesReportQ.data);
  const creditReceived = sumAmounts(payablesReportQ.data);
  const collected = sumAmounts(collectionsQ.data);
  const supplierPaid = sumAmounts(supplierPaymentsQ.data);

  /* --- cash flow --- */

  const cashFlow = unwrap(cashFlowQ.data).map(mapCashFlowMonth);

  /* --- payments donut --- */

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

  /* --- receivables/payables lists --- */

  const allTxns = allTxnsQ.data || [];
  const receivablesList = allTxns.filter((t) => t.kind === 'customer-credit');
  const payablesList = allTxns.filter((t) => t.kind === 'supplier-credit');

  /* --- debt aging --- */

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

  /* --- top lists --- */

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

  /* --- credit utilisation --- */

  const creditOverview = creditOverviewQ.data || {};
  const overviewItems = Array.isArray(creditOverview)
    ? creditOverview
    : creditOverview.items || creditOverview.customers || [];
  const totalLimits = overviewItems.reduce(
    (s, c) => s + (pick(c, 'creditLimit', 'limit') ?? 0), 0
  );
  const totalUsed = overviewItems.reduce(
    (s, c) => s + (pick(c, 'outstanding', 'used', 'outstandingAmount') ?? 0), 0
  );
  const utilRate = totalLimits > 0 ? Math.round((totalUsed / totalLimits) * 100) : 0;
  const utilData = [
    {
      name: 'Used',
      value: totalUsed,
      color: utilRate > 85 ? COLORS.danger : utilRate > 60 ? COLORS.warning : COLORS.mint,
    },
    {
      name: 'Available',
      value: Math.max(0, totalLimits - totalUsed),
      color: COLORS.lavenderLight,
    },
  ].filter((d) => d.value > 0);

  /* --- attention --- */

  const attention = attentionQ.data || {};
  const overdueItems = attention.overdueItems ?? attention.overdue ?? [];
  const upcomingItems = attention.upcomingItems ?? attention.upcoming ?? [];

  /* --- recent payments --- */

  const recentPayments = recentPaymentsQ.data?.items || [];

  const period = periodLabel(range);

  return (
    <>
      <DailyReminders />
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

      <ActivitySection
        period={period}
        creditGiven={creditGiven}
        collected={collected}
        creditReceived={creditReceived}
        supplierPaid={supplierPaid}
        errors={{
          receivables: receivablesReportQ.error?.message,
          payables: payablesReportQ.error?.message,
          collections: collectionsQ.error?.message,
          supplierPayments: supplierPaymentsQ.error?.message,
        }}
      />

      {/* AI chat — quick questions about the data above */}
      <AiChatWidget />

      {/* Charts row 1 */}
      <section className="mt-8 grid lg:grid-cols-3 gap-4">
        <CashFlowChart
          data={cashFlow}
          period={period}
          showAllTimeButton={range.preset !== 'all-time'}
          onTryAllTime={() =>
            setRange({
              ...initDateRange(),
              preset: 'all-time',
              from: null,
              to: null,
            })
          }
        />
        <PaymentsDonut
          data={paymentDonut}
          hasCredit={hasCredit}
          collectionRatio={collectionRatio}
        />
      </section>

      {/* Charts row 2 */}
      <section className="mt-4 grid lg:grid-cols-3 gap-4">
        <DebtAgingChart data={aging} />
        <CreditUtilisationCard
          data={utilData}
          rate={utilRate}
          hasLimits={totalLimits > 0}
          onManageLimits={() => setLimitModalOpen(true)}
        />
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

      <AttentionSection
        overdueItems={overdueItems}
        upcomingItems={upcomingItems}
        recentPayments={recentPayments}
      />

      <CreditLimitModal open={limitModalOpen} onClose={() => setLimitModalOpen(false)} />
    </>
  );
}