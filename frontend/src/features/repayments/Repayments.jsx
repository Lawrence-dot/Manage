import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Plus, CalendarClock, X, Check } from 'lucide-react';
import { PageHeader, Button, LoadingState, EmptyState, Status, Modal, Field, Input, Select } from '../../components/ui';
import { repaymentPlansService } from '../../services/repaymentPlans';
import { transactionsService } from '../../services/transactions';
import { formatNaira, formatDate, cn } from '../../lib/utils';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const planSchema = z.object({
  transactionId: z.string().min(1, 'Pick a debt'),
  title: z.string().min(2, 'Give this plan a title'),
  installments: z.coerce.number().int().min(2, 'At least 2 installments').max(52),
  frequency: z.enum(['weekly', 'biWeekly', 'monthly']),
  notes: z.string().optional(),
});

export function Repayments() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const plansQ = useQuery({
    queryKey: ['repayment-plans'],
    queryFn: () => repaymentPlansService.list(),
  });
  const debtsQ = useQuery({
    queryKey: ['debts'],
    queryFn: transactionsService.listWithRepayments,
  });

  const debts = debtsQ.data || [];
  const plans = plansQ.data || [];

  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(planSchema),
    defaultValues: { frequency: 'monthly', installments: 4 },
  });

  const createMutation = useMutation({
    mutationFn: (values) => repaymentPlansService.create({
      transactionId: values.transactionId,
      title: values.title,
      frequency: values.frequency,
      installments: values.installments,
      notes: values.notes || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repayment-plans'] });
      setOpen(false);
      reset();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id) => repaymentPlansService.cancel(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['repayment-plans'] }),
  });

  const payInstallmentMutation = useMutation({
    mutationFn: ({ planId, installmentId, amount }) =>
      repaymentPlansService.recordPayment(planId, installmentId, { amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['repayment-plans'] });
      queryClient.invalidateQueries({ queryKey: ['debts'] });
    },
  });

  if (plansQ.isLoading) return <LoadingState label="Loading repayment plans…" />;

  const openDebts = debts.filter((d) => (d.remaining ?? 0) > 0);

  return (
    <>
      <PageHeader title="Repayment plans" description="Break a large balance into manageable installments."
        actions={<Button onClick={() => setOpen(true)}><Plus size={16} /> Create plan</Button>} />

      {plans.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No repayment plans yet"
          description="Turn a large balance into weekly, bi-weekly or monthly installments."
          action={<Button onClick={() => setOpen(true)}>Create a plan</Button>} />
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => {
            const installments = plan.installments || [];
            const paid = installments.filter((i) => i.status === 'paid').reduce((s, i) => s + (i.amount || 0), 0);
            const total = plan.totalAmount ?? installments.reduce((s, i) => s + (i.amount || 0), 0);
            const outstanding = Math.max(0, total - paid);
            const missed = installments.filter((i) => i.status === 'missed').length;
            const done = installments.filter((i) => i.status === 'paid').length;
            const isActive = (plan.status ?? 'active').toLowerCase() === 'active';
            return (
              <div key={plan.id} className="rounded-lg border border-line bg-paper p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg text-ink">{plan.name ?? plan.title ?? 'Plan'}</h3>
                    <p className="text-sm text-muted mt-0.5">
                      {plan.frequency} · {installments.length} installment{installments.length === 1 ? '' : 's'}
                      {plan.status ? ` · ${plan.status}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs uppercase tracking-wider text-muted">Outstanding</p>
                    <p className="font-display text-xl tabular text-ink">{formatNaira(outstanding)}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div><p className="text-xs text-muted">Total</p><p className="tabular">{formatNaira(total)}</p></div>
                  <div><p className="text-xs text-muted">Paid</p><p className="tabular text-success">{formatNaira(paid)}</p></div>
                  <div><p className="text-xs text-muted">Completed</p><p className="tabular">{done}/{installments.length}</p></div>
                  <div><p className="text-xs text-muted">Missed</p><p className={cn('tabular', missed > 0 ? 'text-danger' : 'text-muted')}>{missed}</p></div>
                </div>

                <div className="mt-4 space-y-1.5">
                  {installments.map((i, idx) => (
                    <div key={i.id ?? idx} className="flex items-center justify-between text-sm py-1.5 border-b border-line last:border-0">
                      <div className="flex items-center gap-3">
                        <span className="text-muted tabular w-6">{i.number ?? idx + 1}.</span>
                        <span className="tabular">{formatNaira(i.amount || 0)}</span>
                        <span className="text-xs text-muted">· {formatDate(i.dueDate)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Status tone={i.status === 'paid' ? 'paid' : i.status === 'missed' ? 'overdue' : 'upcoming'}>
                          {i.status === 'paid' ? 'Paid' : i.status === 'missed' ? 'Missed' : 'Upcoming'}
                        </Status>
                        {i.status !== 'paid' && isActive && (
                          <button
                            onClick={() => payInstallmentMutation.mutate({
                              planId: plan.id,
                              installmentId: i.id,
                              amount: i.amount,
                            })}
                            className="text-xs text-accent hover:underline flex items-center gap-1"
                            disabled={payInstallmentMutation.isPending}
                          >
                            <Check size={12} /> Pay
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {isActive && (
                  <div className="mt-4 pt-4 border-t border-line flex justify-end">
                    <Button variant="ghost" size="sm"
                      onClick={() => cancelMutation.mutate(plan.id)}
                      disabled={cancelMutation.isPending}>
                      <X size={14} /> Cancel plan
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create a repayment plan" description="Split an open debt into installments.">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <Field label="Debt" required error={errors.transactionId?.message}
            hint="Only open debts with a remaining balance are listed.">
            <Select {...register('transactionId')}>
              <option value="">Choose a debt…</option>
              {openDebts.map((d) => (
                <option key={d.id} value={d.id}>
                  {(d.counterpartyName ?? d.customerName ?? d.supplierName ?? 'Debt')} — {formatNaira(d.remaining ?? 0)} remaining
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Plan title" required error={errors.title?.message}>
            <Input placeholder="e.g. Fabric purchase plan" {...register('title')} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Number of installments" required error={errors.installments?.message}>
              <Input type="number" min="2" max="52" {...register('installments')} />
            </Field>
            <Field label="Frequency" required>
              <Select {...register('frequency')}>
                <option value="weekly">Weekly</option>
                <option value="biWeekly">Every 2 weeks</option>
                <option value="monthly">Monthly</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes (optional)">
            <Input {...register('notes')} />
          </Field>
          {createMutation.error && (
            <p className="text-sm text-danger" role="alert">{createMutation.error.message}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating…' : 'Create plan'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
