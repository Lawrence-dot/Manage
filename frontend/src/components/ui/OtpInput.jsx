// src/components/ui/OtpInput.jsx
import { useRef, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export function OtpInput({
  length = 6,
  value,
  onChange,
  disabled = false,
  autoFocus = true,
}) {
  const refs = useRef([]);
  // Per-box "just typed" pulse — set to the index, cleared after 200ms
  const [pulsing, setPulsing] = useState(null);
  const pulseTimer = useRef(null);

  const isComplete = value.every((d) => d && d.length === 1);

  useEffect(() => {
    if (autoFocus && refs.current[0]) refs.current[0].focus();
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
    };
  }, []);

  const triggerPulse = (index) => {
    setPulsing(index);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulsing(null), 220);
  };

  const distribute = (pastedText) => {
    const digits = pastedText.replace(/\D/g, '').slice(0, length);
    if (!digits) return;
    const next = Array(length).fill('');
    for (let i = 0; i < digits.length; i++) next[i] = digits[i];
    onChange(next);
    const focusIdx = Math.min(digits.length, length - 1);
    refs.current[focusIdx]?.focus();
    refs.current[focusIdx]?.select?.();
    triggerPulse(focusIdx);
  };

  const handleChange = (index, raw) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      const next = [...value];
      next[index] = '';
      onChange(next);
      return;
    }

    if (digitsOnly.length > 1) {
      const remaining = digitsOnly.slice(0, length - index);
      const next = [...value];
      for (let i = 0; i < remaining.length; i++) {
        next[index + i] = remaining[i];
      }
      onChange(next);
      const focusIdx = Math.min(index + remaining.length, length - 1);
      refs.current[focusIdx]?.focus();
      refs.current[focusIdx]?.select?.();
      triggerPulse(focusIdx);
      return;
    }

    const next = [...value];
    next[index] = digitsOnly;
    onChange(next);
    triggerPulse(index);

    if (index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...value];
      if (next[index]) {
        next[index] = '';
        onChange(next);
      } else if (index > 0) {
        next[index - 1] = '';
        onChange(next);
        refs.current[index - 1]?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
      refs.current[index - 1]?.select?.();
      return;
    }
    if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
      refs.current[index + 1]?.select?.();
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      const next = [...value];
      next[index] = '';
      onChange(next);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      refs.current[0]?.focus();
      refs.current[0]?.select?.();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      refs.current[length - 1]?.focus();
      refs.current[length - 1]?.select?.();
    }
  };

  const handlePaste = (index, e) => {
    e.preventDefault();
    const pasted = (e.clipboardData || window.clipboardData).getData('text') || '';
    if (!pasted) return;
    const digits = pasted.replace(/\D/g, '').slice(0, length - index);
    if (!digits) return;

    const next = [...value];
    for (let i = 0; i < digits.length; i++) {
      next[index + i] = digits[i];
    }
    onChange(next);

    const focusIdx = Math.min(index + digits.length, length - 1);
    refs.current[focusIdx]?.focus();
    refs.current[focusIdx]?.select?.();
    triggerPulse(focusIdx);
  };

  const handleFocus = (index) => {
    refs.current[index]?.select?.();
  };

  return (
    <div
      className="flex gap-2"
      role="group"
      aria-label={`${length}-digit verification code`}
    >
      {Array.from({ length }).map((_, i) => {
        const digit = value[i] || '';
        const filled = Boolean(digit);
        const isPulsing = pulsing === i;

        return (
          <motion.div
            key={i}
            className="relative"
            animate={{ scale: isPulsing ? 1.06 : 1 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <input
              ref={(el) => { refs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onPaste={(e) => handlePaste(i, e)}
              onFocus={() => handleFocus(i)}
              disabled={disabled}
              aria-label={`Digit ${i + 1} of ${length}`}
              className={cn(
                'w-11 h-14 text-center text-lg font-display tabular rounded-md border bg-white text-ink',
                'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
                'focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20',
                // Filled-but-not-focused: subtle surface tint so you can see the progress
                filled && !isComplete && 'border-line bg-surface/60',
                // Completed: accent border on the whole group
                isComplete && 'border-accent bg-accent/5',
                disabled && 'opacity-50'
              )}
            />

            {/* Green checkmark appears on each filled box when all are complete */}
            <AnimatePresence>
              {isComplete && filled && (
                <motion.span
                  key="check"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-accent text-white flex items-center justify-center pointer-events-none"
                  aria-hidden
                >
                  <Check size={10} strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}