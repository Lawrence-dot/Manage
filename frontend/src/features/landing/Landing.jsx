// src/features/landing/Landing.jsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, CreditCard, MessageSquareText, Check, Minus, Plus,
} from 'lucide-react';
import {
  motion, AnimatePresence, MotionConfig, useScroll, useSpring,
} from 'framer-motion';
import { Button, Reveal, RevealList, RevealItem } from '../../components/ui';
import { HeroPreview } from './HeroPreview';
import { formatNaira } from '../../lib/utils';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

const EASE = [0.22, 1, 0.36, 1];

export function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <ScrollProgress />
      <Hero />
      <FeatureSections />
      <HowItWorks />
      <FAQ />
      <FinalCTA />
    </MotionConfig>
  );
}

/* --------------------------- scroll progress --------------------------- */

function ScrollProgress() {
  const prefersReduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  if (prefersReduced) return null;

  return (
    <motion.div
      className="fixed top-0 left-0 right-0 h-0.5 bg-accent origin-left z-[60] pointer-events-none"
      style={{ scaleX }}
    />
  );
}

/* --------------------------- hero --------------------------- */

function Hero() {
  return (
    <section className="mx-auto max-w-page px-4 sm:px-6 pt-12 sm:pt-20 pb-16 sm:pb-24">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-10 lg:gap-16 items-center">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.1 } },
          }}
        >
          <motion.h1
            className="font-display text-4xl sm:text-5xl lg:text-6xl leading-[1.05] tracking-[-0.02em] text-ink"
            variants={{
              hidden: { opacity: 0, y: 24 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
            }}
          >
            Know who owes you.{' '}
            <span className="italic text-accent">Know what you owe.</span>{' '}
            Stay in control.
          </motion.h1>

          <motion.p
            className="mt-6 text-lg text-muted measure"
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
            }}
          >
            LManage helps you track customer debts, manage supplier payments
            and make better business decisions with a clearer picture of your money.
          </motion.p>

          <motion.div
            className="mt-8 flex flex-wrap gap-3"
            variants={{
              hidden: { opacity: 0, y: 16 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
            }}
          >
            <Link to="/signup">
              <Button size="lg">
                Get started <ArrowRight size={16} />
              </Button>
            </Link>
            <a href="#product">
              <Button variant="outline" size="lg">Explore LManage</Button>
            </a>
          </motion.div>

          <motion.p
            className="mt-6 text-sm text-muted"
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { duration: 0.5 } },
            }}
          >
            Built for traders and small business owners across Nigeria.
          </motion.p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.15, ease: EASE }}
        >
          <HeroPreview />
        </motion.div>
      </div>
    </section>
  );
}

/* --------------------------- features --------------------------- */

