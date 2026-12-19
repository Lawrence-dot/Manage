// src/services/repayments.js
import { paymentsService } from './payments';
import { debtTransactionsService } from './debtTransactions';

export const repaymentsService = {
  list: async () => {
    const { items } = await paymentsService.list({ page: 1, pageSize: 100 });
    return items;
  },
  record: ({ transactionId, amount, note, paidAtUtc }) =>
    debtTransactionsService.recordPayment(transactionId, { amount, note, paidAtUtc }),
  forTransaction: async (txnId) => {
    const { items } = await paymentsService.list({ page: 1, pageSize: 100 });
    return items.filter((p) => p.transactionId === txnId);
  },
}; 