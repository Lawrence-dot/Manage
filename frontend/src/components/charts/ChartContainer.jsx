// src/components/charts/ChartContainer.jsx
import { ResponsiveContainer } from 'recharts';
import { LoadingState, ErrorState } from '../ui';

export function ChartContainer({
  title,
  description,
  isLoading = false,
  error = null,
  isEmpty = false,
  emptyMessage = 'No data yet.',
  onRetry,
  height = 240,
  children,
}) {
  return (
    <div className="rounded-lg border border-line bg-paper p-5">
      <div className="flex items-baseline justify-between gap-2 mb-4">
        <h2 className="font-display text-lg text-ink">{title}</h2>
        {description && (
          <span className="text-xs text-muted text-right">{description}</span>
        )}
      </div>

      {isLoading ? (
        <div style={{ height }} className="flex items-center justify-center">
          <LoadingState />
        </div>
      ) : error ? (
        <div style={{ height }} className="flex items-center justify-center">
          <ErrorState description={error} onRetry={onRetry} />
        </div>
      ) : isEmpty ? (
        <p
          className="text-sm text-muted text-center flex items-center justify-center"
          style={{ height }}
        >
          {emptyMessage}
        </p>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}