function FeatureSections() {
  return (
    <section id="product" className="border-t border-line">
      {/* Customers */}
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl leading-tight text-ink">
            Every customer balance,<br />clear as day.
          </h2>
          <p className="mt-4 text-muted measure">
            Record a credit sale in seconds. See how much each customer owes,
            when payment is due, and what you have already collected.
          </p>
          <RevealList className="mt-6 space-y-2.5 text-sm">
            {[
              'Running balance per customer',
              'Due-date tracking',
              'Partial and full repayments',
            ].map((t) => (
              <RevealItem key={t} className="flex gap-2.5 items-start">
                <Check size={16} className="text-accent mt-0.5 shrink-0" />
                <span className="text-ink">{t}</span>
              </RevealItem>
            ))}
          </RevealList>
        </Reveal>

        <Reveal delay={0.15} x={24} y={0}>
          <PreviewCard>
            <p className="text-xs font-medium text-ink mb-3">Customers</p>
            <RevealList>
              {[
                { n: 'Adaeze Okonkwo', b: 180000, d: 'Due in 15 days' },
                { n: 'Chinedu Okafor', b: 230000, d: 'Due in 20 days' },
                { n: 'Tunde Bakare', b: 120000, d: '15 days overdue', overdue: true },
                { n: 'Aisha Mohammed', b: 120000, d: 'Due in 18 days' },
              ].map((c) => (
                <RevealItem
                  key={c.n}
                  className="flex items-center justify-between py-2.5 border-b border-line last:border-0"
                >
                  <div>
                    <p className="text-sm text-ink">{c.n}</p>
                    <p className={`text-xs ${c.overdue ? 'text-danger' : 'text-muted'}`}>
                      {c.d}
                    </p>
                  </div>
                  <span className="text-sm tabular font-medium text-ink">
                    {formatNaira(c.b)}
                  </span>
                </RevealItem>
              ))}
            </RevealList>
          </PreviewCard>
        </Reveal>
      </div>

      {/* Suppliers */}
      <div className="bg-surface border-y border-line">
        <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <Reveal className="lg:order-2">
            <h2 className="font-display text-3xl sm:text-4xl leading-tight text-ink">
              What you owe suppliers,<br />in one place.
            </h2>
            <p className="mt-4 text-muted measure">
              Track purchases made on credit and know when each supplier
              payment is due.
            </p>
          </Reveal>

          <Reveal delay={0.15} x={-24} y={0} className="lg:order-1">
            <PreviewCard>
              <p className="text-xs font-medium text-ink mb-3">Suppliers</p>
              <RevealList>
                {[
                  { n: 'Lagos Wholesale Mart', b: 200000, d: 'Due in 10 days' },
                  { n: 'Chief Emeka Supplies', b: 120000, d: 'Due in 3 days', soon: true },
                  { n: 'Balogun Textiles', b: 80000, d: 'Due in 20 days' },
                ].map((s) => (
                  <RevealItem
                    key={s.n}
                    className="flex items-center justify-between py-2.5 border-b border-line last:border-0"
                  >
                    <div>
                      <p className="text-sm text-ink">{s.n}</p>
                      <p className={`text-xs ${s.soon ? 'text-warning' : 'text-muted'}`}>
                        {s.d}
                      </p>
                    </div>
                    <span className="text-sm tabular font-medium text-ink">
                      {formatNaira(s.b)}
                    </span>
                  </RevealItem>
                ))}
              </RevealList>
            </PreviewCard>
          </Reveal>
        </div>
      </div>

      {/* Credit + AI */}
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24">
        <RevealList className="grid md:grid-cols-2 gap-6" stagger={0.15}>
          <RevealItem className="rounded-lg border border-line bg-paper p-8">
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
              ].map((c, i) => (
                <div key={c.n} className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-ink truncate">{c.n}</p>
                    <div className="mt-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full bg-accent rounded-full origin-left"
                        initial={{ scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true, amount: 0.5 }}
                        transition={{
                          duration: 0.8,
                          delay: 0.2 + i * 0.12,
                          ease: EASE,
                        }}
                        style={{ width: `${(c.used / c.limit) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-xs tabular text-muted shrink-0">{c.s}</span>
                </div>
              ))}
            </div>
          </RevealItem>

          <RevealItem className="rounded-lg border border-line bg-paper p-8 flex flex-col">
            <div className="flex items-center gap-2 text-ink">
              <MessageSquareText size={18} className="text-accent" />
              <h3 className="font-display text-xl">Ask about your money</h3>
            </div>
            <p className="mt-3 text-sm text-muted">
              The AI Debt Advisor answers questions about your business based on what you have recorded.
            </p>
            <div className="mt-6 space-y-2.5 text-sm flex-1">
              <motion.div
                className="ml-auto max-w-[85%] bg-surface-2 rounded-lg rounded-tr-sm px-3 py-2 text-ink"
                initial={{ opacity: 0, x: 12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.3, ease: EASE }}
              >
                Which customers have overdue payments?
              </motion.div>
              <motion.div
                className="max-w-[90%] bg-accent/10 text-ink rounded-lg rounded-tl-sm px-3 py-2"
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.5, ease: EASE }}
              >
                Tunde Bakare owes ₦120,000 — 15 days past due. Last payment was 20 days ago.
              </motion.div>
            </div>
          </RevealItem>
        </RevealList>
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

/* --------------------------- how it works --------------------------- */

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
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl text-ink max-w-2xl">
            Four steps, and the record keeps itself.
          </h2>
        </Reveal>

        <RevealList className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8" stagger={0.1}>
          {steps.map((s) => (
            <RevealItem key={s.n}>
              <div className="relative inline-block">
                <span className="font-display text-5xl text-accent/40 tabular">{s.n}</span>
                <motion.div
                  className="absolute -bottom-1 left-0 right-0 h-0.5 bg-accent/60"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
                  style={{ transformOrigin: 'left' }}
                />
              </div>
              <h3 className="mt-4 font-display text-lg text-ink">{s.t}</h3>
              <p className="mt-2 text-sm text-muted">{s.d}</p>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* --------------------------- FAQ --------------------------- */

function FAQ() {
  const [open, setOpen] = useState(0);
  const faqs = [
    {
      q: 'Do I need to set up a profile for every customer?',
      a: 'No. You can record a one-time customer with just a name and convert them to a permanent profile later.',
    },
    {
      q: 'Is the customer credit score a real credit bureau score?',
      a: 'No. It is a private indicator based on your own transactions.',
    },
    {
      q: 'Can I record partial payments?',
      a: 'Yes. Every transaction shows the original, paid, and remaining amounts.',
    },
    {
      q: 'What happens if I use one-time records often?',
      a: 'You can convert any one-time customer or supplier to permanent without losing history.',
    },
  ];

  return (
    <section id="faq" className="border-t border-line bg-surface">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-10">
        <Reveal>
          <h2 className="font-display text-3xl sm:text-4xl text-ink">
            Questions,<br />answered.
          </h2>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="divide-y divide-line">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <div key={f.q} className="py-4">
                  <button
                    onClick={() => setOpen(isOpen ? -1 : i)}
                    className="w-full flex items-start justify-between gap-4 text-left py-1 group"
                    aria-expanded={isOpen}
                  >
                    <span className="font-medium text-ink group-hover:text-accent transition-colors">
                      {f.q}
                    </span>
                    <span className="relative inline-flex w-5 h-5 shrink-0 mt-0.5 text-muted group-hover:text-accent transition-colors">
                      <motion.span
                        className="absolute inset-0 flex items-center justify-center"
                        animate={{
                          opacity: isOpen ? 0 : 1,
                          rotate: isOpen ? 90 : 0,
                          scale: isOpen ? 0.5 : 1,
                        }}
                        transition={{ duration: 0.25, ease: EASE }}
                      >
                        <Plus size={16} />
                      </motion.span>
                      <motion.span
                        className="absolute inset-0 flex items-center justify-center"
                        animate={{
                          opacity: isOpen ? 1 : 0,
                          rotate: isOpen ? 0 : -90,
                          scale: isOpen ? 1 : 0.5,
                        }}
                        transition={{ duration: 0.25, ease: EASE }}
                      >
                        <Minus size={16} />
                      </motion.span>
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="pt-2 text-sm text-muted measure">{f.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* --------------------------- final CTA --------------------------- */

function FinalCTA() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-20 sm:py-28">
        <Reveal>
          <div className="rounded-lg bg-ink text-paper p-10 sm:p-16 max-w-3xl">
            <h2 className="font-display text-3xl sm:text-4xl leading-tight text-paper">
              Stop carrying balances in your head.
            </h2>
            <p className="mt-4 text-paper/70 max-w-md">
              Set up LManage in a few minutes. Record your first credit sale today.
            </p>
            <motion.div
              className="inline-block mt-8"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE }}
            >
              <Link to="/signup">
                <Button size="lg" className="bg-accent-bright text-ink hover:bg-accent-bright/90">
                  Get started <ArrowRight size={16} />
                </Button>
              </Link>
            </motion.div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}