import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Settings2 } from 'lucide-react';
import { NairaTooltip } from './NairaTooltip';
import { formatNaira } from '../../../lib/utils';

export function CreditUtilisationCard({ data, rate, hasLimits, onManageLimits }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="font-display text-lg text-ink">Credit utilisation</h2>
        <button
          onClick={onManageLimits}
          className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
        >
          <Settings2 size={12} />
          Manage limits
        </button>
      </div>

      {!hasLimits ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted mb-4">No credit limits set yet.</p>
          <button
            onClick={onManageLimits}
            className="text-xs text-accent hover:underline"
          >
            Set the first credit limit
          </button>
        </div>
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
                <p className="font-display text-2xl tabular text-ink">{rate}%</p>
                <p className="text-xs text-muted">used</p>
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