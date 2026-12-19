import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Users } from 'lucide-react';
import { PageHeader, Button, LoadingState, EmptyState, SearchInput } from '../../components/ui';
import { customersService } from '../../services/customers';
import { transactionsService } from '../../services/transactions';
import { formatNaira, cn } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';

export function CustomersList() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['customers-with-balance'],
    queryFn: async () => {
      const [customers, txns] = await Promise.all([
        customersService.list(),
        transactionsService.listWithRepayments(),
      ]);
      return customers.map((c) => {
        const own = txns.filter(
          (t) => t.customerId === c.id && t.kind === 'customer-credit'
        );
        const computedOutstanding = own.reduce(
          (s, t) => s + Math.max(0, t.remaining), 0
        );
        const computedTotalCredit = own.reduce((s, t) => s + t.amount, 0);
        const computedTotalPaid = computedTotalCredit - computedOutstanding;

        return {
          ...c,
          outstanding:
            c.outstanding ?? c.totalOutstanding ?? c.outstandingAmount ?? computedOutstanding,
          totalCredit:
            c.totalCredit ?? c.totalCreditGiven ?? c.totalReceivable ?? computedTotalCredit,
          totalPaid:
            c.totalPaid ?? c.totalPaidAmount ?? c.totalRepaid ?? computedTotalPaid,
        };
      });
    },
  });

  const rows = (data || []).filter((c) => {
    if (filter !== 'all' && c.type !== filter) return false;
    return c.name.toLowerCase().includes(search.toLowerCase());
  });
  if (isLoading) return <LoadingState />;
  return (
    <>
      <PageHeader title="Customers" description="Everyone who buys from you on credit."
        actions={<Button onClick={() => setOpen(true)}><Plus size={16} /> Record credit sale</Button>} />
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Search customers..." className="flex-1" />
        <div className="flex gap-1 bg-surface-2 rounded-md p-1">
          {['all', 'permanent', 'one-time'].map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={cn('px-3 py-1.5 text-sm rounded capitalize min-h-[44px]',
                filter === f ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink')}>
              {f === 'one-time' ? 'One-time' : f}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Users} title="No customers yet"
          description="Record your first credit sale and LManage will track the balance."
          action={<Button onClick={() => setOpen(true)}>Record a credit sale</Button>} />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Customer</th>
                  <th className="py-3 px-5 font-medium">Type</th>
                  <th className="py-3 px-5 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium text-right">Total credit</th>
                  <th className="py-3 px-5 font-medium text-right">Total paid</th>
                  <th className="py-3 px-5 font-medium text-right">Credit limit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                    <td className="py-3 px-5">
                      <Link to={`/app/customers/${c.id}`} className="text-ink hover:text-accent font-medium">{c.name}</Link>
                      {c.phone && <p className="text-xs text-muted">{c.phone}</p>}
                    </td>
                    <td className="py-3 px-5 text-muted capitalize">{c.type}</td>
                    <td className="py-3 px-5 text-right tabular font-medium">{formatNaira(c.outstanding)}</td>
                    <td className="py-3 px-5 text-right tabular text-muted">{formatNaira(c.totalCredit)}</td>
                    <td className="py-3 px-5 text-right tabular text-muted">{formatNaira(c.totalPaid)}</td>
                    <td className="py-3 px-5 text-right tabular text-muted">{c.creditLimit ? formatNaira(c.creditLimit) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <TransactionModal open={open} onClose={() => setOpen(false)} kind="customer-credit" />
    </>
  );
}