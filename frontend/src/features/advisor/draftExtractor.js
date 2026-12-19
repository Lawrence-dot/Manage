
export function extractDraft(message) {
  if (!message || typeof message !== 'object') return null;

  // 1. Direct draft object
  if (message.draft && typeof message.draft === 'object') {
    const id = message.draft.draftId || message.draft.id;
    if (id) return { draftId: id, draft: message.draft };
  }

  // 2. Direct drafts array
  if (Array.isArray(message.drafts) && message.drafts.length > 0) {
    const first = message.drafts[0];
    const id = first?.draftId || first?.id;
    if (id) return { draftId: id, draft: first };
  }

  // 3. Direct draftId
  if (message.draftId && typeof message.draftId === 'string') {
    return { draftId: message.draftId, draft: null };
  }

  // 4. ContextJson / context string or object (try 3 parses for double encoding)
  let ctx =
    message.contextJson ??
    message.context ??
    message.contextData ??
    message.toolResult ??
    message.toolResults;
  let attempts = 0;
  while (typeof ctx === 'string' && attempts < 3) {
    try { ctx = JSON.parse(ctx); } catch { break; }
    attempts++;
  }
  if (ctx && typeof ctx === 'object') {
    const found = searchDraft(ctx);
    if (found) return found;
  }

  // 5. Metadata containers
  for (const key of ['metadata', 'data', 'toolResults', 'toolCalls', 'tools', 'results']) {
    const v = message[key];
    if (v && typeof v === 'object') {
      const found = searchDraft(v);
      if (found) return found;
    }
  }

  // 6. Message itself looks like a draft
  if (isDraft(message)) {
    const id = message.draftId || message.id;
    if (id) return { draftId: id, draft: message };
  }

  return null;
}

function isDraft(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const id = obj.draftId || (typeof obj.id === 'string' ? obj.id : null);
  if (!id) return false;

  const transactions =
    obj.transactions || obj.items || obj.lines || obj.entries || obj.transactionItems;
  if (Array.isArray(transactions) && transactions.length > 0) return true;

  const status = String(obj.status ?? '').toLowerCase();
  if (['pendingconfirmation', 'confirmed', 'cancelled', 'expired'].includes(status)) {
    return true;
  }
  if (obj.expiresAtUtc || obj.expiresAt) return true;
  return false;
}

function searchDraft(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;

  if (isDraft(obj)) {
    const id = obj.draftId || obj.id;
    if (id) return { draftId: id, draft: obj };
  }

  if (obj.draft && isDraft(obj.draft)) {
    const id = obj.draft.draftId || obj.draft.id;
    if (id) return { draftId: id, draft: obj.draft };
  }

  const values = Array.isArray(obj) ? obj : Object.values(obj);
  for (const v of values) {
    if (v && typeof v === 'object') {
      const found = searchDraft(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}