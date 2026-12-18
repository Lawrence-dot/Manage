import { debtTransactionsService } from './debtTransactions';

export const transactionsService = {
  list: () => debtTransactionsService.list(),
  listWithRepayments: () => debtTransactionsService.list(),
  create: (txn) => debtTransactionsService.create(txn),
  withRepayments: (txn) => txn,
};
