// src/services/repayments.js
import { db, uid } from './store';

export const repaymentsService = {
  list: async () => [...db.repayments],
  record: async ({ transactionId, amount, note = '' }) => {
    const rep = {
      id: uid('rep'),
      transactionId,
      amount,
      date: new Date().toISOString().slice(0, 10),
      note,
    };
    db.repayments.push(rep);
    return rep;
  },
  forTransaction: (txnId) => db.repayments.filter((r) => r.transactionId === txnId),
};