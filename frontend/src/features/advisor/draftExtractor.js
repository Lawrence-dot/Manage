
/**
 * Extract a transaction draft from an assistant message.
 * Returns { draftId, draft } or null.
 *
 * Defensive against:
 *  - draft at message.draft
 *  - draftId only at message.draftId
 *  - contextJson as string, object, or double-encoded string
 *  - nested tool results in any of message.metadata / data / toolResults / toolCalls / results
 *  - draft shape variants: draftId vs id, transactions vs items vs lines
 */
export function extractDraft(message) {
  if (!message || typeof message !== 'object') return null;

  // 1. Direct draft object
  if (message.draft && typeof message.draft === 'object') {
    const id = message.draft.draftId || message.draft.draftID || message.draft.id;
    if (id) return { draftId: id, draft: message.draft };
  }

  // 2. Direct draftId on message
  if (message.draftId && typeof message.draftId === 'string') {
    return { draftId: message.draftId, draft: null };
  }

  // 3. Context JSON — string or object, tried multiple times to handle double-encoding
  let ctx = message.contextJson ?? message.context ?? message.contextData
    ?? message.toolResult ?? message.toolResults;
  let attempts = 0;
  while (typeof ctx === 'string' && attempts < 3) {
    try { ctx = JSON.parse(ctx); } catch { break; }
    attempts++;
  }
  if (ctx && typeof ctx === 'object') {
    const found = searchDraft(ctx);
    if (found) return found;
  }

  // 4. Metadata and other container fields
  for (const key of ['metadata', 'data', 'toolResults', 'toolCalls', 'tools', 'results']) {
    const v = message[key];
    if (v && typeof v === 'object') {
      const found = searchDraft(v);
      if (found) return found;
    }
  }

  // 5. Message itself contains transactions (rare)
  if (Array.isArray(message.transactions) && message.transactions.length > 0) {
    const id = message.draftId || message.draftID || message.id;
    if (id) return { draftId: id, draft: message };
  }

  return null;
}

function isDraft(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const id = obj.draftId || obj.draftID || (typeof obj.id === 'string' ? obj.id : null);
  if (!id) return false;

  // Has transactions under any common name
  const transactions =
    obj.transactions || obj.items || obj.lines || obj.entries || obj.transactionItems;
  if (Array.isArray(transactions) && transactions.length > 0) return true;

  // Or has a draft-specific status
  const status = String(obj.status ?? '').toLowerCase();
  if (['pendingconfirmation', 'confirmed', 'cancelled', 'expired'].includes(status)) {
    return true;
  }

  // Or has an expiration (drafts expire; regular objects don't)
  if (obj.expiresAtUtc || obj.expiresAt) return true;

  return false;
}

function searchDraft(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;

  // Is this object itself a draft?
  if (isDraft(obj)) {
    const id = obj.draftId || obj.draftID || obj.id;
    if (id) return { draftId: id, draft: obj };
  }

  // Nested draft property
  if (obj.draft && isDraft(obj.draft)) {
    const id = obj.draft.draftId || obj.draft.draftID || obj.draft.id;
    if (id) return { draftId: id, draft: obj.draft };
  }

  // Recurse
  const values = Array.isArray(obj) ? obj : Object.values(obj);
  for (const v of values) {
    if (v && typeof v === 'object') {
      const found = searchDraft(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}