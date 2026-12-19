import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Truck } from 'lucide-react';
import { PageHeader, Button, LoadingState, EmptyState, SearchInput } from '../../components/ui';
import { suppliersService } from '../../services/suppliers';
import { transactionsService } from '../../services/transactions';
import { formatNaira } from '../../lib/utils';
import { TransactionModal } from '../transactions/TransactionModal';

export function SuppliersList() {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['suppliers-with-balance'],
    queryFn: async () => {
      const [suppliers, txns] = await Promise.all([
        suppliersService.list(),
        transactionsService.listWithRepayments(),
      ]);
      return suppliers.map((s) => {
        const own = txns.filter(
          (t) => t.supplierId === s.id && t.kind === 'supplier-credit'
        );
        const computedOutstanding = own.reduce(
          (a, t) => a + Math.max(0, t.remaining), 0
        );
        const computedTotalPurchased = own.reduce((a, t) => a + t.amount, 0);

        return {
          ...s,
          outstanding:
            s.outstanding ?? s.totalOutstanding ?? s.outstandingAmount ?? computedOutstanding,
          totalPurchased:
            s.totalPurchased ?? s.totalPurchases ?? s.totalPayable ?? computedTotalPurchased,
        };
      });
},  });
  const rows = (data || []).filter((s) => s.name.toLowerCase().includes(search.toLowerCase()));
  if (isLoading) return <LoadingState />;
  return (
    <>
      <PageHeader title="Suppliers" description="Everyone you buy from on credit."
        actions={<Button onClick={() => setOpen(true)}><Plus size={16} /> Record credit purchase</Button>} />
      <div className="mb-4"><SearchInput value={search} onChange={setSearch} placeholder="Search suppliers..." /></div>
      {rows.length === 0 ? (
        <EmptyState icon={Truck} title="No suppliers yet"
          description="Record your first credit purchase and LManage will track what you owe."
          action={<Button onClick={() => setOpen(true)}>Record a credit purchase</Button>} />
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[520px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Supplier</th>
                  <th className="py-3 px-5 font-medium">Type</th>
                  <th className="py-3 px-5 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium text-right">Total purchases</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                    <td className="py-3 px-5">
                      <Link to={`/app/suppliers/${s.id}`} className="text-ink hover:text-accent font-medium">{s.name}</Link>
                      {s.phone && <p className="text-xs text-muted">{s.phone}</p>}
                    </td>
                    <td className="py-3 px-5 text-muted capitalize">{s.type}</td>
                    <td className="py-3 px-5 text-right tabular font-medium">{formatNaira(s.outstanding)}</td>
                    <td className="py-3 px-5 text-right tabular text-muted">{formatNaira(s.totalPurchased)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <TransactionModal open={open} onClose={() => setOpen(false)} kind="supplier-credit" />
    </>
  );
}