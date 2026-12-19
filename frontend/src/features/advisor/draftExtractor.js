
/**
 * Extract a transaction draft from an assistant message.
 * Returns { draftId, draft } or null.
 *
 * Backend stores tool results in ContextJson on the assistant message.
 * The shape varies — this searches defensively:
 *   1. message.draft / message.draftId
 *   2. message.contextJson  (string → parsed)
 *   3. message.context / contextData / metadata / data
 *   4. Anywhere nested up to depth 5
 *
 * A valid draft has a draftId and (usually) a transactions array.
 * A reference-only object (draftId + status, no transactions) is also
 * accepted — the DraftPreview will fetch the full payload.
 */
export function extractDraft(message) {
  if (!message || typeof message !== 'object') return null;

  // Direct fields first
  if (message.draft && typeof message.draft === 'object') {
    const id = message.draft.draftId || message.draft.id;
    if (id) return { draftId: id, draft: message.draft };
  }

  // Try to locate the parsed context blob
  let contextData = null;
  const rawContext = message.contextJson ?? message.context ?? message.contextData;
  if (rawContext) {
    if (typeof rawContext === 'string') {
      try {
        contextData = JSON.parse(rawContext);
      } catch {
        contextData = null;
      }
    } else if (typeof rawContext === 'object') {
      contextData = rawContext;
    }
  }

  if (contextData) {
    const found = searchDraft(contextData);
    if (found) return found;
  }

  // Also search metadata / data if present
  for (const key of ['metadata', 'data', 'toolResults', 'toolCalls']) {
    if (message[key]) {
      const found = searchDraft(message[key]);
      if (found) return found;
    }
  }

  // Bare draftId on the message
  if (message.draftId && typeof message.draftId === 'string') {
    return { draftId: message.draftId, draft: null };
  }

  return null;
}

function searchDraft(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 5) return null;

  // Shape 1: full draft — has draftId and transactions
  if (obj.draftId && Array.isArray(obj.transactions) && obj.transactions.length > 0) {
    return { draftId: obj.draftId, draft: obj };
  }

  // Shape 2: nested draft property
  if (obj.draft && typeof obj.draft === 'object') {
    const id = obj.draft.draftId || obj.draft.id;
    if (id) return { draftId: id, draft: obj.draft };
  }

  // Shape 3: reference-only — has draftId + some draft-ish field (status, expires)
  // This guards against false positives on other objects that happen to have a draftId
  if (obj.draftId && typeof obj.draftId === 'string') {
    const looksLikeDraft =
      obj.status || obj.expiresAtUtc || obj.createdAtUtc ||
      obj.kind === 'draft' || obj.type === 'draft';
    if (looksLikeDraft) return { draftId: obj.draftId, draft: obj };
  }

  // Recurse
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = searchDraft(item, depth + 1);
      if (found) return found;
    }
  } else {
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (val && typeof val === 'object') {
        const found = searchDraft(val, depth + 1);
        if (found) return found;
      }
    }
  }
  return null;
}