// src/features/reports/Reports.jsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Loader2 } from 'lucide-react';
import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { PageHeader, LoadingState, StatCard, EmptyState, ErrorState } from '../../components/ui';
import { DateRangeFilter, periodLabel } from '../dashboard/DateRangeFilter';
import { reportsService } from '../../services/reports';
import { formatNaira, formatDate, cn } from '../../lib/utils';

const ALL_TIME = { preset: 'all-time', customFrom: '', customTo: '', from: null, to: null };

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const REPORTS = [
  { key: 'cash-flow', label: 'Cash flow', kind: 'chart' },
  { key: 'receivables', label: 'Receivables', kind: 'table' },
  { key: 'payables', label: 'Payables', kind: 'table' },
  { key: 'collections', label: 'Collections', kind: 'table' },
  { key: 'supplier-payments', label: 'Supplier payments', kind: 'table' },
  { key: 'overdue', label: 'Overdue', kind: 'table' },
  { key: 'customer-performance', label: 'Customer performance', kind: 'performance' },
];

function envelopeOf(data) {
  if (!data) return { items: [], summary: null };
  if (Array.isArray(data)) return { items: data, summary: null };
  return { items: data.items || data.rows || [], summary: data.summary || null };
}

function cashFlowLabel(m) {
  if (m.year && m.month) {
    return `${MONTH_NAMES[m.month - 1] ?? m.month} '${String(m.year).slice(-2)}`;
  }
  return m.month ?? m.label ?? '';
}

export function Reports() {
  const [tab, setTab] = useState('cash-flow');
  const [range, setRange] = useState(ALL_TIME);
  const [exportingKind, setExportingKind] = useState(null); // 'csv' | 'pdf' | null
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');

  const params = { fromUtc: range.from || undefined, toUtc: range.to || undefined, pageSize: 100 };
  const period = periodLabel(range);
  const isFiltered = Boolean(range.from || range.to);

  const query = useQuery({
    queryKey: ['report', tab, range.from, range.to],
    queryFn: () => {
      switch (tab) {
        case 'cash-flow': return reportsService.cashFlow(params);
        case 'receivables': return reportsService.receivables(params);
        case 'payables': return reportsService.payables(params);
        case 'collections': return reportsService.collections(params);
        case 'supplier-payments': return reportsService.supplierPayments(params);
        case 'overdue': return reportsService.overdue(params);
        case 'customer-performance': return reportsService.customerPerformance(params);
        default: return Promise.resolve([]);
      }
    },
  });

  const reportMeta = REPORTS.find((r) => r.key === tab);
  const { items, summary } = envelopeOf(query.data);

  const runExport = async (kind) => {
    setExportingKind(kind);
    setExportError('');
    setExportSuccess('');
    try {
      const exportParams = {
        fromUtc: range.from || undefined,
        toUtc: range.to || undefined,
      };
      const { filename } = kind === 'pdf'
        ? await reportsService.exportPdf(tab, exportParams)
        : await reportsService.downloadCsv(tab, exportParams);
      setExportSuccess(`Downloaded ${filename}`);
      setTimeout(() => setExportSuccess(''), 4000);
    } catch (err) {
      setExportError(err.message || `Could not export the ${kind.toUpperCase()}. Please try again.`);
    } finally {
      setExportingKind(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Reports"
        description="Receivables, collections and repayment performance."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangeFilter value={range} onChange={setRange} />
            <button
              onClick={() => runExport('csv')}
              disabled={exportingKind != null}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-md border border-line bg-paper text-sm text-ink hover:bg-surface transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportingKind === 'csv'
                ? <Loader2 size={14} className="animate-spin" />
                : <Download size={14} />}
              {exportingKind === 'csv' ? 'Exporting…' : 'CSV'}
            </button>
            <button
              onClick={() => runExport('pdf')}
              disabled={exportingKind != null}
              className="inline-flex items-center gap-1.5 h-11 px-4 rounded-md bg-accent text-white text-sm hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportingKind === 'pdf'
                ? <Loader2 size={14} className="animate-spin" />
                : <FileText size={14} />}
              {exportingKind === 'pdf' ? 'Exporting…' : 'PDF'}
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-surface-2 rounded-md p-1 mb-6 w-fit">
        {REPORTS.map((r) => (
          <button
            key={r.key}
            onClick={() => setTab(r.key)}
            className={cn(
              'px-3 py-2 text-sm rounded min-h-[40px] transition-colors',
              tab === r.key ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink'
            )}
          >
            {r.label}
          </button>
        ))}
      </div>

      {isFiltered && (
        <p className="text-xs text-muted mb-4">
          <strong className="text-ink">{reportMeta?.label}</strong> · {period}.
          <button onClick={() => setRange(ALL_TIME)} className="text-accent hover:underline ml-3">
            Clear date filter
          </button>
        </p>
      )}

      {query.isLoading ? (
        <LoadingState />
      ) : query.error ? (
        <ErrorState description={query.error.message} onRetry={() => query.refetch()} />
      ) : (
        <>
          {summary && <SummaryCards reportKey={tab} summary={summary} />}
          {reportMeta?.kind === 'chart' && <CashFlowReport items={items} />}
          {reportMeta?.kind === 'performance' && <CustomerPerformanceReport items={items} />}
          {reportMeta?.kind === 'table' && <ReportTable reportKey={tab} items={items} />}
          {items.length === 0 && !summary && (
            <EmptyState
              title="No data for this period"
              description="Try a wider date range or clear the filter."
            />
          )}
        </>
      )}
    </>
  );
}

