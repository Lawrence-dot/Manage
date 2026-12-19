// src/components/ui/OtpInput.jsx
import { useRef, useEffect } from 'react';
import { cn } from '../../lib/utils';

export function OtpInput({ length = 6, value, onChange, disabled = false, autoFocus = true }) {
  const refs = useRef([]);

  useEffect(() => {
    if (autoFocus && refs.current[0]) refs.current[0].focus();
  }, [autoFocus]);

  const handleChange = (index, raw) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const next = [...value];
    next[index] = digit;
    onChange(next);
    if (digit && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (value[index]) {
        e.preventDefault();
        const next = [...value];
        next[index] = '';
        onChange(next);
      } else if (index > 0) {
        e.preventDefault();
        refs.current[index - 1]?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) refs.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < length - 1) refs.current[index + 1]?.focus();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    const next = Array(length).fill('');
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    onChange(next);
    const focusIdx = Math.min(pasted.length, length - 1);
    refs.current[focusIdx]?.focus();
  };

  const handleFocus = (index) => {
    // Jump focus to the first empty box if user clicks past it.
    let nextEmpty = 0;
    while (nextEmpty < length && value[nextEmpty]) nextEmpty++;
    if (index > nextEmpty) refs.current[nextEmpty]?.focus();
  };

  return (
    <div
      className="flex gap-2"
      role="group"
      aria-label={`${length}-digit verification code`}
      onPaste={handlePaste}
    >
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={value[i] || ''}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={() => handleFocus(i)}
          disabled={disabled}
          aria-label={`Digit ${i + 1} of ${length}`}
          className={cn(
            'w-11 h-14 text-center text-lg font-display tabular rounded-md border border-line bg-white text-ink',
            'focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20',
            'disabled:opacity-50'
          )}
        />
      ))}
    </div>
  );
}