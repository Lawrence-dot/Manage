// src/features/dashboard/components/AiChatWidget.jsx
import { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Send, MessageSquareText, ArrowRight, Loader2, AlertTriangle, Sparkles,
} from 'lucide-react';
import { aiAdvisorService } from '../../../services/aiAdvisor';
import { FormattedMessage } from '../../../components/FormattedMessage';
import { extractDraft } from '../../advisor/draftExtractor';
import { DraftPreview } from '../../advisor/components/DraftPreview';
import { cn } from '../../../lib/utils';

const SUGGESTIONS = [
  'How much do my customers owe me?',
  'Who are my top five debtors?',
  'Record ₦25,000 credit for Olamide for provisions.',
  'How much do I owe my suppliers?',
];

function claimsConfirmation(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  if (
    /(awaiting your confirmation|pending your confirmation|draft .* (created|prepared)|please confirm)/i.test(lower) &&
    !/(has been recorded|successfully recorded|was recorded|now added to|confirmed and recorded|confirmation has been received|will now be recorded|is being recorded)/i.test(lower)
  ) {
    return false;
  }
  return /\b(confirmed and recorded|has been recorded|successfully recorded|receivable is now added|transaction was recorded|was recorded|confirmation has been received|will now be recorded|is being recorded|now recorded)\b/i.test(lower);
}

function looksLikeConfirmationWord(text) {
  const t = (text || '').trim().replace(/[.!?,]+$/g, '').toLowerCase().replace(/\s+/g, ' ');
  if (!t) return false;
  const phrases = new Set([
    'yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'please',
    'confirm', 'proceed', 'record', 'go ahead', 'do it',
    'yes confirm', 'yes proceed', 'yes record', 'yes please',
    'confirm it', 'confirm now', 'confirm please',
    'proceed please', 'proceed now',
    'record it', 'record now', 'record please',
    'do it please', 'do it now',
    'ok proceed', 'ok confirm', 'ok record',
    'confirm yes', 'yes, confirm',
  ]);
  return phrases.has(t);
}

function mentionsDraft(text) {
  return /(draft|awaiting your confirmation|pending your confirmation|confirm the transaction|draft details|has been created|expires on)/i.test(text || '');
}

function isPendingStatus(rawStatus) {
  const s = String(rawStatus ?? '').replace(/[_\-\s]/g, '').toLowerCase();
  return s === 'pendingconfirmation' || s === 'pending' || s === 'awaitingconfirmation';
}

