import { ArrowDownRight, ArrowUpRight, Check, X, Loader2, AlertTriangle } from 'lucide-react';
import { formatNaira, formatDate, cn } from '../../../lib/utils';

const STATUS_LABELS = {
  PendingConfirmation: 'Pending confirmation',
  Confirmed: 'Recorded',
  Cancelled: 'Cancelled',
  Expired: 'Expired',
};

const STATUS_TONES = {
  PendingConfirmation: 'bg-warning/10 text-warning border-warning/30',
  Confirmed: 'bg-success/10 text-success border-success/30',
  Cancelled: 'bg-surface-2 text-muted border-line',
  Expired: 'bg-danger/10 text-danger border-danger/30',
};

function classifyTransaction(t) {
  if (!t || typeof t !== 'object') return 'unknown';
  const raw = (
    t.type ?? t.direction ?? t.kind ?? t.transactionType ?? ''
  ).toString().toLowerCase();
  if (raw.includes('customer') || raw.includes('receivable') || raw.includes('receipt')) {
    return 'receivable';
  }
  if (raw.includes('supplier') || raw.includes('payable')) {
    return 'payable';
  }
  return 'unknown';
}

function pickField(obj, ...keys) {
  for (const k of keys) if (obj && obj[k] != null) return obj[k];
  return null;
}

const getAmount = (t) => Number(pickField(t, 'amount', 'totalAmount', 'value') ?? 0) || 0;
const getCounterpartyName = (t) =>
  pickField(t, 'counterpartyName', 'customerName', 'supplierName', 'name', 'partyName') ?? 'Unnamed party';
const getDate = (t) => pickField(t, 'transactionDateUtc', 'transactionDate', 'date');
const getDueDate = (t) => pickField(t, 'dueDateUtc', 'dueDate');
const getDescription = (t) => pickField(t, 'description', 'note', 'notes', 'details') ?? '';

