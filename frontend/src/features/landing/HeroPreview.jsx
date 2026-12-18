import { formatNaira } from '../../lib/utils';
import { TrendingUp } from 'lucide-react';

const months = [
  { m: 'May', v: 120000 }, { m: 'Jun', v: 180000 }, { m: 'Jul', v: 150000 },
  { m: 'Aug', v: 240000 }, { m: 'Sep', v: 210000 }, { m: 'Oct', v: 285000 },
];

export function HeroPreview() {
  const max = Math.max(...months.map((m) => m.v));
  return (
    <div className="rounded-lg border border-line bg-paper overflow-hidden shadow-[0_1px_2px_rgba(20,24,31,0.04),0_8px_24px_-12px_rgba(20,24,31,0.08)]">
      <div className="flex items-center gap-2 h-9 px-3 border-b border-line bg-surface-2">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
        </div>
        <span className="text-xs text-muted ml-2">lmanage.app/dashboard</span>
      </div>
      <div className="flex text-[11px]">
        <div className="hidden sm:block w-32 border-r border-line bg-surface p-3 space-y-1.5">
          <p className="font-display text-xs text-ink mb-3">LManage</p>
          {['Dashboard', 'Customers', 'Suppliers', 'Debts', 'Credit', 'Reports'].map((l, i) => (
            <div key={l} className={`px-2 py-1 rounded ${i === 0 ? 'bg-paper text-ink font-medium' : 'text-muted'}`}>{l}</div>
          ))}
        </div>
        <div className="flex-1 p-4 min-w-0">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-sm text-ink">Dashboard</p>
            <p className="text-[10px] text-muted">Good morning, Chiamaka</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-md border border-line p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-muted">Receivables</p>
              <p className="mt-0.5 font-display text-base tabular text-ink">N650,000</p>
              <p className="text-[9px] text-success mt-0.5">5 customers owe</p>
            </div>
            <div className="rounded-md border border-line p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-muted">Payables</p>
              <p className="mt-0.5 font-display text-base tabular text-ink">N400,000</p>
              <p className="text-[9px] text-muted mt-0.5">3 suppliers</p>
            </div>
          </div>
          <div className="mt-3 rounded-md border border-line p-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-medium text-ink">Collections</p>
              <span className="text-[9px] text-success flex items-center gap-0.5"><TrendingUp size={10} /> +32% MoM</span>
            </div>
            <div className="flex items-end gap-1.5 h-16">
              {months.map((m, i) => (
                <div key={m.m} className="flex-1 flex flex-col items-center gap-1">
                  <div className={`w-full rounded-t ${i === months.length - 1 ? 'bg-accent' : 'bg-accent/25'}`}
                    style={{ height: `${(m.v / max) * 100}%` }} />
                  <span className="text-[8px] text-muted">{m.m}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 space-y-1">
            <p className="text-[10px] font-medium text-ink">Recent activity</p>
            {[
              { name: 'Chinedu Okafor', amount: 20000, time: 'Today' },
              { name: 'Tunde Bakare', amount: 30000, time: '2 days ago' },
              { name: 'Aisha Mohammed', amount: 40000, time: '3 days ago' },
            ].map((r) => (
              <div key={r.name} className="flex items-center justify-between py-1 border-b border-line last:border-0">
                <div className="min-w-0">
                  <p className="text-[10px] text-ink truncate">{r.name}</p>
                  <p className="text-[9px] text-muted">{r.time}</p>
                </div>
                <span className="text-[10px] tabular text-success">+{formatNaira(r.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}