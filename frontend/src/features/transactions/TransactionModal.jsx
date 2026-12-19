
import { useState, useMemo } from 'react';
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal, Button, Field, Input, Textarea, SearchInput } from '../../components/ui';
import { transactionsService } from '../../services/transactions';
import { customersService } from '../../services/customers';
import { suppliersService } from '../../services/suppliers';
import { cn, offsetDate } from '../../lib/utils';
import { Check, UserPlus, Users, User } from 'lucide-react';

const schema = z.object({
  amount: z.coerce.number().positive('Enter an amount greater than zero'),
  description: z.string().min(2, 'Describe what this is for'),
  date: z.string().min(1, 'Pick a date'),
  dueDate: z.string().min(1, 'Pick a due date'),
  notes: z.string().optional(),
});

export function TransactionModal({ open, onClose, kind }) {
  const isCustomer = kind === 'customer-credit';
  const queryClient = useQueryClient();
  const [mode, setMode] = useState('existing');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [search, setSearch] = useState('');
  const [phoneError, setPhoneError] = useState('');

  const partiesQuery = useQuery({
    queryKey: [isCustomer ? 'customers' : 'suppliers'],
    queryFn: isCustomer ? customersService.list : suppliersService.list,
    enabled: open,
  });

  const parties = partiesQuery.data || [];

  const filtered = useMemo(
    () => parties.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())),
    [parties, search]
  );

  const { register, handleSubmit, formState: { errors }, reset } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: '',
      description: '',
      date: offsetDate(0),
      dueDate: offsetDate(30),
      notes: '',
    },
  });

  const mutation = useMutation({
    mutationFn: async (values) => {
      let partyId;

      if (mode === 'existing') {
        if (!selectedPartyId) throw new Error('Choose who this is for');
        partyId = selectedPartyId;
      } else {
        if (!newName.trim() && mode === 'new') {
          throw new Error('Enter a name');
        }

        if (!newPhone.trim()) {
          throw new Error('Phone number is required');
        }

        const party = isCustomer
          ? await customersService.create({
              name: newName.trim() || 'One-time customer',
              phone: newPhone.trim(),
              permanent: mode === 'new',
            })
          : await suppliersService.create({
              name: newName.trim() || 'One-time supplier',
              phone: newPhone.trim(),
              permanent: mode === 'new',
            });

        partyId = party.id;
      }

      return transactionsService.create({
        kind,
        amount: values.amount,
        description: values.description,
        date: values.date,
        dueDate: values.dueDate,
        notes: values.notes || '',
        [isCustomer ? 'customerId' : 'supplierId']: partyId,
      });
    },

    onSuccess: () => {
      queryClient.invalidateQueries();
      reset();
      setMode('existing');
      setSelectedPartyId('');
      setNewName('');
      setNewPhone('');
      setSearch('');
      setPhoneError('');
      onClose();
    },
  });

  const handlePhoneChange = (e) => {
    setNewPhone(e.target.value);
    if (e.target.value.trim()) setPhoneError('');
  };

  const handleFormSubmit = (values) => {
    if (mode !== 'existing' && !newPhone.trim()) {
      setPhoneError('Phone number is required');
      return;
    }

    setPhoneError('');
    mutation.mutate(values);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isCustomer ? 'Record a credit sale' : 'Record a credit purchase'}
      description={
        isCustomer
          ? 'Record money a customer owes you.'
          : 'Record money you owe a supplier.'
      }
      size="lg"
    >
      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-5">
        <div>
          <p className="block text-sm font-medium text-ink mb-2">
            Who is this {isCustomer ? 'customer' : 'supplier'}?
          </p>

          <div className="grid grid-cols-3 gap-2">
            {[
              { key: 'existing', label: 'Existing', icon: Users },
              { key: 'new', label: 'New permanent', icon: UserPlus },
              { key: 'one-time', label: 'One-time', icon: User },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setPhoneError('');
                }}
                className={cn(
                  'flex flex-col items-center gap-1.5 px-3 py-3 rounded-md border text-sm min-h-[64px]',
                  mode === key
                    ? 'border-accent bg-accent/5 text-ink'
                    : 'border-line bg-paper text-muted hover:text-ink'
                )}
                aria-pressed={mode === key}
              >
                <Icon size={18} strokeWidth={1.75} />
                <span className="text-xs">{label}</span>
              </button>
            ))}
          </div>

          {mode === 'existing' && (
            <div className="mt-4">
              {parties.length === 0 ? (
                <p className="text-sm text-muted">
                  No {isCustomer ? 'customers' : 'suppliers'} yet. Use New permanent or One-time.
                </p>
              ) : (
                <>
                  <SearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder="Search..."
                  />

                  <div className="mt-2 max-h-40 overflow-y-auto border border-line rounded-md divide-y divide-line">
                    {filtered.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPartyId(p.id)}
                        className={cn(
                          'w-full text-left px-3 py-2.5 flex items-center gap-2',
                          selectedPartyId === p.id
                            ? 'bg-accent/5'
                            : 'hover:bg-surface'
                        )}
                      >
                        <span className="flex-1 text-sm text-ink">{p.name}</span>
                        {p.type === 'one-time' && (
                          <span className="text-xs text-muted">one-time</span>
                        )}
                        {selectedPartyId === p.id && (
                          <Check size={16} className="text-accent" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {(mode === 'new' || mode === 'one-time') && (
            <div className="mt-4 space-y-3">
              <Field
                label={mode === 'one-time' ? 'Name (optional)' : 'Full name or business name'}
                required={mode === 'new'}
              >
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </Field>

              <Field label="Phone number" required error={phoneError}>
                <Input
                  type="tel"
                  value={newPhone}
                  onChange={handlePhoneChange}
                  placeholder="Enter phone number"
                  required
                />
              </Field>
            </div>
          )}
        </div>

        <div className="border-t border-line pt-5 grid sm:grid-cols-2 gap-4">
          <Field label="Amount" required error={errors.amount?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="100"
              {...register('amount')}
            />
          </Field>

          <Field label="Date" required error={errors.date?.message}>
            <Input type="date" {...register('date')} />
          </Field>

          <Field label="Description" required error={errors.description?.message}>
            <Input {...register('description')} />
          </Field>

          <Field label="Due date" required error={errors.dueDate?.message}>
            <Input type="date" {...register('dueDate')} />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Notes (optional)">
              <Textarea {...register('notes')} />
            </Field>
          </div>
        </div>

        {mutation.error && (
          <p className="text-sm text-danger" role="alert">
            {mutation.error.message}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>

          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending
              ? 'Saving...'
              : isCustomer
                ? 'Record credit sale'
                : 'Record credit purchase'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
