import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from 'recharts';
import { NairaTooltip } from './NairaTooltip';
import { formatNaira } from '../../../lib/utils';

export function DebtAgingChart({ data }) {
  const isEmpty = data.every((a) => a.total === 0);

  return (
    <div className="lg:col-span-2 rounded-lg border border-line bg-paper p-5">
      <div className="flex items-baseline justify-between mb-4">
        <h2 className="font-display text-lg text-ink">Debt aging</h2>
        <span className="text-xs text-muted">How old your receivables are</span>
      </div>
      {isEmpty ? (
        <p className="text-sm text-muted py-8 text-center">
          Nothing outstanding right now.
        </p>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
              <CartesianGrid stroke="var(--line)" horizontal={false} />
              <XAxis
                type="number" stroke="var(--muted)" fontSize={12}
                tickLine={false} axisLine={false}
                tickFormatter={(v) => formatNaira(v, { compact: true })}
              />
              <YAxis
                type="category" dataKey="label" stroke="var(--muted)" fontSize={12}
                tickLine={false} axisLine={false} width={90}
              />
              <Tooltip content={<NairaTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
              <Bar dataKey="total" name="Outstanding" radius={[0, 4, 4, 0]}>
                {data.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}