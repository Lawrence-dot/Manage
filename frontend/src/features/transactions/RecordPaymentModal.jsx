import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Modal, Button, Field, Input, Textarea } from '../../components/ui';
import { repaymentsService } from '../../services/repayments';
import { formatNaira } from '../../lib/utils';

export function RecordPaymentModal({ open, onClose, transaction, onSuccess }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && transaction) {
      setAmount('');
      setNote('');
      setError('');
    }
  }, [open, transaction?.id]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!transaction?.id) throw new Error('No transaction selected');
      return repaymentsService.record({
        transactionId: transaction.id,
        amount: Number(amount),
        note: note || null,
      });
    },
    onSuccess: () => {
      onSuccess?.();
      onClose();
    },
    onError: (err) => {
      setError(err.message || 'Could not record payment.');
    },
  });

  if (!open || !transaction) return null;

  const remaining = transaction.remaining ?? 0;
  const total = transaction.amount ?? 0;
  const paid = transaction.paidAmount ?? 0;
  const parsedAmount = Number(amount) || 0;
  const overpay = parsedAmount > remaining;
  const invalid = !amount || parsedAmount <= 0 || overpay;
  const name = transaction.customerName || transaction.supplierName || 'Unknown';
  const description = transaction.description || '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (invalid || mutation.isPending) return;
    mutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a payment"
      description={description ? `${name} — ${description}` : name}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="rounded-md bg-surface p-3 text-sm space-y-1">
          <div className="flex justify-between">
            <span className="text-muted">Original amount</span>
            <span className="tabular text-ink">{formatNaira(total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Already paid</span>
            <span className="tabular text-muted">{formatNaira(paid)}</span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-line font-medium">
            <span className="text-ink">Remaining</span>
            <span className="tabular text-ink">{formatNaira(remaining)}</span>
          </div>
        </div>

        <Field
          label="Payment amount (₦)"
          id="payment-amount"
          required
          error={overpay ? `Cannot exceed ${formatNaira(remaining)}.` : undefined}
        >
          <Input
            id="payment-amount"
            type="number"
            inputMode="decimal"
            min="0"
            step="100"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            autoFocus
            aria-invalid={overpay}
          />
        </Field>

        {remaining > 0 && Number(amount) !== remaining && (
          <button
            type="button"
            onClick={() => setAmount(String(remaining))}
            className="text-xs text-accent hover:underline -mt-2"
          >
            Pay full remaining ({formatNaira(remaining)})
          </button>
        )}

        <Field label="Note (optional)" id="payment-note">
          <Textarea
            id="payment-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Cash payment received"
            rows={2}
          />
        </Field>

        {error && (
          <p className="text-sm text-danger" role="alert">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={invalid || mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Record payment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
