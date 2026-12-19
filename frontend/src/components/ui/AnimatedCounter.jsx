import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

/**
 * Counts up from `from` to `to` when it enters view.
 * Uses requestAnimationFrame with ease-out cubic.
 * Respects prefers-reduced-motion (jumps straight to `to`).
 */
export function AnimatedCounter({
  to,
  from = 0,
  duration = 1.4,
  format = (v) => Math.round(v),
  className = '',
  delay = 0,
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const prefersReducedMotion = usePrefersReducedMotion();
  const [value, setValue] = useState(from);

  useEffect(() => {
    if (!inView) return;
    if (prefersReducedMotion) {
      setValue(to);
      return;
    }
    let raf;
    const start = performance.now();
    const animate = (now) => {
      const elapsed = now - start - delay * 1000;
      if (elapsed < 0) {
        raf = requestAnimationFrame(animate);
        return;
      }
      const progress = Math.min(elapsed / (duration * 1000), 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(from + (to - from) * eased);
      if (progress < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, from, duration, delay, prefersReducedMotion]);

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}