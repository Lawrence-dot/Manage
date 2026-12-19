// src/features/debts/Debts.jsx
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader, LoadingState } from '../../components/ui';
import { TransactionTable } from '../../components/TransactionTable';
import { RecordPaymentModal } from '../transactions/RecordPaymentModal';
import { transactionsService } from '../../services/transactions';
import { customersService } from '../../services/customers';
import { suppliersService } from '../../services/suppliers';
import { formatNaira, cn } from '../../lib/utils';

export function Debts() {
  const [tab, setTab] = useState('receivable');
  const [payingTxn, setPayingTxn] = useState(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['debts'],
    queryFn: async () => {
      const [txns, customers, suppliers] = await Promise.all([
        transactionsService.listWithRepayments(),
        customersService.list(),
        suppliersService.list(),
      ]);
      const custMap = Object.fromEntries(customers.map((c) => [c.id, c.name]));
      const suppMap = Object.fromEntries(suppliers.map((s) => [s.id, s.name]));
      return txns
        .filter((t) => t.remaining > 0)
        .map((t) => ({
          ...t,
          customerName: t.customerId ? custMap[t.customerId] : null,
          supplierName: t.supplierId ? suppMap[t.supplierId] : null,
        }));
    },
  });

  if (isLoading) return <LoadingState />;
  const rows = data || [];
  const receivables = rows.filter((t) => t.kind === 'customer-credit');
  const payables = rows.filter((t) => t.kind === 'supplier-credit');
  const active = tab === 'receivable' ? receivables : payables;
  const total = active.reduce((s, t) => s + t.remaining, 0);

  return (
    <>
      <PageHeader
        title="Debt management"
        description="What customers owe you and what you owe suppliers."
      />

      <div className="flex gap-1 bg-surface-2 rounded-md p-1 mb-6 w-fit">
        {[
          { key: 'receivable', label: `Customers owe me (${receivables.length})` },
          { key: 'payable', label: `I owe suppliers (${payables.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'px-4 py-2 text-sm rounded min-h-[44px] transition-colors',
              tab === t.key ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mb-6">
        <p className="text-xs uppercase tracking-wider text-muted">
          {tab === 'receivable'
            ? 'Total outstanding from customers'
            : 'Total outstanding to suppliers'}
        </p>
        <p className="font-display text-3xl tabular text-ink mt-1">{formatNaira(total)}</p>
      </div>

      <div className="rounded-lg border border-line bg-paper p-5">
        <TransactionTable
          rows={active}
          showCustomer={tab === 'receivable'}
          showSupplier={tab === 'payable'}
          onRecordPayment={(t) => setPayingTxn(t)}
        />
      </div>

      <RecordPaymentModal
        open={!!payingTxn}
        onClose={() => setPayingTxn(null)}
        transaction={payingTxn}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['debts'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        }}
      />
    </>
  );
}