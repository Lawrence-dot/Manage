// src/services/transactions.js
import { db, uid } from './store';

export const transactionsService = {
  list: async () => [...db.transactions],
  create: async (txn) => {
    const record = { id: uid('txn'), ...txn };
    db.transactions.push(record);
    return record;
  },
  withRepayments: (txn) => {
    const paid = db.repayments
      .filter((r) => r.transactionId === txn.id)
      .reduce((s, r) => s + r.amount, 0);
    return { ...txn, paidAmount: paid, remaining: txn.amount - paid };
  },
  listWithRepayments: async () => db.transactions.map(transactionsService.withRepayments),
};