// src/features/advisor/components/DraftPreview.jsx
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiAdvisorService } from '../../../services/aiAdvisor';
import { TransactionDraftCard } from './TransactionDraftCard';
import { normalizeDraft } from '../draftExtractor';

export function DraftPreview({ draftId, initialDraft = null, compact = false }) {
  const queryClient = useQueryClient();

  const draftQ = useQuery({
    queryKey: ['ai-draft', draftId],
    queryFn: async () => normalizeDraft(await aiAdvisorService.getDraft(draftId)),
    initialData: initialDraft ? normalizeDraft(initialDraft) : undefined,
    staleTime: 0,
    retry: (failureCount, error) => (error?.status === 404 ? false : failureCount < 1),
  });

  const mergeUpdate = (data) => {
    const current = queryClient.getQueryData(['ai-draft', draftId]) || initialDraft;
    const merged = data && typeof data === 'object'
      ? normalizeDraft({ ...(current || {}), ...data, draftId })
      : normalizeDraft(current);
    queryClient.setQueryData(['ai-draft', draftId], merged);
    queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
    queryClient.invalidateQueries(); // refresh Dashboard/Debts/Customers/etc.
  };

  const confirmMutation = useMutation({
    mutationFn: () => aiAdvisorService.confirmDraft(draftId),
    onSuccess: (data) => mergeUpdate(data),
    onError: (err) => {
      if (err?.status === 409) queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => aiAdvisorService.cancelDraft(draftId),
    onSuccess: (data) => mergeUpdate(data),
    onError: (err) => {
      if (err?.status === 409) queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
    },
  });

  const draft = draftQ.data ?? (initialDraft ? normalizeDraft(initialDraft) : null);

  if (!draft) {
    if (draftQ.isLoading) {
      return (
        <div className="mt-3 pl-9">
          <div className="rounded-lg border border-line bg-white p-3 text-xs text-muted">
            Loading draft…
          </div>
        </div>
      );
    }
    return (
      <div className="mt-3 pl-9">
        <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          Draft {draftId} could not be loaded.
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 pl-9">
      <TransactionDraftCard
        draft={draft}
        onConfirm={() => confirmMutation.mutate()}
        onCancel={() => cancelMutation.mutate()}
        isConfirming={confirmMutation.isPending}
        isCancelling={cancelMutation.isPending}
        confirmError={confirmMutation.error}
        cancelError={cancelMutation.error}
        compact={compact}
      />
    </div>
  );
}