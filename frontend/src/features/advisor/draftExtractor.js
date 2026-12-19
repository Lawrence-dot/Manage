
/** Case/underscore/dash-insensitive key lookup. */
export function ciGet(obj, ...keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const k of keys) {
    if (obj[k] != null) return obj[k];
  }
  const norm = (s) => String(s).replace(/[_\-\s]/g, '').toLowerCase();
  const wanted = keys.map(norm);
  for (const [k, v] of Object.entries(obj)) {
    if (v == null) continue;
    if (wanted.includes(norm(k))) return v;
  }
  return undefined;
}

function normStatus(s) {
  if (!s) return undefined;
  const t = String(s).replace(/[_\-\s]/g, '').toLowerCase();
  if (t === 'pendingconfirmation' || t === 'pending' || t === 'awaitingconfirmation') return 'PendingConfirmation';
  if (t === 'confirmed' || t === 'recorded') return 'Confirmed';
  if (t === 'cancelled' || t === 'canceled') return 'Cancelled';
  if (t === 'expired') return 'Expired';
  return String(s);
}

export function normalizeTransaction(t) {
  if (!t || typeof t !== 'object') return {};
  const directionRaw = ciGet(t, 'direction', 'type', 'kind', 'transactionType', 'directionType') ?? '';
  const lower = String(directionRaw).toLowerCase();
  const isPayable = lower.includes('payable') || lower.includes('supplier');
  const isReceivable = lower.includes('receivable') || lower.includes('customer') || lower.includes('receipt');
  const kind = isPayable ? 'payable' : isReceivable ? 'receivable' : 'unknown';

  return {
    id: ciGet(t, 'id', 'transactionId', 'debtTransactionId'),
    kind,
    direction: isPayable ? 'payable' : isReceivable ? 'receivable' : directionRaw,
    counterpartyName: ciGet(t, 'counterpartyName', 'customerName', 'supplierName', 'partyName', 'name') ?? 'Unnamed party',
    counterpartyId: ciGet(t, 'counterpartyId', 'customerId', 'supplierId'),
    amount: Number(ciGet(t, 'amount', 'totalAmount', 'value', 'principal') ?? 0) || 0,
    description: ciGet(t, 'description', 'note', 'notes', 'details') ?? '',
    transactionDateUtc: ciGet(t, 'transactionDateUtc', 'transactionDate', 'date', 'createdAtUtc'),
    dueDateUtc: ciGet(t, 'dueDateUtc', 'dueDate'),
    raw: t,
  };
}

export function normalizeDraft(d) {
  if (!d || typeof d !== 'object') return null;
  const id = ciGet(d, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId') ||
    (typeof ciGet(d, 'id') === 'string' ? ciGet(d, 'id') : null);

  const txRaw =
    ciGet(d, 'transactions', 'items', 'lines', 'entries', 'transactionItems', 'draftItems', 'transactionDrafts', 'records');
  const transactions = Array.isArray(txRaw) ? txRaw.map(normalizeTransaction) : [];

  const createdRaw =
    ciGet(d, 'createdTransactions', 'recordedTransactions', 'result', 'resultTransactions');
  let createdTransactions = [];
  if (Array.isArray(createdRaw)) createdTransactions = createdRaw.map(normalizeTransaction);
  else if (createdRaw && typeof createdRaw === 'object') {
    const nested = ciGet(createdRaw, 'transactions', 'items', 'createdTransactions');
    if (Array.isArray(nested)) createdTransactions = nested.map(normalizeTransaction);
  }

  const status = normStatus(ciGet(d, 'status', 'draftStatus', 'state')) ||
    (transactions.length > 0 ? 'PendingConfirmation' : undefined);

  return {
    draftId: id,
    status,
    transactions,
    createdTransactions: createdTransactions.length ? createdTransactions : undefined,
    expiresAtUtc: ciGet(d, 'expiresAtUtc', 'expiresAt', 'expiresOn', 'expiryUtc'),
    createdAtUtc: ciGet(d, 'createdAtUtc', 'createdAt'),
    title: ciGet(d, 'title', 'name'),
    raw: d,
  };
}

function extractDraftIdFromString(str) {
  if (typeof str !== 'string') return null;
  // Strip markdown fences if any
  const cleaned = str.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const candidates = [cleaned, str];
  for (const c of candidates) {
    let parsed = c;
    for (let i = 0; i < 3; i++) {
      if (typeof parsed !== 'string') break;
      try { parsed = JSON.parse(parsed); } catch { break; }
    }
    if (parsed && typeof parsed === 'object') {
      const found = searchDraft(parsed);
      if (found) return found;
    }
  }
  // Regex fallback — grab draftId even if JSON is truncated/unusual
  const m = str.match(/"(?:draftId|draft_id|DraftId|draftID|transactionDraftId|pendingDraftId)"\s*:\s*"([^"]+)"/);
  if (m && m[1]) return { draftId: m[1], draft: null };
  return null;
}

