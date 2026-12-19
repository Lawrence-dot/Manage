// src/features/landing/HeroPreview.jsx
import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';
import { AnimatedCounter } from '../../components/ui';
import { formatNaira } from '../../lib/utils';

const months = [
  { m: 'May', v: 120000 },
  { m: 'Jun', v: 180000 },
  { m: 'Jul', v: 150000 },
  { m: 'Aug', v: 240000 },
  { m: 'Sep', v: 210000 },
  { m: 'Oct', v: 285000 },
];

const EASE = [0.22, 1, 0.36, 1];

export function HeroPreview() {
  const max = Math.max(...months.map((m) => m.v));

  return (
    <div className="rounded-lg border border-line bg-paper overflow-hidden shadow-[0_1px_2px_rgba(20,24,31,0.04),0_8px_24px_-12px_rgba(20,24,31,0.08)]">
      {/* Window chrome */}
      <div className="flex items-center gap-2 h-9 px-3 border-b border-line bg-surface-2">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
        </div>
        <span className="text-xs text-muted ml-2">lmanage.app/dashboard</span>
      </div>

      <div className="flex text-[11px]">
        {/* Mini sidebar */}
        <div className="hidden sm:block w-32 border-r border-line bg-surface p-3 space-y-1.5">
          <p className="font-display text-xs text-ink mb-3">LManage</p>
          {['Dashboard', 'Customers', 'Suppliers', 'Debts', 'Credit', 'Reports'].map((l, i) => (
            <div
              key={l}
              className={`px-2 py-1 rounded ${i === 0 ? 'bg-paper text-ink font-medium' : 'text-muted'}`}
            >
              {l}
            </div>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 p-4 min-w-0">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-sm text-ink">Dashboard</p>
            <p className="text-[10px] text-muted">Good morning, Chiamaka</p>
          </div>

          {/* Stat cards with animated counters */}
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <motion.div
              className="rounded-md border border-line p-2.5"
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1, ease: EASE }}
            >
              <p className="text-[9px] uppercase tracking-wider text-muted">Receivables</p>
              <p className="mt-0.5 font-display text-base tabular text-ink">
                <AnimatedCounter to={650000} format={formatNaira} duration={1.2} />
              </p>
              <p className="text-[9px] text-success mt-0.5">5 customers owe</p>
            </motion.div>
            <motion.div
              className="rounded-md border border-line p-2.5"
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.2, ease: EASE }}
            >
              <p className="text-[9px] uppercase tracking-wider text-muted">Payables</p>
              <p className="mt-0.5 font-display text-base tabular text-ink">
                <AnimatedCounter to={400000} format={formatNaira} duration={1.2} delay={0.1} />
              </p>
              <p className="text-[9px] text-muted mt-0.5">3 suppliers</p>
            </motion.div>
          </div>

          {/* Collections chart with growing bars */}
          <motion.div
            className="mt-3 rounded-md border border-line p-3"
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3, ease: EASE }}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-medium text-ink">Collections</p>
              <span className="text-[9px] text-success flex items-center gap-0.5">
                <TrendingUp size={10} /> +32% MoM
              </span>
            </div>
            <div className="flex items-end gap-1.5 h-16">
              {months.map((m, i) => (
                <div key={m.m} className="flex-1 flex flex-col items-center gap-1">
                  <motion.div
                    className={`w-full rounded-t ${i === months.length - 1 ? 'bg-accent' : 'bg-accent/25'}`}
                    style={{
                      height: `${(m.v / max) * 100}%`,
                      transformOrigin: 'bottom',
                    }}
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true, amount: 0.5 }}
                    transition={{
                      duration: 0.8,
                      delay: 0.4 + i * 0.08,
                      ease: EASE,
                    }}
                  />
                  <span className="text-[8px] text-muted">{m.m}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Recent activity list */}
          <motion.div
            className="mt-3 space-y-1"
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.4, ease: EASE }}
          >
            <p className="text-[10px] font-medium text-ink">Recent activity</p>
            {[
              { name: 'Chinedu Okafor', amount: 20000, time: 'Today' },
              { name: 'Tunde Bakare', amount: 30000, time: '2 days ago' },
              { name: 'Aisha Mohammed', amount: 40000, time: '3 days ago' },
            ].map((r, i) => (
              <motion.div
                key={r.name}
                className="flex items-center justify-between py-1 border-b border-line last:border-0"
                initial={{ opacity: 0, x: -8 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.6 + i * 0.1, ease: EASE }}
              >
                <div className="min-w-0">
                  <p className="text-[10px] text-ink truncate">{r.name}</p>
                  <p className="text-[9px] text-muted">{r.time}</p>
                </div>
                <span className="text-[10px] tabular text-success">
                  +{formatNaira(r.amount)}
                </span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </div>
  );
}