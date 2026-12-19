import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ArrowLeft, Plus, ArrowUpCircle } from 'lucide-react';
import {
  PageHeader, Button, LoadingState, StatCard, Status, ErrorState,
} from '../../components/ui';
import { customersService } from '../../services/customers';
import { transactionsService } from '../../services/transactions';
import { repaymentsService } from '../../services/repayments';
import { formatNaira, formatDate, daysUntil, relativeDue } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';
import { RecordPaymentModal } from '../transactions/RecordPaymentModal';

const useCustomer = (id) => useQuery({
  queryKey: ['customer', id],
  queryFn: async () => {
    const [customer, txns, repayments] = await Promise.all([
      customersService.get(id),
      transactionsService.listWithRepayments(),
      repaymentsService.list(),
    ]);
    if (!customer) throw new Error('Customer not found');

    // Fetch the score separately if the customer record doesn't include one.
    // Only meaningful for permanent customers with ≥3 receivable transactions;
    // the endpoint returns 400 otherwise and we treat that as "no score yet".
    let score = customer.creditScore ?? customer.score ?? null;
    if (score == null && customer.type === 'permanent') {
      try {
        const scoreData = await customersService.creditScore(id);
        score =
          scoreData?.score ??
          scoreData?.value ??
          scoreData?.result ??
          scoreData?.currentScore ??
          null;
      } catch {
        // <3 transactions, or no score snapshot yet — leave as null.
      }
    }

    const own = txns
      .filter((t) => t.customerId === id && t.kind === 'customer-credit')
      .map((t) => ({ ...t, customerName: customer.name }));
    const outstanding = own.reduce((s, t) => s + Math.max(0, t.remaining), 0);
    const totalCredit = own.reduce((s, t) => s + t.amount, 0);
    const totalPaid = totalCredit - outstanding;
    const history = repayments
      .filter((r) => own.some((t) => t.id === r.transactionId))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map((r) => ({
        ...r,
        description: own.find((t) => t.id === r.transactionId)?.description,
      }));

    return {
      customer: { ...customer, creditScore: score },
      transactions: own,
      repayments: history,
      outstanding,
      totalCredit,
      totalPaid,
    };
  },
});

