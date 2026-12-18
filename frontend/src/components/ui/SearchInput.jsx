// src/components/ui/SearchInput.jsx
import { Search } from 'lucide-react';
import { cn } from '../../lib/utils';

export function SearchInput({ value, onChange, placeholder = 'Search', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search
        size={16}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-11 pl-9 pr-3 rounded-md border border-line bg-paper text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
      />
    </div>
  );
}