function isDraftLike(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const id = ciGet(obj, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId');
  const tx = ciGet(obj, 'transactions', 'items', 'lines', 'entries', 'transactionItems', 'draftItems', 'transactionDrafts', 'records');
  const status = ciGet(obj, 'status', 'draftStatus', 'state');
  const expires = ciGet(obj, 'expiresAtUtc', 'expiresAt', 'expiresOn', 'expiryUtc');
  if (id && (Array.isArray(tx) || status != null || expires != null)) return true;

  // Sometimes id key is just `id` alongside transactions/status
  const anyId = ciGet(obj, 'id');
  if (typeof anyId === 'string' && Array.isArray(tx) && (status != null || expires != null)) return true;
  return false;
}

function searchDraft(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;

  if (isDraftLike(obj)) {
    const id = ciGet(obj, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId') ||
      ciGet(obj, 'id');
    if (id) return { draftId: id, draft: normalizeDraft(obj) };
  }

  const directDraft = ciGet(obj, 'draft', 'draftData', 'transactionDraft', 'pendingDraft');
  if (directDraft && typeof directDraft === 'object') {
    if (isDraftLike(directDraft)) {
      const id = ciGet(directDraft, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId') ||
        ciGet(directDraft, 'id');
      if (id) return { draftId: id, draft: normalizeDraft(directDraft) };
    }
    const nested = searchDraft(directDraft, depth + 1);
    if (nested) return nested;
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

export function extractDraft(message) {
  if (!message || typeof message !== 'object') return null;

  // 1. Direct fields (case-insensitive)
  const directDraft = ciGet(message, 'draft', 'draftData', 'transactionDraft', 'pendingDraft');
  if (directDraft && typeof directDraft === 'object') {
    const id = ciGet(directDraft, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId') ||
      (typeof ciGet(directDraft, 'id') === 'string' ? ciGet(directDraft, 'id') : null);
    if (id) return { draftId: id, draft: normalizeDraft(directDraft) };
  }

  const draftsArr = ciGet(message, 'drafts');
  if (Array.isArray(draftsArr) && draftsArr.length > 0) {
    const first = draftsArr[0];
    const id = ciGet(first, 'draftId', 'draft_id', 'draftID') || ciGet(first, 'id');
    if (id) return { draftId: id, draft: normalizeDraft(first) };
  }

  const directId = ciGet(message, 'draftId', 'draft_id', 'draftID', 'transactionDraftId', 'pendingDraftId');
  if (typeof directId === 'string' && directId) {
    return { draftId: directId, draft: null };
  }

  // 2. Context / metadata / tool containers
  const containers = [
    ciGet(message, 'contextJson', 'ContextJson'),
    ciGet(message, 'context', 'Context'),
    ciGet(message, 'contextData', 'ContextData'),
    ciGet(message, 'toolResult', 'ToolResult'),
    ciGet(message, 'toolResults', 'ToolResults'),
    ciGet(message, 'toolCalls', 'ToolCalls'),
    ciGet(message, 'tools', 'Tools'),
    ciGet(message, 'results', 'Results'),
    ciGet(message, 'result', 'Result'),
    ciGet(message, 'metadata', 'Metadata'),
    ciGet(message, 'data', 'Data'),
    ciGet(message, 'payload', 'Payload'),
    ciGet(message, 'aiContext', 'AiContext', 'draftContext', 'DraftContext'),
  ];

  for (const c of containers) {
    if (c == null) continue;
    if (typeof c === 'string') {
      const found = extractDraftIdFromString(c);
      if (found) return found;
    } else if (typeof c === 'object') {
      const found = searchDraft(c);
      if (found) return found;
    }
  }

  // 3. Message itself draft-like
  if (isDraftLike(message)) {
    const id = ciGet(message, 'draftId', 'draft_id', 'draftID') || ciGet(message, 'id');
    if (id) return { draftId: id, draft: normalizeDraft(message) };
  }

  // 4. Last resort: scan all string fields of message for draftId JSON/regex
  for (const [k, v] of Object.entries(message)) {
    if (typeof v === 'string' && /draftId|draft_id|DraftId/i.test(v)) {
      const found = extractDraftIdFromString(v);
      if (found) return found;
    }
  }

  return null;
}