export function CustomerProfile() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useCustomer(id);
  const [openTxn, setOpenTxn] = useState(false);
  const [payingTxn, setPayingTxn] = useState(null);

  const convertMutation = useMutation({
    mutationFn: () => customersService.convertToPermanent(id, { creditLimit: 100000 }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  if (isLoading) return <LoadingState />;
  if (error) {
    return (
      <ErrorState
        description={error.message}
        onRetry={() => queryClient.invalidateQueries()}
      />
    );
  }

  const { customer, transactions, repayments, outstanding, totalCredit, totalPaid } = data;
  const creditUtilization = customer.creditLimit
    ? outstanding / customer.creditLimit
    : null;

  return (
    <>
      <Link
        to="/app/customers"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink mb-4"
      >
        <ArrowLeft size={16} /> Customers
      </Link>

      <PageHeader
        title={customer.name}
        description={
          <span>
            {customer.phone || 'No phone number'} ·{' '}
            <span className="capitalize">{customer.type}</span>
            {customer.type === 'permanent' && <> · added {formatDate(customer.createdAt)}</>}
          </span>
        }
        actions={
          <>
            {customer.type === 'one-time' && (
              <Button variant="outline" onClick={() => convertMutation.mutate()}>
                <ArrowUpCircle size={16} /> Convert to permanent
              </Button>
            )}
            <Button onClick={() => setOpenTxn(true)}>
              <Plus size={16} /> New credit sale
            </Button>
          </>
        }
      />

      {customer.type === 'one-time' && (
        <div className="mb-6 rounded-md border border-warning/30 bg-warning/5 p-4 text-sm text-ink">
          <p className="font-medium">This is a one-time customer.</p>
          <p className="text-muted mt-1">
            They have a name and history but no credit limit or score.
            Converting preserves all {transactions.length} transaction{transactions.length === 1 ? '' : 's'} and outstanding balances.
          </p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Outstanding" value={formatNaira(outstanding)} tone={outstanding > 0 ? 'default' : 'success'} />
        <StatCard label="Total credit given" value={formatNaira(totalCredit)} />
        <StatCard label="Total repaid" value={formatNaira(totalPaid)} tone="success" />
        <StatCard
          label="Credit limit"
          value={customer.creditLimit ? formatNaira(customer.creditLimit) : '—'}
          hint={creditUtilization != null ? `${Math.round(creditUtilization * 100)}% used` : 'Not set'}
          tone={creditUtilization != null && creditUtilization > 0.8 ? 'warning' : 'default'}
        />
      </div>

      {customer.type === 'permanent' && customer.creditScore != null && (
        <div className="mt-6 grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-line bg-paper p-5">
            <p className="text-xs uppercase tracking-wider text-muted">LManage credit score</p>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-display text-4xl tabular text-ink">
                {customer.creditScore}
              </span>
              <span className="text-sm text-muted">/ 850</span>
            </div>
            <p className="mt-2 text-xs text-muted">
              Private to your business. Based on {transactions.length} recorded transaction{transactions.length === 1 ? '' : 's'}.
              Not an official credit bureau score.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-paper p-5">
            <p className="text-xs uppercase tracking-wider text-muted">Credit utilisation</p>
            <div className="mt-3 h-2 bg-surface-2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${creditUtilization > 0.8 ? 'bg-warning' : 'bg-accent'}`}
                style={{ width: `${Math.min(100, (creditUtilization || 0) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-muted">
              {formatNaira(outstanding)} of {formatNaira(customer.creditLimit || 0)} used.
              {' '}Available: <span className="text-ink font-medium">{formatNaira(Math.max(0, (customer.creditLimit || 0) - outstanding))}</span>
            </p>
          </div>
        </div>
      )}

      {customer.type === 'permanent' && customer.creditScore == null && (
        <div className="mt-6 rounded-md border border-line bg-surface p-4 text-sm text-muted">
          No credit score yet — a score is issued once the customer has at least 3 receivable transactions.
        </div>
      )}

      <div className="mt-8">
        <h2 className="font-display text-xl text-ink mb-4">Transactions</h2>
        {transactions.length === 0 ? (
          <p className="text-sm text-muted">No transactions yet.</p>
        ) : (
          <div className="rounded-lg border border-line bg-paper p-5">
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-muted border-b border-line">
                    <th className="py-2 pr-4 font-medium">Description</th>
                    <th className="py-2 pr-4 font-medium text-right">Amount</th>
                    <th className="py-2 pr-4 font-medium text-right">Paid</th>
                    <th className="py-2 pr-4 font-medium text-right">Remaining</th>
                    <th className="py-2 pr-4 font-medium">Due</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => {
                    const overdue = t.remaining > 0 && daysUntil(t.dueDate) < 0;
                    return (
                      <tr key={t.id} className="border-b border-line last:border-0">
                        <td className="py-3 pr-4">
                          <p className="text-ink">{t.description}</p>
                          <p className="text-xs text-muted">{formatDate(t.date)}</p>
                        </td>
                        <td className="py-3 pr-4 text-right tabular">{formatNaira(t.amount)}</td>
                        <td className="py-3 pr-4 text-right tabular text-muted">{formatNaira(t.paidAmount)}</td>
                        <td className="py-3 pr-4 text-right tabular font-medium">{formatNaira(t.remaining)}</td>
                        <td className="py-3 pr-4 text-xs text-muted">{formatDate(t.dueDate)}</td>
                        <td className="py-3 pr-4">
                          {t.remaining <= 0 ? <Status tone="paid">Paid</Status> :
                           overdue ? <Status tone="overdue">{relativeDue(t.dueDate)}</Status> :
                           t.paidAmount > 0 ? <Status tone="partial">Partial</Status> :
                           <Status tone="upcoming">Open</Status>}
                        </td>
                        <td className="py-3 text-right">
                          {t.remaining > 0 && (
                            <button
                              onClick={() => setPayingTxn(t)}
                              className="text-xs text-accent hover:underline"
                            >
                              Record payment
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8">
        <h2 className="font-display text-xl text-ink mb-4">Repayment history</h2>
        {repayments.length === 0 ? (
          <p className="text-sm text-muted">No repayments recorded yet.</p>
        ) : (
          <div className="rounded-lg border border-line bg-paper divide-y divide-line">
            {repayments.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-ink">{r.description}</p>
                  <p className="text-xs text-muted">{formatDate(r.date)}{r.note ? ` · ${r.note}` : ''}</p>
                </div>
                <span className="text-sm tabular text-success font-medium">{formatNaira(r.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {customer.limitHistory?.length > 0 && (
        <div className="mt-8">
          <h2 className="font-display text-xl text-ink mb-4">Credit limit history</h2>
          <div className="rounded-lg border border-line bg-paper divide-y divide-line">
            {[...customer.limitHistory].reverse().map((h, i) => (
              <div key={i} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm text-ink">{h.note}</p>
                  <p className="text-xs text-muted">{formatDate(h.date)}</p>
                </div>
                <span className="text-sm tabular text-ink font-medium">{formatNaira(h.limit)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <TransactionModal open={openTxn} onClose={() => setOpenTxn(false)} kind="customer-credit" />
      <RecordPaymentModal
        open={!!payingTxn}
        onClose={() => setPayingTxn(null)}
        transaction={payingTxn}
        onSuccess={() => queryClient.invalidateQueries()}
      />
    </>
  );
}