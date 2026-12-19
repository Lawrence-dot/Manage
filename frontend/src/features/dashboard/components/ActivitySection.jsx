// src/features/dashboard/components/ActivitySection.jsx
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { ActivityCard } from './ActivityCard';
import { COLORS } from '../dashboardHelpers';

export function ActivitySection({
  period,
  creditGiven,
  collected,
  creditReceived,
  supplierPaid,
  errors = {},
}) {
  const anyError =
    errors.receivables || errors.payables || errors.collections || errors.supplierPayments;

  return (
    <section className="mt-8">
      <h2 className="text-xs font-medium uppercase tracking-wider text-muted mb-3">
        Activity · {period}
      </h2>

      {anyError && (
        <div className="mb-3 rounded-md border border-danger/30 bg-danger/5 px-4 py-2 text-xs text-danger space-y-1">
          {errors.receivables && <p>Receivables report: {errors.receivables}</p>}
          {errors.payables && <p>Payables report: {errors.payables}</p>}
          {errors.collections && <p>Collections report: {errors.collections}</p>}
          {errors.supplierPayments && <p>Supplier payments report: {errors.supplierPayments}</p>}
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ActivityCard
          label="Credit given"
          value={creditGiven.total}
          count={creditGiven.count}
          color={COLORS.blue}
          icon={ArrowUpRight}
        />
        <ActivityCard
          label="Payments received"
          value={collected.total}
          count={collected.count}
          color={COLORS.mint}
          icon={ArrowDownRight}
        />
        <ActivityCard
          label="Credit received"
          value={creditReceived.total}
          count={creditReceived.count}
          color={COLORS.warning}
          icon={ArrowDownRight}
        />
        <ActivityCard
          label="Supplier payments"
          value={supplierPaid.total}
          count={supplierPaid.count}
          color={COLORS.accent}
          icon={ArrowUpRight}
        />
      </div>
    </section>
  );
}