// src/services/notifications.js
import { db } from './store';
import { offsetDate } from '../lib/utils';

// Notifications are derived from current state so they never drift.
export const notificationsService = {
  list: async () => {
    const items = [];
    db.transactions.forEach((t) => {
      const paid = db.repayments
        .filter((r) => r.transactionId === t.id)
        .reduce((s, r) => s + r.amount, 0);
      const remaining = t.amount - paid;
      if (remaining <= 0) return;
      const due = new Date(t.dueDate);
      const now = new Date();
      const overdue = due < now;
      const days = Math.ceil((due - now) / 86_400_000);

      if (t.kind === 'customer-credit' && overdue) {
        const cust = db.customers.find((c) => c.id === t.customerId);
        items.push({
          id: `n-${t.id}`,
          type: 'overdue-customer',
          severity: 'danger',
          title: `${cust?.name || 'Customer'} is overdue`,
          description: `${t.description} — ₦${remaining.toLocaleString()} past due since ${due.toLocaleDateString()}`,
          date: t.dueDate,
        });
      }
      if (t.kind === 'supplier-credit' && days <= 5 && days >= 0) {
        const supp = db.suppliers.find((s) => s.id === t.supplierId);
        items.push({
          id: `n-${t.id}`,
          type: 'upcoming-supplier',
          severity: 'warning',
          title: `Payment to ${supp?.name || 'supplier'} due soon`,
          description: `₦${remaining.toLocaleString()} due in ${days} day${days === 1 ? '' : 's'}`,
          date: t.dueDate,
        });
      }
    });

    db.plans.forEach((p) => {
      p.installments.forEach((i) => {
        if (i.status === 'missed') {
          const cust = db.customers.find((c) => c.id === p.customerId);
          items.push({
            id: `n-${i.id}`,
            type: 'missed-installment',
            severity: 'danger',
            title: `Missed installment — ${cust?.name}`,
            description: `Installment ${i.number} of ${p.installments.length} (₦${i.amount.toLocaleString()}) was missed`,
            date: i.dueDate,
          });
        }
      });
    });

    db.customers.forEach((c) => {
      if (c.type !== 'permanent' || !c.creditLimit) return;
      const outstanding = db.transactions
        .filter((t) => t.kind === 'customer-credit' && t.customerId === c.id)
        .reduce((s, t) => {
          const paid = db.repayments
            .filter((r) => r.transactionId === t.id)
            .reduce((a, r) => a + r.amount, 0);
          return s + (t.amount - paid);
        }, 0);
      const util = outstanding / c.creditLimit;
      if (util >= 0.85) {
        items.push({
          id: `n-limit-${c.id}`,
          type: 'credit-limit',
          severity: 'warning',
          title: `${c.name} is near their credit limit`,
          description: `₦${outstanding.toLocaleString()} of ₦${c.creditLimit.toLocaleString()} used (${Math.round(util * 100)}%)`,
          date: offsetDate(0),
        });
      }
    });

    return items.sort((a, b) => new Date(b.date) - new Date(a.date));
  },
};