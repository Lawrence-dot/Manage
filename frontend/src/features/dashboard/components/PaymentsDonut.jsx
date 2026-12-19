// src/features/dashboard/components/PaymentsDonut.jsx
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { NairaTooltip } from './NairaTooltip';
import { formatNaira } from '../../../lib/utils';

export function PaymentsDonut({ data, hasCredit, collectionRatio }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <h2 className="font-display text-lg text-ink mb-4">Payments vs new credit</h2>
      {data.length === 0 ? (
        <p className="text-sm text-muted py-8 text-center">
          No activity in this period.
        </p>
      ) : (
        <>
          <div className="relative h-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  innerRadius={48}
                  outerRadius={70}
                  paddingAngle={2}
                  stroke="none"
                >
                  {data.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<NairaTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <p className="font-display text-2xl tabular text-ink">
                  {hasCredit ? `${collectionRatio}%` : '—'}
                </p>
                <p className="text-xs text-muted">collected</p>
              </div>
            </div>
          </div>
          <div className="mt-4 space-y-1.5 text-sm">
            {data.map((d, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                  {d.name}
                </span>
                <span className="tabular text-ink">{formatNaira(d.value)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}