export function AiChatWidget() {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const hasPendingDraft = () =>
    messages.some((m) => {
      if (m.role !== 'assistant') return false;
      const info = extractDraft(m);
      if (!info) return false;
      const cached = queryClient.getQueryData(['ai-draft', info.draftId]);
      const statusRaw = cached?.status ?? info.draft?.status ?? 'PendingConfirmation';
      return isPendingStatus(statusRaw);
    });

  const ask = async (text) => {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    setError('');

    if (looksLikeConfirmationWord(message)) {
      if (hasPendingDraft()) {
        setMessages((curr) => [
          ...curr,
          {
            id: `local-user-${Date.now()}`,
            role: 'user',
            content: message,
            createdAtUtc: new Date().toISOString(),
          },
          {
            id: `local-notice-${Date.now()}`,
            role: 'assistant',
            content:
              'To record the transaction, click **Confirm and record** on the draft card above. Typing "proceed" does not create records.',
            provider: 'system',
            createdAtUtc: new Date().toISOString(),
          },
        ]);
        setInput('');
        return;
      }
      const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant && mentionsDraft(lastAssistant.content)) {
        setMessages((curr) => [
          ...curr,
          {
            id: `local-user-${Date.now()}`,
            role: 'user',
            content: message,
            createdAtUtc: new Date().toISOString(),
          },
          {
            id: `local-notice-${Date.now()}`,
            role: 'assistant',
            content:
              'A draft was mentioned in the previous reply, but no draft ID was returned, so the Confirm button cannot be shown. Typing confirmation here does not record anything.',
            provider: 'system',
            createdAtUtc: new Date().toISOString(),
          },
        ]);
        setInput('');
        return;
      }
    }

    setInput('');
    setLoading(true);
    try {
      const response = await aiAdvisorService.sendMessage(message, conversationId);
      setConversationId(response.conversationId);
      setMessages((curr) => [
        ...curr,
        response.userMessage,
        response.assistantMessage,
      ]);

      const hasDraft = extractDraft(response.assistantMessage);
      if (!hasDraft && mentionsDraft(response.assistantMessage?.content)) {
        try {
          const conv = await aiAdvisorService.getConversation(response.conversationId);
          if (conv?.messages?.length) {
            setMessages(conv.messages);
          }
        } catch {
          // non-fatal
        }
      }
    } catch (err) {
      setError(err.message || 'Could not reach the advisor. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask();
  };

  return (
    <section className="mt-8">
      <div className="rounded-lg border border-line bg-paper overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="h-9 w-9 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0"
              aria-hidden
            >
              <MessageSquareText size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-ink leading-tight">
                Ask or record with AI
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Ask about your money — or tell me to record a credit sale or purchase.
              </p>
            </div>
          </div>
          <Link
            to="/app/advisor"
            className="text-xs text-accent hover:underline inline-flex items-center gap-1 shrink-0 mt-1"
          >
            Full chat <ArrowRight size={12} />
          </Link>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="px-5 py-4 max-h-[420px] overflow-y-auto space-y-4"
        >
          {messages.length === 0 ? (
            <div>
              {/* Capability explainer */}
              <div className="mb-4 rounded-md border border-line bg-surface/60 p-3 text-xs text-muted space-y-1.5">
                <p className="text-ink font-medium text-sm">Two ways to use the advisor</p>
                <p>
                  <strong className="text-ink font-medium">Ask a question</strong> —
                  get grounded answers about who owes you, what you owe, overdue payments, and cash flow.
                </p>
                <p>
                  <strong className="text-ink font-medium">Record a transaction</strong> —
                  say something like “Record ₦25,000 credit for Olamide for provisions” or
                  “I collected ₦40,000 worth of goods from Musa on credit.” The advisor will
                  prepare a draft for you to review and confirm before anything is saved.
                </p>
              </div>

              <p className="text-sm text-muted mb-2">Try asking:</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="text-sm px-3 py-2 rounded-md border border-line bg-paper text-ink hover:border-accent hover:bg-accent/5 transition-colors text-left"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">
                Drafts are never recorded automatically — you'll always get a{' '}
                <strong className="text-ink font-medium">Confirm and record</strong> button to approve them first.
              </p>
            </div>
          ) : (
            messages.map((m, i) => {
              const draftInfo = m.role === 'assistant' ? extractDraft(m) : null;
              const isHallucination =
                m.role === 'assistant' &&
                !draftInfo &&
                claimsConfirmation(m.content);
              const missingDraftMeta =
                m.role === 'assistant' &&
                !draftInfo &&
                !isHallucination &&
                mentionsDraft(m.content);
              const isSystem = m.provider === 'system';

              return (
                <div key={m.id ?? i}>
                  {m.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[80%] bg-[#0e8f6e] text-white rounded-lg rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap break-words">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <div
                        className={cn(
                          'h-7 w-7 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                          isSystem
                            ? 'bg-warning/10 text-warning'
                            : 'bg-accent/10 text-accent'
                        )}
                        aria-hidden
                      >
                        {isSystem
                          ? <AlertTriangle size={14} strokeWidth={1.75} />
                          : <MessageSquareText size={14} strokeWidth={1.75} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div
                          className={cn(
                            'rounded-lg rounded-tl-sm px-4 py-2.5',
                            isSystem
                              ? 'bg-warning/5 border border-warning/30'
                              : 'bg-surface'
                          )}
                        >
                          <FormattedMessage content={m.content} />
                        </div>
                      </div>
                    </div>
                  )}
                  {draftInfo && (
                    <DraftPreview
                      draftId={draftInfo.draftId}
                      initialDraft={draftInfo.draft}
                      compact
                    />
                  )}
                  {isHallucination && (
                    <div className="mt-2 ml-9 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-ink">
                      <AlertTriangle size={14} className="text-warning shrink-0 mt-0.5" />
                      <span>
                        If you didn't click <strong>Confirm and record</strong>,
                        no record was created. Scroll up for any pending draft.
                      </span>
                    </div>
                  )}
                  {missingDraftMeta && (
                    <div className="mt-2 ml-9 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-ink">
                      <AlertTriangle size={14} className="text-warning shrink-0 mt-0.5" />
                      <span>
                        This reply references a transaction draft but the response did not
                        include a draft ID (<code className="font-mono text-[11px]">contextJson</code>{' '}
                        / <code className="font-mono text-[11px]">draftId</code>), so
                        Confirm/Cancel buttons cannot be shown.
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-2 text-muted text-sm">
              <div
                className="h-7 w-7 rounded-full bg-accent/10 text-accent flex items-center justify-center"
                aria-hidden
              >
                <MessageSquareText size={14} strokeWidth={1.75} />
              </div>
              <div className="flex items-center gap-1" aria-label="Thinking">
                <span className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse" />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse"
                  style={{ animationDelay: '150ms' }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse"
                  style={{ animationDelay: '300ms' }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-line px-3 py-3">
          {error && (
            <p className="text-xs text-danger mb-2 px-1" role="alert">
              {error}
            </p>
          )}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                conversationId
                  ? 'Ask a follow-up or record another transaction…'
                  : 'Ask about your business, or record a credit sale or purchase…'
              }
              className="flex-1 h-11 px-3 rounded-md border border-line bg-paper text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
              aria-label="Message the AI advisor"
              disabled={loading}
              maxLength={2000}
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="h-11 w-11 rounded-md bg-[#0e8f6e] text-white hover:bg-[#0a7a5e] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0"
              aria-label="Send message"
            >
              {loading
                ? <Loader2 size={16} className="animate-spin" />
                : <Send size={16} />}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}