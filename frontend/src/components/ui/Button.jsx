// src/components/ui/Button.jsx
import { cn } from '../../lib/utils';

export function Button({ variant = 'primary', size = 'md', className, ...props }) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e8f6e] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

  const sizes = {
    sm: 'h-9 px-3 text-sm',
    md: 'h-11 px-4 text-sm',
    lg: 'h-12 px-6 text-base',
  };

  const variants = {
    primary: 'bg-[#0e8f6e] text-white hover:bg-[#0a7a5e] active:bg-[#0a7a5e] dark:bg-[#21d19f] dark:text-[#14181f] dark:hover:bg-[#45b69c]',
    secondary: 'bg-surface-2 text-ink hover:bg-line active:bg-line',
    ghost: 'text-ink hover:bg-surface-2 active:bg-surface-2',
    danger: 'bg-[#c73838] text-white hover:bg-[#b02e2e] active:bg-[#b02e2e]',
    outline: 'border border-line bg-paper text-ink hover:bg-surface active:bg-surface-2',
  };

  return (
    <button
      className={cn(base, sizes[size], variants[variant], className)}
      {...props}
    />
  );
}