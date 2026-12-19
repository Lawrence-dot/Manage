import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageHeader, LoadingState, ErrorState } from '../../components/ui';
import { customersService } from '../../services/customers';
import { transactionsService } from '../../services/transactions';
import { formatNaira, cn } from '../../lib/utils';

export function Credit() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['credit', 'management'],
    queryFn: async () => {
      const [customers, txns] = await Promise.all([
        customersService.list(),
        transactionsService.listWithRepayments(),
      ]);

      const permanent = customers.filter((c) => c.type === 'permanent');

      // Fetch each customer's credit score. Failures (usually 400 for <3
      // transactions) are caught and become null → rendered as
      // "Not enough history".
      const scores = await Promise.all(
        permanent.map(async (c) => {
          try {
            const scoreData = await customersService.creditScore(c.id);
            return (
              scoreData?.score ??
              scoreData?.value ??
              scoreData?.result ??
              scoreData?.currentScore ??
              null
            );
          } catch {
            return null;
          }
        })
      );

      return permanent
        .map((c, i) => {
          const own = txns.filter(
            (t) => t.customerId === c.id && t.kind === 'customer-credit'
          );
          const outstanding = own.reduce(
            (s, t) => s + Math.max(0, t.remaining),
            0
          );
          const util = c.creditLimit ? outstanding / c.creditLimit : 0;
          return {
            ...c,
            creditScore: scores[i] ?? c.creditScore ?? null,
            outstanding,
            util,
            txCount: own.length,
          };
        })
        .sort((a, b) => (b.creditScore ?? 0) - (a.creditScore ?? 0));
    },
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState description={error.message} onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Credit management"
        description="Private customer scores and credit limits based on your own records."
      />
      <div className="mb-6 rounded-md border border-line bg-surface p-4 text-xs text-muted measure">
        LManage's customer score is a private indicator based on your recorded transactions.
        It is not an official credit bureau score and is not shared anywhere.
      </div>
      {data.length === 0 ? (
        <p className="text-sm text-muted">
          No permanent customers yet. Convert a one-time customer to permanent to
          start tracking credit.
        </p>
      ) : (
        <div className="rounded-lg border border-line bg-paper overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-muted bg-surface border-b border-line">
                  <th className="py-3 px-5 font-medium">Customer</th>
                  <th className="py-3 px-5 font-medium text-right">Score</th>
                  <th className="py-3 px-5 font-medium text-right">Limit</th>
                  <th className="py-3 px-5 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium">Utilisation</th>
                  <th className="py-3 px-5 font-medium text-right">Transactions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                    <td className="py-3 px-5">
                      <Link to={`/app/customers/${c.id}`} className="text-ink hover:text-accent font-medium">
                        {c.name}
                      </Link>
                    </td>
                    <td className="py-3 px-5 text-right tabular">
                      {c.creditScore == null ? (
                        <span className="text-muted text-xs">Not enough history</span>
                      ) : (
                        <span
                          className={cn(
                            'font-medium',
                            c.creditScore >= 700 ? 'text-success' :
                            c.creditScore >= 650 ? 'text-warning' : 'text-danger'
                          )}
                        >
                          {c.creditScore}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right tabular">
                      {c.creditLimit != null ? formatNaira(c.creditLimit) : '—'}
                    </td>
                    <td className="py-3 px-5 text-right tabular">
                      {formatNaira(c.outstanding)}
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2 min-w-[120px]">
                        <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              c.util >= 0.85 ? 'bg-danger' :
                              c.util >= 0.6 ? 'bg-warning' : 'bg-accent'
                            )}
                            style={{ width: `${Math.min(100, c.util * 100)}%` }}
                          />
                        </div>
                        <span className="text-xs tabular text-muted w-9 text-right">
                          {Math.round(c.util * 100)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right tabular text-muted">{c.txCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}