/* --------------------------- summary cards --------------------------- */

function SummaryCards({ reportKey, summary }) {
  const cards = [];

  if (reportKey === 'receivables') {
    if (summary.totalAmount != null) cards.push({ label: 'Total receivables', value: formatNaira(summary.totalAmount) });
    if (summary.openAmount != null) cards.push({ label: 'Open', value: formatNaira(summary.openAmount) });
    if (summary.paidAmount != null) cards.push({ label: 'Paid', value: formatNaira(summary.paidAmount), tone: 'success' });
    if (summary.overdueAmount != null) cards.push({ label: 'Overdue', value: formatNaira(summary.overdueAmount), tone: 'danger' });
  } else if (reportKey === 'payables') {
    if (summary.totalAmount != null) cards.push({ label: 'Total payables', value: formatNaira(summary.totalAmount) });
    if (summary.openAmount != null) cards.push({ label: 'Open', value: formatNaira(summary.openAmount) });
    if (summary.paidAmount != null) cards.push({ label: 'Paid', value: formatNaira(summary.paidAmount), tone: 'success' });
    if (summary.overdueAmount != null) cards.push({ label: 'Overdue', value: formatNaira(summary.overdueAmount), tone: 'danger' });
  } else if (reportKey === 'collections') {
    if (summary.totalCollected != null) cards.push({ label: 'Total collected', value: formatNaira(summary.totalCollected), tone: 'success' });
    if (summary.count != null) cards.push({ label: 'Payments', value: String(summary.count) });
    if (summary.uniqueCustomers != null) cards.push({ label: 'Customers', value: String(summary.uniqueCustomers) });
  } else if (reportKey === 'supplier-payments') {
    if (summary.totalPaid != null) cards.push({ label: 'Total paid', value: formatNaira(summary.totalPaid) });
    if (summary.count != null) cards.push({ label: 'Payments', value: String(summary.count) });
    if (summary.uniqueSuppliers != null) cards.push({ label: 'Suppliers', value: String(summary.uniqueSuppliers) });
  } else if (reportKey === 'overdue') {
    if (summary.totalAmount != null) cards.push({ label: 'Total overdue', value: formatNaira(summary.totalAmount), tone: 'danger' });
    if (summary.count != null) cards.push({ label: 'Items', value: String(summary.count) });
    if (summary.totalDaysOverdue != null) cards.push({ label: 'Total days overdue', value: String(summary.totalDaysOverdue) });
    if (summary.oldestDaysOverdue != null) cards.push({ label: 'Oldest', value: `${summary.oldestDaysOverdue}d` });
  } else if (reportKey === 'customer-performance') {
    if (summary.customerCount != null) cards.push({ label: 'Customers', value: String(summary.customerCount) });
    if (summary.totalCreditGiven != null) cards.push({ label: 'Credit given', value: formatNaira(summary.totalCreditGiven) });
    if (summary.totalPaid != null) cards.push({ label: 'Paid', value: formatNaira(summary.totalPaid), tone: 'success' });
    if (summary.averageRepaymentRate != null) cards.push({
      label: 'Avg repayment',
      value: `${Math.round(summary.averageRepaymentRate * (summary.averageRepaymentRate <= 1 ? 100 : 1))}%`,
    });
  } else if (reportKey === 'cash-flow') {
    if (summary.totalCreditGiven != null) cards.push({ label: 'Credit given', value: formatNaira(summary.totalCreditGiven) });
    if (summary.totalCreditReceived != null) cards.push({ label: 'Credit received', value: formatNaira(summary.totalCreditReceived) });
    if (summary.totalPaymentsReceived != null) cards.push({ label: 'Payments in', value: formatNaira(summary.totalPaymentsReceived), tone: 'success' });
    if (summary.totalSupplierPayments != null) cards.push({ label: 'Supplier payments', value: formatNaira(summary.totalSupplierPayments) });
  }

  if (cards.length === 0) return null;

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {cards.map((c, i) => <StatCard key={i} label={c.label} value={c.value} tone={c.tone} />)}
    </div>
  );
}

/* --------------------------- report renderers --------------------------- */

