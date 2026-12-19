// src/components/TransactionTable.jsx
import { Link } from 'react-router-dom';
import { Status } from './ui';
import { formatNaira, formatDate, relativeDue, daysUntil } from '../lib/utils';

export function TransactionTable({
  rows,
  showCustomer = true,
  showSupplier = false,
  onRecordPayment,
}) {
  const hasActions = typeof onRecordPayment === 'function';

  if (!rows.length) {
    return <p className="text-sm text-muted py-8 text-center">No transactions yet.</p>;
  }

  return (
    <div className="overflow-x-auto -mx-5 px-5">
      <table className="w-full text-sm min-w-[640px]">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted border-b border-line">
            <th className="py-2 pr-4 font-medium">Description</th>
            {showCustomer && <th className="py-2 pr-4 font-medium">Customer</th>}
            {showSupplier && <th className="py-2 pr-4 font-medium">Supplier</th>}
            <th className="py-2 pr-4 font-medium text-right">Amount</th>
            <th className="py-2 pr-4 font-medium text-right">Paid</th>
            <th className="py-2 pr-4 font-medium text-right">Remaining</th>
            <th className="py-2 pr-4 font-medium">Due</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            {hasActions && <th className="py-2 font-medium text-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const remaining = t.remaining ?? t.amount - (t.paidAmount || 0);
            const days = daysUntil(t.dueDate);
            const overdue = remaining > 0 && days !== null && days < 0;
            const paid = remaining <= 0;
            return (
              <tr key={t.id} className="border-b border-line last:border-0">
                <td className="py-3 pr-4 text-ink">{t.description}</td>
                {showCustomer && (
                  <td className="py-3 pr-4">
                    {t.customerName ? (
                      <Link
                        to={`/app/customers/${t.customerId}`}
                        className="text-accent hover:underline"
                      >
                        {t.customerName}
                      </Link>
                    ) : '—'}
                  </td>
                )}
                {showSupplier && (
                  <td className="py-3 pr-4">
                    {t.supplierName ? (
                      <Link
                        to={`/app/suppliers/${t.supplierId}`}
                        className="text-accent hover:underline"
                      >
                        {t.supplierName}
                      </Link>
                    ) : '—'}
                  </td>
                )}
                <td className="py-3 pr-4 text-right tabular">{formatNaira(t.amount)}</td>
                <td className="py-3 pr-4 text-right tabular text-muted">
                  {formatNaira(t.paidAmount || 0)}
                </td>
                <td className="py-3 pr-4 text-right tabular font-medium">
                  {formatNaira(remaining)}
                </td>
                <td className="py-3 pr-4 text-muted text-xs">{formatDate(t.dueDate)}</td>
                <td className="py-3 pr-4">
                  {paid ? (
                    <Status tone="paid">Paid</Status>
                  ) : overdue ? (
                    <Status tone="overdue">{relativeDue(t.dueDate)}</Status>
                  ) : t.paidAmount > 0 ? (
                    <Status tone="partial">Partial</Status>
                  ) : (
                    <Status tone="upcoming">Open</Status>
                  )}
                </td>
                {hasActions && (
                  <td className="py-3 text-right">
                    {!paid && (
                      <button
                        onClick={() => onRecordPayment(t)}
                        className="text-xs text-accent hover:underline"
                      >
                        Record payment
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}