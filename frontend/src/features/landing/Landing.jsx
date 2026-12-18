import { Link } from 'react-router-dom';
import { useState } from 'react';
import { ArrowRight, CreditCard, MessageSquareText, Check, Minus, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui';
import { HeroPreview } from './HeroPreview';
import { formatNaira } from '../../lib/utils';

export function Landing() {
  return (
    <>
      <Hero />
      <FeatureSections />
      <HowItWorks />
      <FAQ />
      <FinalCTA />
    </>
  );
}

function Hero() {
  return (
    <section className="mx-auto max-w-page px-4 sm:px-6 pt-12 sm:pt-20 pb-16 sm:pb-24">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-10 lg:gap-16 items-center">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.05] tracking-[-0.02em] text-ink">
            Know who owes you.{' '}
            <span className="italic text-accent">Know what you owe.</span>{' '}
            Stay in control.
          </h1>
          <p className="mt-6 text-lg text-muted measure">
            LManage helps you track customer debts, manage supplier payments
            and make better business decisions with a clearer picture of your money.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup"><Button size="lg">Get started <ArrowRight size={16} /></Button></Link>
            <a href="#product"><Button variant="outline" size="lg">Explore LManage</Button></a>
          </div>
          <p className="mt-6 text-sm text-muted">Built for traders and small business owners across Nigeria.</p>
        </div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <HeroPreview />
        </motion.div>
      </div>
    </section>
  );
}

function FeatureSections() {
  return (
    <section id="product" className="border-t border-line">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl leading-tight text-ink">
            Every customer balance,<br />clear as day.
          </h2>
          <p className="mt-4 text-muted measure">
            Record a credit sale in seconds. See how much each customer owes,
            when payment is due, and what you have already collected.
          </p>
          <ul className="mt-6 space-y-2.5 text-sm">
            {['Running balance per customer', 'Due-date tracking', 'Partial and full repayments'].map((t) => (
              <li key={t} className="flex gap-2.5 items-start">
                <Check size={16} className="text-accent mt-0.5 shrink-0" />
                <span className="text-ink">{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <PreviewCard>
          <p className="text-xs font-medium text-ink mb-3">Customers</p>
          {[
            { n: 'Adaeze Okonkwo', b: 180000, d: 'Due in 15 days' },
            { n: 'Chinedu Okafor', b: 230000, d: 'Due in 20 days' },
            { n: 'Tunde Bakare', b: 120000, d: '15 days overdue', overdue: true },
            { n: 'Aisha Mohammed', b: 120000, d: 'Due in 18 days' },
          ].map((c) => (
            <div key={c.n} className="flex items-center justify-between py-2.5 border-b border-line last:border-0">
              <div>
                <p className="text-sm text-ink">{c.n}</p>
                <p className={`text-xs ${c.overdue ? 'text-danger' : 'text-muted'}`}>{c.d}</p>
              </div>
              <span className="text-sm tabular font-medium text-ink">{formatNaira(c.b)}</span>
            </div>
          ))}
        </PreviewCard>
      </div>

      <div className="bg-surface border-y border-line">
        <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="lg:order-2">
            <h2 className="font-display text-3xl sm:text-4xl leading-tight text-ink">
              What you owe suppliers,<br />in one place.
            </h2>
            <p className="mt-4 text-muted measure">
              Track purchases made on credit and know when each supplier
              payment is due.
            </p>
          </div>
          <div className="lg:order-1">
            <PreviewCard>
              <p className="text-xs font-medium text-ink mb-3">Suppliers</p>
              {[
                { n: 'Lagos Wholesale Mart', b: 200000, d: 'Due in 10 days' },
                { n: 'Chief Emeka Supplies', b: 120000, d: 'Due in 3 days', soon: true },
                { n: 'Balogun Textiles', b: 80000, d: 'Due in 20 days' },
              ].map((s) => (
                <div key={s.n} className="flex items-center justify-between py-2.5 border-b border-line last:border-0">
                  <div>
                    <p className="text-sm text-ink">{s.n}</p>
                    <p className={`text-xs ${s.soon ? 'text-warning' : 'text-muted'}`}>{s.d}</p>
                  </div>
                  <span className="text-sm tabular font-medium text-ink">{formatNaira(s.b)}</span>
                </div>
              ))}
            </PreviewCard>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-lg border border-line bg-paper p-8">
            <div className="flex items-center gap-2 text-ink">
              <CreditCard size={18} className="text-accent" />
              <h3 className="font-display text-xl">Credit, understood</h3>
            </div>
            <p className="mt-3 text-sm text-muted">
              A private score built from your own transaction history. Not a credit bureau.
            </p>
            <div className="mt-6 space-y-3">
              {[
                { n: 'Funmi Adeyemi', s: 750, limit: 150000, used: 0 },
                { n: 'Adaeze Okonkwo', s: 720, limit: 300000, used: 180000 },
                { n: 'Tunde Bakare', s: 610, limit: 200000, used: 120000 },
              ].map((c) => (
                <div key={c.n} className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-ink truncate">{c.n}</p>
                    <div className="mt-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${(c.used / c.limit) * 100}%` }} />
                    </div>
                  </div>
                  <span className="text-xs tabular text-muted shrink-0">{c.s}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-line bg-paper p-8 flex flex-col">
            <div className="flex items-center gap-2 text-ink">
              <MessageSquareText size={18} className="text-accent" />
              <h3 className="font-display text-xl">Ask about your money</h3>
            </div>
            <p className="mt-3 text-sm text-muted">
              The AI Debt Advisor answers questions about your business based on what you have recorded.
            </p>
            <div className="mt-6 space-y-2.5 text-sm flex-1">
              <div className="ml-auto max-w-[85%] bg-surface-2 rounded-lg rounded-tr-sm px-3 py-2 text-ink">
                Which customers have overdue payments?
              </div>
              <div className="max-w-[90%] bg-accent/10 text-ink rounded-lg rounded-tl-sm px-3 py-2">
                Tunde Bakare owes N120,000 - 15 days past due. Last payment was 20 days ago.
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PreviewCard({ children }) {
  return (
    <div className="rounded-lg border border-line bg-paper p-5 shadow-[0_1px_2px_rgba(20,24,31,0.03)]">
      {children}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { n: 1, t: 'Add your people', d: 'Customers and suppliers. Permanent or one-time.' },
    { n: 2, t: 'Record the credit', d: 'Amount, description and due date.' },
    { n: 3, t: 'Log repayments', d: 'Full or partial. Balances update automatically.' },
    { n: 4, t: 'Use the numbers', d: 'See what is owed and where to follow up.' },
  ];
  return (
    <section id="how" className="border-t border-line">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24">
        <h2 className="font-display text-3xl sm:text-4xl text-ink max-w-2xl">
          Four steps, and the record keeps itself.
        </h2>
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map((s) => (
            <div key={s.n}>
              <span className="font-display text-5xl text-accent/40 tabular">{s.n}</span>
              <h3 className="mt-4 font-display text-lg text-ink">{s.t}</h3>
              <p className="mt-2 text-sm text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FAQ() {
  const [open, setOpen] = useState(0);
  const faqs = [
    { q: 'Do I need to set up a profile for every customer?',
      a: 'No. You can record a one-time customer with just a name and convert them to a permanent profile later.' },
    { q: 'Is the customer credit score a real credit bureau score?',
      a: 'No. It is a private indicator based on your own transactions.' },
    { q: 'Can I record partial payments?',
      a: 'Yes. Every transaction shows the original, paid, and remaining amounts.' },
    { q: 'What happens if I use one-time records often?',
      a: 'You can convert any one-time customer or supplier to permanent without losing history.' },
  ];
  return (
    <section id="faq" className="border-t border-line bg-surface">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-10">
        <h2 className="font-display text-3xl sm:text-4xl text-ink">Questions,<br />answered.</h2>
        <div className="divide-y divide-line">
          {faqs.map((f, i) => {
            const isOpen = open === i;
            return (
              <div key={f.q} className="py-4">
                <button onClick={() => setOpen(isOpen ? -1 : i)}
                  className="w-full flex items-start justify-between gap-4 text-left py-1" aria-expanded={isOpen}>
                  <span className="font-medium text-ink">{f.q}</span>
                  <span className="text-muted shrink-0 mt-0.5">
                    {isOpen ? <Minus size={16} /> : <Plus size={16} />}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }} className="overflow-hidden">
                      <p className="pt-2 text-sm text-muted measure">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FinalCTA() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-20 sm:py-28">
        <div className="rounded-lg bg-ink text-paper p-10 sm:p-16 max-w-3xl">
          <h2 className="font-display text-3xl sm:text-4xl leading-tight text-paper">
            Stop carrying balances in your head.
          </h2>
          <p className="mt-4 text-paper/70 max-w-md">
            Set up LManage in a few minutes. Record your first credit sale today.
          </p>
          <Link to="/signup" className="inline-block mt-8">
            <Button size="lg" className="bg-accent-bright text-ink hover:bg-accent-bright/90">
              Get started <ArrowRight size={16} />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}