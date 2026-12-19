import { debtTransactionsService } from './debtTransactions';
import { paymentsService } from './payments';

/**
 * Fetch every payment for the current business, across pages.
 * Uses includeReversed=false — reversed payments are excluded from
 * the paid totals, matching the backend's balance computation.
 *
 * Safety cap: 50 pages × 100 = 5000 payments — beyond any realistic
 * volume for a small business. If more exist, the caller gets what
 * was fetched in the cap.
 */
async function fetchAllPayments() {
  const pageSize = 100;
  const MAX_PAGES = 50;
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    try {
      const res = await paymentsService.list({
        page,
        pageSize,
        includeReversed: false,
      });
      const items = res?.items || [];
      all.push(...items);
      if (items.length < pageSize) break;
    } catch (err) {
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.warn('[transactions] payments fetch failed at page', page, err?.message);
      }
      break;
    }
  }
  return all;
}

export const transactionsService = {
  /** Raw debt list (no enrichment). Prefer `listWithRepayments`. */
  list: () => debtTransactionsService.list(),

  /**
   * Debt transactions with `paidAmount` and `remaining` computed from
   * the payments endpoint. Every page that shows balances should use this
   * (not `debtTransactionsService.receivables()` directly) so the numbers
   * stay consistent.
   */
  listWithRepayments: async () => {
    const [txns, payments] = await Promise.all([
      debtTransactionsService.list(),
      fetchAllPayments().catch(() => []),
    ]);

    // Sum payments per transaction
    const paidByTxn = {};
    for (const p of payments) {
      const txnId = p.transactionId ?? p.debtTransactionId;
      if (!txnId) continue;
      paidByTxn[txnId] = (paidByTxn[txnId] ?? 0) + (Number(p.amount) || 0);
    }

    const enriched = txns.map((t) => {
      const amount = Number(t.amount) || 0;
      const paidFromPayments = paidByTxn[t.id] ?? 0;
      const backendPaid = Number(t.paidAmount) || 0;
      // Prefer the value we computed from real payment records. If the
      // payments fetch failed (paidFromPayments 0 for everything), fall
      // back to whatever the backend returned.
      const paid = Math.max(paidFromPayments, backendPaid);
      const remaining = Math.max(0, amount - paid);
      return { ...t, paidAmount: paid, remaining };
    });

    if (import.meta.env.DEV) {
      /* eslint-disable no-console */
      console.debug(
        '[transactions] enriched:',
        { txns: enriched.length, payments: payments.length, paidKeys: Object.keys(paidByTxn).length }
      );
      if (enriched[0]) {
        console.debug('[transactions] sample:', {
          id: enriched[0].id,
          amount: enriched[0].amount,
          paidAmount: enriched[0].paidAmount,
          remaining: enriched[0].remaining,
        });
      }
      if (payments[0]) {
        console.debug('[transactions] sample payment:', {
          transactionId: payments[0].transactionId,
          amount: payments[0].amount,
        });
      }
      /* eslint-enable no-console */
    }

    return enriched;
  },

  create: (txn) => debtTransactionsService.create(txn),
  withRepayments: (txn) => txn,
};