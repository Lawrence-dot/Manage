// src/features/dashboard/components/CashFlowChart.jsx
import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import { NairaTooltip } from './NairaTooltip';
import { COLORS } from '../dashboardHelpers';
import { formatNaira } from '../../../lib/utils';

export function CashFlowChart({
  data,
  period,
  onTryAllTime,
  showAllTimeButton = true,
}) {
  const hasValues = data.some(
    (m) =>
      (m.newReceivables || 0) > 0 ||
      (m.customerCollections || 0) > 0 ||
      (m.newPayables || 0) > 0 ||
      (m.supplierPayments || 0) > 0
  );

  return (
    <div className="lg:col-span-2 rounded-lg border border-line bg-white p-5">
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="font-display text-lg text-ink">Cash flow</h2>
        <span className="text-xs text-muted">{period}</span>
      </div>

      {data.length === 0 || !hasValues ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted mb-2">
            {data.length === 0
              ? 'No cash flow data for this period.'
              : `${data.length} month${data.length === 1 ? '' : 's'} returned but no credit or payments.`}
          </p>
          {showAllTimeButton && onTryAllTime && (
            <button
              onClick={onTryAllTime}
              className="text-xs text-accent hover:underline"
            >
              Try "All time" instead
            </button>
          )}
        </div>
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="month" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis
                stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false}
                tickFormatter={(v) => formatNaira(v, { compact: true })}
              />
              <Tooltip content={<NairaTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
              <Bar dataKey="newReceivables" name="Credit given" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
              <Bar dataKey="customerCollections" name="Payments in" fill={COLORS.mint} radius={[4, 4, 0, 0]} />
              <Bar dataKey="newPayables" name="Credit received" fill={COLORS.warning} radius={[4, 4, 0, 0]} />
              <Bar dataKey="supplierPayments" name="Supplier payments" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}