function CashFlowReport({ items }) {
  if (!items.length) {
    return <p className="text-sm text-muted py-8 text-center">No cash flow data.</p>;
  }
  const chartData = items.map((m) => ({
    month: cashFlowLabel(m),
    newReceivables: Number(m.newReceivables) || 0,
    customerCollections: Number(m.customerCollections) || 0,
    newPayables: Number(m.newPayables) || 0,
    supplierPayments: Number(m.supplierPayments) || 0,
  }));

  return (
    <div className="rounded-lg border border-line bg-paper p-5">
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="month" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis
              stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false}
              tickFormatter={(v) => formatNaira(v, { compact: true })}
            />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: '1px solid var(--line)', fontSize: 12 }}
              formatter={(v) => formatNaira(v)}
            />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
            <Bar dataKey="newReceivables" name="Credit given" fill="#7293A0" radius={[4, 4, 0, 0]} />
            <Bar dataKey="customerCollections" name="Payments in" fill="#21D19F" radius={[4, 4, 0, 0]} />
            <Bar dataKey="newPayables" name="Credit received" fill="#B45309" radius={[4, 4, 0, 0]} />
            <Bar dataKey="supplierPayments" name="Supplier payments" fill="#0E8F6E" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function CustomerPerformanceReport({ items }) {
  if (!items.length) {
    return <p className="text-sm text-muted py-8 text-center">Not enough customer history yet.</p>;
  }
  return (
    <div className="rounded-lg border border-line bg-paper overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[700px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
              <th className="py-3 px-5 font-medium">Customer</th>
              <th className="py-3 px-5 font-medium text-right">Score</th>
              <th className="py-3 px-5 font-medium text-right">Credit given</th>
              <th className="py-3 px-5 font-medium text-right">Paid</th>
              <th className="py-3 px-5 font-medium text-right">Repayment rate</th>
              <th className="py-3 px-5 font-medium text-right">On-time rate</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p, i) => {
              const rate = p.repaymentRate ?? p.onTimePercent ?? p.rate ?? 0;
              const onTime = p.onTimePaymentRate ?? null;
              const creditGiven = p.creditGivenInPeriod ?? p.totalCredit ?? p.total ?? 0;
              const paid = p.paidInPeriod ?? p.totalPaid ?? p.paid ?? 0;
              return (
                <tr key={p.customerId ?? p.id ?? i} className="border-b border-line last:border-0">
                  <td className="py-3 px-5 text-ink">{p.customerName ?? p.name ?? '—'}</td>
                  <td className="py-3 px-5 text-right tabular">{p.latestScore ?? '—'}</td>
                  <td className="py-3 px-5 text-right tabular">{formatNaira(creditGiven)}</td>
                  <td className="py-3 px-5 text-right tabular text-success">{formatNaira(paid)}</td>
                  <td className="py-3 px-5 text-right tabular">
                    {rate > 0 || creditGiven > 0 ? `${Math.round(rate > 1 ? rate : rate * 100)}%` : '—'}
                  </td>
                  <td className="py-3 px-5 text-right tabular">
                    {onTime != null ? `${Math.round(onTime > 1 ? onTime : onTime * 100)}%` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReportTable({ reportKey, items }) {
  if (!items.length) {
    return <p className="text-sm text-muted py-8 text-center">No rows in this report for the selected period.</p>;
  }

  const isCollections = reportKey === 'collections';
  const isPayments = reportKey === 'supplier-payments';
  const isOverdue = reportKey === 'overdue';
  const isPayables = reportKey === 'payables';

  return (
    <div className="rounded-lg border border-line bg-paper overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
              <th className="py-3 px-5 font-medium">Description</th>
              <th className="py-3 px-5 font-medium">
                {isPayables || isPayments ? 'Supplier' : 'Customer'}
              </th>
              <th className="py-3 px-5 font-medium text-right">Amount</th>
              {!isCollections && !isPayments && !isOverdue && (
                <>
                  <th className="py-3 px-5 font-medium text-right">Paid</th>
                  <th className="py-3 px-5 font-medium text-right">Remaining</th>
                </>
              )}
              {isOverdue && (
                <th className="py-3 px-5 font-medium text-right">Days overdue</th>
              )}
              <th className="py-3 px-5 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r, i) => {
              const amount = r.amount ?? r.totalAmount ?? r.value ?? 0;
              const name = r.counterpartyName ?? r.customerName ?? r.supplierName ?? '—';
              const date = r.paidAtUtc ?? r.transactionDateUtc ?? r.date ?? null;
              const description = r.description ?? '—';
              const paid = r.paidAmount ?? 0;
              const remaining = r.remainingAmount ?? Math.max(0, amount - paid);

              return (
                <tr key={r.id ?? i} className="border-b border-line last:border-0">
                  <td className="py-3 px-5 text-ink">{description}</td>
                  <td className="py-3 px-5 text-muted">{name}</td>
                  <td className="py-3 px-5 text-right tabular">{formatNaira(amount)}</td>
                  {!isCollections && !isPayments && !isOverdue && (
                    <>
                      <td className="py-3 px-5 text-right tabular text-muted">{formatNaira(paid)}</td>
                      <td className="py-3 px-5 text-right tabular font-medium">{formatNaira(remaining)}</td>
                    </>
                  )}
                  {isOverdue && (
                    <td className="py-3 px-5 text-right tabular text-danger">
                      {r.daysOverdue != null ? `${r.daysOverdue}d` : '—'}
                    </td>
                  )}
                  <td className="py-3 px-5 text-xs text-muted">
                    {date ? formatDate(date) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}