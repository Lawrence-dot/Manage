import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1];

/** Fades and slides in when it enters the viewport. */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  x = 0,
  once = true,
  amount = 0.3,
  duration = 0.6,
  className = '',
  as = 'div',
}) {
  const Component = motion[as] || motion.div;
  return (
    <Component
      className={className}
      initial={{ opacity: 0, x, y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once, amount }}
      transition={{ duration, delay, ease: EASE }}
    >
      {children}
    </Component>
  );
}

/** Staggered list container — children must be `RevealItem`. */
export function RevealList({
  children,
  stagger = 0.08,
  delay = 0,
  once = true,
  amount = 0.3,
  className = '',
}) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once, amount }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger, delayChildren: delay },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/** Individual item for `RevealList`. */
export function RevealItem({ children, y = 16, x = 0, className = '' }) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, x, y },
        visible: {
          opacity: 1, x: 0, y: 0,
          transition: { duration: 0.5, ease: EASE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}