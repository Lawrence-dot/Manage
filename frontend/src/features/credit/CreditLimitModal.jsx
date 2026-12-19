// src/features/credit/CreditLimitModal.jsx
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Modal, Button, Field, Input, Textarea, SearchInput, LoadingState,
} from '../../components/ui';
import { customersService } from '../../services/customers';
import { transactionsService } from '../../services/transactions';
import { formatNaira } from '../../lib/utils';

export function CreditLimitModal({ open, onClose, preselectedCustomerId = null }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [newLimit, setNewLimit] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const customersQ = useQuery({
    queryKey: ['customers-with-balance-for-credit'],
    queryFn: async () => {
      const [customers, txns] = await Promise.all([
        customersService.list(),
        transactionsService.listWithRepayments(),
      ]);
      return customers
        .filter((c) => c.type === 'permanent')
        .map((c) => {
          const own = txns.filter(
            (t) => t.customerId === c.id && t.kind === 'customer-credit'
          );
          const outstanding = own.reduce(
            (s, t) => s + Math.max(0, t.remaining ?? 0),
            0
          );
          return {
            id: c.id,
            name: c.name,
            creditLimit: c.creditLimit ?? null,
            outstanding,
          };
        });
    },
    enabled: open,
  });

  // Preselect if requested
  useEffect(() => {
    if (open && preselectedCustomerId && customersQ.data) {
      const found = customersQ.data.find((c) => c.id === preselectedCustomerId);
      if (found) {
        setEditing(found);
        setNewLimit(found.creditLimit != null ? String(found.creditLimit) : '');
      }
    }
  }, [open, preselectedCustomerId, customersQ.data]);

  // Reset when the modal closes
  useEffect(() => {
    if (!open) {
      setSearch('');
      setEditing(null);
      setNewLimit('');
      setNote('');
      setError('');
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: ({ customerId, creditLimit, note }) =>
      customersService.updateCreditLimit(customerId, { creditLimit, note }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      setEditing(null);
      setNewLimit('');
      setNote('');
      setError('');
    },
    onError: (err) => {
      setError(err.message || 'Could not update credit limit.');
    },
  });

  const customers = customersQ.data || [];
  const filtered = customers.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSave = () => {
    const value = Number(newLimit);
    if (!newLimit || Number.isNaN(value) || value < 0) {
      setError('Enter a valid credit limit.');
      return;
    }
    mutation.mutate({
      customerId: editing.id,
      creditLimit: value,
      note: note || null,
    });
  };

  const parsedLimit = Number(newLimit) || 0;
  const belowOutstanding =
    editing && parsedLimit > 0 && parsedLimit < editing.outstanding;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manage credit limits"
      description="Set or adjust the maximum credit for each customer."
      size="lg"
    >
      {customersQ.isLoading ? (
        <LoadingState />
      ) : editing ? (
        <div className="space-y-4">
          <button
            onClick={() => {
              setEditing(null);
              setNewLimit('');
              setNote('');
              setError('');
            }}
            className="text-sm text-muted hover:text-ink"
          >
            ← Back to all customers
          </button>

          <div className="rounded-md bg-surface p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted">Customer</span>
              <span className="text-ink font-medium">{editing.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Current limit</span>
              <span className="tabular text-ink">
                {editing.creditLimit != null
                  ? formatNaira(editing.creditLimit)
                  : 'No limit set'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Outstanding</span>
              <span className="tabular text-ink">
                {formatNaira(editing.outstanding)}
              </span>
            </div>
          </div>

          <Field
            label="New credit limit (₦)"
            required
            error={
              belowOutstanding
                ? `This is below the customer's current outstanding balance of ${formatNaira(editing.outstanding)}.`
                : undefined
            }
          >
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="1000"
              value={newLimit}
              onChange={(e) => setNewLimit(e.target.value)}
              placeholder="0"
              autoFocus
            />
          </Field>

          <Field label="Reason (optional)">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Increased after 3 on-time payments"
              rows={2}
            />
          </Field>

          {error && (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              onClick={() => setEditing(null)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={mutation.isPending || belowOutstanding}
            >
              {mutation.isPending ? 'Saving…' : 'Save limit'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search customers…"
          />

          <div className="mt-3 max-h-96 overflow-y-auto -mx-2">
            {filtered.length === 0 ? (
              <p className="text-sm text-muted text-center py-8">
                {customers.length === 0
                  ? 'No permanent customers yet.'
                  : 'No matches.'}
              </p>
            ) : (
              <div className="divide-y divide-line">
                {filtered.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 py-3 px-2 hover:bg-surface rounded-md transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-ink truncate">{c.name}</p>
                      <p className="text-xs text-muted">
                        {c.creditLimit != null
                          ? `Limit ${formatNaira(c.creditLimit)}`
                          : 'No limit set'}
                        {c.outstanding > 0 &&
                          ` · Used ${formatNaira(c.outstanding)}`}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setEditing(c);
                        setNewLimit(
                          c.creditLimit != null ? String(c.creditLimit) : ''
                        );
                        setError('');
                      }}
                      className="text-xs text-accent hover:underline shrink-0 px-3 py-1.5 min-h-[44px]"
                    >
                      {c.creditLimit != null ? 'Adjust' : 'Set limit'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}