export function TransactionDraftCard({
  draft,
  onConfirm,
  onCancel,
  isConfirming = false,
  isCancelling = false,
  confirmError = null,
  cancelError = null,
  compact = false,
}) {
  const status = draft?.status ?? 'PendingConfirmation';
  const isPending = status === 'PendingConfirmation';
  const isConfirmed = status === 'Confirmed';
  const isCancelled = status === 'Cancelled';
  const isExpired = status === 'Expired';

  const transactions = Array.isArray(draft?.transactions)
    ? draft.transactions
    : (Array.isArray(draft?.items) ? draft.items : []);

  const receivables = transactions.filter((t) => classifyTransaction(t) === 'receivable');
  const payables = transactions.filter((t) => classifyTransaction(t) === 'payable');

  const receivableTotal = receivables.reduce((s, t) => s + getAmount(t), 0);
  const payableTotal = payables.reduce((s, t) => s + getAmount(t), 0);

  const cardPad = compact ? 'p-3' : 'p-4';
  const rowPad = compact ? 'py-2' : 'py-2.5';

  const createdTxns =
    draft?.createdTransactions ??
    draft?.recordedTransactions ??
    draft?.result?.transactions ??
    null;

  return (
    <div
      className={cn(
        'rounded-lg border bg-white overflow-hidden',
        isExpired ? 'border-danger/40' : isPending ? 'border-warning/40' : 'border-line'
      )}
    >
      {/* Header */}
      <div className={cn('flex items-center justify-between gap-2 border-b border-line', cardPad)}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium text-ink truncate">
            {isConfirmed
              ? 'Transactions recorded'
              : isCancelled
                ? 'Draft cancelled'
                : isExpired
                  ? 'Draft expired'
                  : 'Transaction draft'}
          </span>
          {transactions.length > 1 && (
            <span className="text-xs text-muted">· {transactions.length} items</span>
          )}
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border shrink-0',
            STATUS_TONES[status] ?? STATUS_TONES.PendingConfirmation
          )}
        >
          {isConfirmed && <Check size={11} />}
          {isExpired && <AlertTriangle size={11} />}
          {STATUS_LABELS[status] ?? status}
        </span>
      </div>

      {/* Transactions */}
      <div className={cn('divide-y divide-line', (isCancelled || isExpired) ? 'opacity-60' : '')}>
        {transactions.map((t, i) => {
          const kind = classifyTransaction(t);
          const isReceivable = kind === 'receivable';
          const isPayable = kind === 'payable';
          const Icon = isPayable ? ArrowUpRight : ArrowDownRight;
          const iconTone = isPayable
            ? 'bg-warning/10 text-warning'
            : isReceivable
              ? 'bg-accent/10 text-accent'
              : 'bg-surface-2 text-muted';

          const amount = getAmount(t);
          const name = getCounterpartyName(t);
          const description = getDescription(t);
          const txnDate = getDate(t);
          const dueDate = getDueDate(t);

          return (
            <div key={t.id ?? i} className={cn('flex items-start gap-3 px-4', rowPad)}>
              <span
                className={cn(
                  'h-8 w-8 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                  iconTone
                )}
                aria-hidden
              >
                <Icon size={15} strokeWidth={2} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm text-ink font-medium truncate">{name}</p>
                  <span className="text-sm tabular font-medium text-ink shrink-0">
                    {formatNaira(amount)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span className="text-xs text-muted">
                    {isPayable
                      ? 'Supplier credit — you owe'
                      : isReceivable
                        ? 'Customer credit — owes you'
                        : 'Transaction'}
                  </span>
                  {description && (
                    <>
                      <span className="text-muted/50">·</span>
                      <span className="text-xs text-muted truncate">{description}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                  {txnDate && <span>{formatDate(txnDate)}</span>}
                  {dueDate && (
                    <>
                      <span className="text-muted/50">·</span>
                      <span>Due {formatDate(dueDate)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals */}
      {(receivables.length > 0 || payables.length > 0) && (
        <div className="border-t border-line bg-surface/50 px-4 py-2.5 space-y-1">
          {receivables.length > 0 && (
            <div className="flex justify-between text-xs">
              <span className="text-muted">
                Customer credit (owes you){receivables.length > 1 && ` · ${receivables.length} items`}
              </span>
              <span className="tabular text-ink font-medium">{formatNaira(receivableTotal)}</span>
            </div>
          )}
          {payables.length > 0 && (
            <div className="flex justify-between text-xs">
              <span className="text-muted">
                Supplier credit (you owe){payables.length > 1 && ` · ${payables.length} items`}
              </span>
              <span className="tabular text-ink font-medium">{formatNaira(payableTotal)}</span>
            </div>
          )}
        </div>
      )}

      {/* Confirmed: created transactions */}
      {isConfirmed && Array.isArray(createdTxns) && createdTxns.length > 0 && (
        <div className="border-t border-line bg-success/5 px-4 py-2.5">
          <p className="text-xs text-success font-medium mb-1 flex items-center gap-1">
            <Check size={12} /> Recorded {createdTxns.length} transaction{createdTxns.length === 1 ? '' : 's'}
          </p>
          <div className="space-y-0.5">
            {createdTxns.map((c, i) => (
              <p key={c.id ?? i} className="text-xs text-muted truncate">
                {getCounterpartyName(c)} — {formatNaira(getAmount(c))}
                {c.id && <span className="text-muted/60"> · ref {String(c.id).slice(0, 8)}</span>}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Actions — only for PendingConfirmation */}
      {isPending && (
        <div className="border-t border-line bg-warning/5 px-4 py-3 space-y-3">
          {(confirmError || cancelError) && (
            <p className="text-xs text-danger" role="alert">
              {confirmError?.status === 409
                ? 'This draft can no longer be confirmed — it may have expired.'
                : confirmError?.message || cancelError?.message ||
                  'Could not complete the action. Please try again.'}
            </p>
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isConfirming || isCancelling}
              className="inline-flex items-center justify-center gap-1.5 h-11 sm:h-12 px-4 rounded-md text-sm text-muted hover:text-ink hover:bg-white border border-line transition-colors disabled:opacity-50"
            >
              {isCancelling
                ? <Loader2 size={14} className="animate-spin" />
                : <X size={14} />}
              {isCancelling ? 'Cancelling…' : 'Cancel draft'}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isConfirming || isCancelling}
              className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-5 rounded-md text-base font-medium bg-accent text-white hover:bg-accent-hover transition-colors disabled:opacity-50 shadow-sm sm:min-w-[190px]"
            >
              {isConfirming
                ? <Loader2 size={16} className="animate-spin" />
                : <Check size={16} strokeWidth={2.5} />}
              {isConfirming ? 'Recording…' : 'Confirm and record'}
            </button>
          </div>
          <p className="text-xs text-muted text-center">
            Nothing is recorded until you click <strong className="text-ink">Confirm and record</strong>.
            Typing “proceed” in the chat will not record the transaction.
          </p>
        </div>
      )}
    </div>
  );
}