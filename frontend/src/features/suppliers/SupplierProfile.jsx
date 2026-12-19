import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ArrowLeft, Plus, ArrowUpCircle } from 'lucide-react';
import {
  PageHeader, Button, LoadingState, StatCard, Status, ErrorState,
} from '../../components/ui';
import { suppliersService } from '../../services/suppliers';
import { transactionsService } from '../../services/transactions';
import { repaymentsService } from '../../services/repayments';
import { formatNaira, formatDate, daysUntil, relativeDue } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';
import { RecordPaymentModal } from '../transactions/RecordPaymentModal';

const useSupplier = (id) => useQuery({
  queryKey: ['supplier', id],
  queryFn: async () => {
    const [supplier, txns, repayments] = await Promise.all([
      suppliersService.get(id),
      transactionsService.listWithRepayments(),
      repaymentsService.list(),
    ]);
    if (!supplier) throw new Error('Supplier not found');
      const own = txns
        .filter((t) => t.supplierId === id && t.kind === 'supplier-credit')
        .map((t) => ({ ...t, supplierName: supplier.name }));
      const computedOutstanding = own.reduce((s, t) => s + Math.max(0, t.remaining), 0);
      const computedTotalPurchased = own.reduce((s, t) => s + t.amount, 0);
      const computedTotalPaid = computedTotalPurchased - computedOutstanding;

      // Prefer backend aggregates (supplier.currentOutstanding etc.), fall back to computed
      const outstanding = supplier.currentOutstanding ?? computedOutstanding;
      const totalPurchased = supplier.totalCreditReceived ?? computedTotalPurchased;
      const totalPaid = supplier.totalPaid ?? computedTotalPaid;    const history = repayments
      .filter((r) => own.some((t) => t.id === r.transactionId))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map((r) => ({
        ...r,
        description: own.find((t) => t.id === r.transactionId)?.description,
      }));
    return {
      supplier, transactions: own, repayments: history,
      outstanding, totalPurchased, totalPaid,
    };
  },
});

export function SupplierProfile() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useSupplier(id);
  const [openTxn, setOpenTxn] = useState(false);
  const [payingTxn, setPayingTxn] = useState(null);

  const convertMutation = useMutation({
    mutationFn: () => suppliersService.convertToPermanent(id),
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

  const { supplier, transactions, repayments, outstanding, totalPurchased, totalPaid } = data;

  return (
    <>
      <Link
        to="/app/suppliers"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink mb-4"
      >
        <ArrowLeft size={16} /> Suppliers
      </Link>

      <PageHeader
        title={supplier.name}
        description={
          <span>
            {supplier.phone || 'No phone number'} ·{' '}
            <span className="capitalize">{supplier.type}</span>
          </span>
        }
        actions={
          <>
            {supplier.type === 'one-time' && (
              <Button variant="outline" onClick={() => convertMutation.mutate()}>
                <ArrowUpCircle size={16} /> Convert to permanent
              </Button>
            )}
            <Button onClick={() => setOpenTxn(true)}>
              <Plus size={16} /> New credit purchase
            </Button>
          </>
        }
      />

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard
          label="Outstanding"
          value={formatNaira(outstanding)}
          tone={outstanding > 0 ? 'default' : 'success'}
        />
        <StatCard label="Total purchases" value={formatNaira(totalPurchased)} />
        <StatCard label="Total paid" value={formatNaira(totalPaid)} tone="success" />
      </div>

      <div className="mt-8">
        <h2 className="font-display text-xl text-ink mb-4">Transactions</h2>
        {transactions.length === 0 ? (
          <p className="text-sm text-muted">No transactions yet.</p>
        ) : (
          <div className="rounded-lg border border-line bg-paper p-5 overflow-x-auto">
            <table className="w-full text-sm min-w-[600px]">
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
                      <td className="py-3 pr-4 text-right tabular text-muted">
                        {formatNaira(t.paidAmount)}
                      </td>
                      <td className="py-3 pr-4 text-right tabular font-medium">
                        {formatNaira(t.remaining)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted">
                        {formatDate(t.dueDate)}
                      </td>
                      <td className="py-3 pr-4">
                        {t.remaining <= 0 ? (
                          <Status tone="paid">Paid</Status>
                        ) : overdue ? (
                          <Status tone="overdue">{relativeDue(t.dueDate)}</Status>
                        ) : t.paidAmount > 0 ? (
                          <Status tone="partial">Partial</Status>
                        ) : (
                          <Status tone="upcoming">Open</Status>
                        )}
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
        )}
      </div>

      <div className="mt-8">
        <h2 className="font-display text-xl text-ink mb-4">Repayment history</h2>
        {repayments.length === 0 ? (
          <p className="text-sm text-muted">No repayments recorded yet.</p>
        ) : (
          <div className="rounded-lg border border-line bg-paper divide-y divide-line">
            {repayments.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm text-ink">{r.description}</p>
                  <p className="text-xs text-muted">{formatDate(r.date)}</p>
                </div>
                <span className="text-sm tabular text-success font-medium">
                  {formatNaira(r.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <TransactionModal
        open={openTxn}
        onClose={() => setOpenTxn(false)}
        kind="supplier-credit"
      />
      <RecordPaymentModal
        open={!!payingTxn}
        onClose={() => setPayingTxn(null)}
        transaction={payingTxn}
        onSuccess={() => queryClient.invalidateQueries()}
      />
    </>
  );
}