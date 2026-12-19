import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { aiAdvisorService } from '../../../services/aiAdvisor';
import { TransactionDraftCard } from './TransactionDraftCard';

export function DraftPreview({ draftId, initialDraft = null, compact = false }) {
  const queryClient = useQueryClient();

  // Fetch the full draft if we don't have it, or refresh to get current status.
  // initialData avoids a loading flash on the very first render.
  const draftQ = useQuery({
    queryKey: ['ai-draft', draftId],
    queryFn: () => aiAdvisorService.getDraft(draftId),
    initialData: initialDraft || undefined,
    // Refetch on mount + after mutations so the displayed status is current.
    staleTime: 0,
    retry: (failureCount, error) => {
      // Don't retry 404 — the draft may be gone
      if (error?.status === 404) return false;
      return failureCount < 2;
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => aiAdvisorService.confirmDraft(draftId),
    onSuccess: (data) => {
      // If the response contains the updated draft, use it immediately
      if (data && typeof data === 'object' && (data.draftId || data.status)) {
        queryClient.setQueryData(['ai-draft', draftId], data);
      }
      // Refetch to be sure
      queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
      // Refresh all financial data — new transactions were recorded
      queryClient.invalidateQueries();
    },
    onError: (err) => {
      // On 409 (expired / already confirmed), refresh so the UI shows reality
      if (err?.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
      }
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => aiAdvisorService.cancelDraft(draftId),
    onSuccess: (data) => {
      if (data && typeof data === 'object' && (data.draftId || data.status)) {
        queryClient.setQueryData(['ai-draft', draftId], data);
      }
      queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
    },
    onError: (err) => {
      if (err?.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['ai-draft', draftId] });
      }
    },
  });

  const draft = draftQ.data ?? initialDraft;
  if (!draft) return null;

  return (
    <div className="mt-3 pl-9"> {/* indent to align with message bubble */}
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