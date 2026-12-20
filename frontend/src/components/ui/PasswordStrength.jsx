// src/components/ui/PasswordStrength.jsx
import { Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

const RULES = [
  {
    key: 'length',
    label: 'At least 10 characters',
    test: (pw) => pw.length >= 10,
  },
  {
    key: 'uppercase',
    label: 'One uppercase letter',
    test: (pw) => /[A-Z]/.test(pw),
  },
  {
    key: 'lowercase',
    label: 'One lowercase letter',
    test: (pw) => /[a-z]/.test(pw),
  },
  {
    key: 'digit',
    label: 'One number',
    test: (pw) => /\d/.test(pw),
  },
];

/**
 * Inline password-strength progress bar + rule checklist.
 * Fills from 0 → 100% as each rule is satisfied.
 * Renders nothing when the password is empty (keeps the form quiet).
 */
export function PasswordStrength({ password = '' }) {
  const results = RULES.map((r) => ({ ...r, passed: r.test(password) }));
  const passedCount = results.filter((r) => r.passed).length;
  const total = RULES.length;
  const percent = Math.round((passedCount / total) * 100);
  const allPassed = passedCount === total;

  // Empty state — don't show the widget at all until the user starts typing
  if (!password) return null;

  return (
    <div className="mt-2 space-y-2">
      {/* Progress bar */}
      <div className="h-1.5 bg-surface-2 rounded-full overflow-hidden">
        <motion.div
          className={cn(
            'h-full rounded-full',
            allPassed ? 'bg-accent' : passedCount >= 2 ? 'bg-warning' : 'bg-danger'
          )}
          initial={false}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden
        />
      </div>

      {/* Rule checklist */}
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1" aria-live="polite">
        {results.map((r) => (
          <li
            key={r.key}
            className={cn(
              'flex items-center gap-1.5 text-xs transition-colors duration-150',
              r.passed ? 'text-success' : 'text-muted'
            )}
          >
            <span
              className={cn(
                'h-3.5 w-3.5 rounded-full flex items-center justify-center shrink-0 transition-colors',
                r.passed ? 'bg-success text-white' : 'bg-surface-2 text-muted/40'
              )}
              aria-hidden
            >
              <Check size={9} strokeWidth={3} />
            </span>
            <span>{r.label}</span>
          </li>
        ))}
      </ul>

      {/* SR-only summary for screen readers */}
      <p className="sr-only" aria-live="polite">
        {allPassed
          ? 'Password meets all requirements.'
          : `${passedCount} of ${total} password requirements met.`}
      </p>
    </div>
  );
}