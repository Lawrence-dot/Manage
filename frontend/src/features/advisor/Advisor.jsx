// src/features/advisor/Advisor.jsx
import { useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus, Send, MessageSquareText, ThumbsUp, ThumbsDown, Loader2, AlertTriangle,
} from 'lucide-react';
import { Button, LoadingState } from '../../components/ui';
import { FormattedMessage } from '../../components/FormattedMessage';
import { aiAdvisorService } from '../../services/aiAdvisor';
import { formatDate, cn } from '../../lib/utils';
import { extractDraft } from './draftExtractor';
import { DraftPreview } from './components/DraftPreview';

const SUGGESTIONS = [
  'How much do my customers owe me?',
  'Who are my top five debtors?',
  'Which customer debts are overdue?',
  'How much do I owe my suppliers?',
  'Give me a summary of my business finances.',
];

/** Only true if text claims a record was actually created/confirmed. */
function claimsConfirmation(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  // Draft-pending language is NOT a confirmation
  if (
    /(awaiting your confirmation|pending your confirmation|draft .* (created|prepared)|please confirm)/i.test(lower) &&
    !/(has been recorded|successfully recorded|was recorded|now added to|confirmed and recorded|confirmation has been received|will now be recorded|is being recorded)/i.test(lower)
  ) {
    return false;
  }
  return /\b(confirmed and recorded|has been recorded|successfully recorded|receivable is now added|transaction was recorded|was recorded|confirmation has been received|will now be recorded|is being recorded|now recorded)\b/i.test(lower);
}

/** Detects standalone confirmation phrases typed as chat text. */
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

/** Does the text look like the assistant prepared a draft? */
function mentionsDraft(text) {
  return /(draft|awaiting your confirmation|pending your confirmation|confirm the transaction|draft details|has been created|expires on)/i.test(text || '');
}

function isPendingStatus(rawStatus) {
  const s = String(rawStatus ?? '').replace(/[_\-\s]/g, '').toLowerCase();
  return s === 'pendingconfirmation' || s === 'pending' || s === 'awaitingconfirmation';
}

export function Advisor() {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [error, setError] = useState('');
  const [feedbackGiven, setFeedbackGiven] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await aiAdvisorService.getConversations();
        if (!cancelled) setConversations(list);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load conversations.');
      } finally {
        if (!cancelled) setIsLoadingList(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!isLoadingConversation) inputRef.current?.focus();
  }, [isLoadingConversation, activeConversationId]);

  const refreshConversations = async () => {
    try {
      const list = await aiAdvisorService.getConversations();
      setConversations(list);
    } catch {
      // non-fatal
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setInput('');
    setError('');
    setFeedbackGiven(null);
    inputRef.current?.focus();
  };

  const handleSelectConversation = async (id) => {
    if (id === activeConversationId) return;
    setActiveConversationId(id);
    setIsLoadingConversation(true);
    setError('');
    setFeedbackGiven(null);
    try {
      const conv = await aiAdvisorService.getConversation(id);
      setMessages(conv.messages || []);
    } catch (err) {
      if (err.status === 404) {
        await refreshConversations();
        handleNewChat();
      } else {
        setError(err.message || 'Could not load that conversation.');
      }
    } finally {
      setIsLoadingConversation(false);
    }
  };

  /** Does this conversation have a draft still awaiting confirmation? */
  const hasPendingDraft = () =>
    messages.some((m) => {
      if (m.role !== 'assistant') return false;
      const info = extractDraft(m);
      if (!info) return false;
      const cached = queryClient.getQueryData(['ai-draft', info.draftId]);
      const statusRaw = cached?.status ?? info.draft?.status ?? 'PendingConfirmation';
      return isPendingStatus(statusRaw);
    });

  const handleSend = async (text) => {
    const message = (text ?? input).trim();
    if (!message || isSending) return;
    setError('');

    // Intercept typed confirmation phrases when a draft exists in the
    // conversation — prevents the LLM from hallucinating "confirmed" text
    // without a real call to /drafts/{id}/confirm.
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
              'To record the transaction, click **Confirm and record** on the draft card above. Typing "proceed" in the chat does not create records.',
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

    setIsSending(true);
    try {
      const response = await aiAdvisorService.sendMessage(message, activeConversationId);
      setActiveConversationId(response.conversationId);
      setMessages((curr) => [...curr, response.userMessage, response.assistantMessage]);
      setInput('');
      await refreshConversations();

      // Hydrate contextJson from the conversation if the /messages response
      // omitted draft metadata but the assistant mentioned a draft.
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
      setError(err.message || 'Unable to send your message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend();
  };

  const handleFeedback = async (rating) => {
    if (!activeConversationId || feedbackGiven != null) return;
    try {
      await aiAdvisorService.submitFeedback(activeConversationId, rating);
      setFeedbackGiven(rating);
    } catch (err) {
      setError(err.message || 'Could not submit feedback.');
    }
  };

  const hasMessages = messages.length > 0;
  const lastAssistantIndex = messages.map((m) => m.role).lastIndexOf('assistant');

  return (
    <div className="-mx-4 sm:-mx-8 -my-6 h-[calc(100vh-4rem)] lg:h-screen flex bg-paper">
      {/* Sidebar — conversation history */}
      <aside className="hidden md:flex w-64 lg:w-72 border-r border-line bg-white flex-col shrink-0">
        <div className="p-3 border-b border-line">
          <Button onClick={handleNewChat} className="w-full">
            <Plus size={16} /> New chat
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {isLoadingList ? (
            <p className="p-4 text-xs text-muted">Loading…</p>
          ) : conversations.length === 0 ? (
            <p className="p-4 text-xs text-muted">
              No conversations yet. Start a new chat to ask about your business.
            </p>
          ) : (
            <div className="space-y-1">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  className={cn(
                    'w-full text-left px-3 py-2.5 rounded-md transition-colors',
                    activeConversationId === conv.id
                      ? 'bg-surface-2 text-ink font-medium'
                      : 'text-muted hover:text-ink hover:bg-surface'
                  )}
                >
                  <p className="text-sm truncate">
                    {conv.title || 'Untitled conversation'}
                  </p>
                  <p className="text-xs text-muted mt-0.5 truncate">
                    {formatDate(conv.updatedAtUtc ?? conv.createdAtUtc)}
                    {conv.messageCount != null && (
                      <> · {conv.messageCount} message{conv.messageCount === 1 ? '' : 's'}</>
                    )}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-line bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="h-9 w-9 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0"
              aria-hidden
            >
              <MessageSquareText size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-lg text-ink leading-tight">
                AI Debt Advisor
              </h1>
              <p className="text-xs text-muted truncate">
                Answers grounded in your recorded transactions
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleNewChat}
            className="md:hidden shrink-0"
          >
            <Plus size={14} /> New
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 bg-paper">
          {isLoadingConversation ? (
            <div className="flex items-center justify-center py-12">
              <LoadingState label="Loading conversation…" />
            </div>
          ) : !hasMessages ? (
            <EmptyState onAsk={handleSend} />
          ) : (
            <>
              {messages.map((m, i) => {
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
                return (
                  <div key={m.id ?? i}>
                    <MessageBubble message={m} />
                    {draftInfo && (
                      <DraftPreview
                        draftId={draftInfo.draftId}
                        initialDraft={draftInfo.draft}
                      />
                    )}
                    {isHallucination && (
                      <div className="mt-2 ml-9 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-ink">
                        <AlertTriangle size={14} className="text-warning shrink-0 mt-0.5" />
                        <span>
                          <strong>This looks like a confirmation claim.</strong>{' '}
                          If you did not click <strong>Confirm and record</strong> on a
                          draft card, no transaction was actually created. Scroll up to
                          check for any pending drafts.
                        </span>
                      </div>
                    )}
                    {missingDraftMeta && (
                      <div className="mt-2 ml-9 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-ink">
                        <AlertTriangle size={14} className="text-warning shrink-0 mt-0.5" />
                        <span>
                          This reply references a transaction draft, but the response did
                          not include a draft ID (<code className="font-mono text-[11px]">contextJson</code>{' '}
                          / <code className="font-mono text-[11px]">draftId</code>), so
                          Confirm/Cancel buttons cannot be shown.
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
              {isSending && <TypingIndicator />}
              {!isSending && lastAssistantIndex >= 0 && feedbackGiven == null && (
                <FeedbackBar onRate={handleFeedback} />
              )}
              {feedbackGiven != null && !isSending && (
                <p className="text-xs text-muted text-center py-2">
                  Thanks for your feedback.
                </p>
              )}
            </>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
            >
              {error}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="border-t border-line bg-white px-4 sm:px-6 py-3">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                activeConversationId
                  ? 'Ask a follow-up question…'
                  : 'Ask about your finances or record a transaction…'
              }
              className="flex-1 h-11 px-3 rounded-md border border-line bg-white text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
              aria-label="Message the AI advisor"
              disabled={isSending || isLoadingConversation}
              maxLength={2000}
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending || isLoadingConversation}
              className="h-11 w-11 rounded-md bg-accent text-white hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0"
              aria-label="Send message"
            >
              {isSending
                ? <Loader2 size={16} className="animate-spin" />
                : <Send size={16} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onAsk }) {
  return (
    <div className="max-w-2xl mx-auto py-6">
      <div className="text-center mb-8">
        <div
          className="mx-auto h-14 w-14 rounded-full bg-accent/10 text-accent flex items-center justify-center"
          aria-hidden
        >
          <MessageSquareText size={24} strokeWidth={1.5} />
        </div>
        <h2 className="mt-4 font-display text-2xl text-ink">
          Ask about your money
        </h2>
        <p className="mt-2 text-muted text-sm measure mx-auto">
          Ask questions about your customers, suppliers, and cash. Or tell
          the advisor to record a credit sale — you'll be able to review
          and confirm before anything is saved.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onAsk(s)}
            className="text-left text-sm px-4 py-3 rounded-md border border-line bg-white text-ink hover:border-accent hover:bg-accent/5 transition-colors"
          >
            {s}
          </button>
        ))}
      </div>
      <p className="mt-8 text-center text-xs text-muted">
        The advisor can answer questions and prepare transaction drafts.
        Nothing is recorded until you click{' '}
        <strong className="text-ink">Confirm and record</strong> on a draft card.
      </p>
    </div>
  );
}

function MessageBubble({ message }) {
  const isSystem = message.provider === 'system';
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] bg-accent text-white rounded-lg rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap break-words">
          {message.content}
        </div>
      </div>
    );
  }
  return (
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
          <FormattedMessage content={message.content} />
        </div>
        {message.createdAtUtc && !isSystem && (
          <p className="text-xs text-muted mt-1 px-1">
            {formatDate(message.createdAtUtc)}
            {message.provider && (
              <span className="text-muted/70"> · {message.provider}</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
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
  );
}

function FeedbackBar({ onRate }) {
  return (
    <div className="flex items-center justify-center gap-3 py-2 text-xs text-muted">
      <span>Was this conversation helpful?</span>
      <button
        onClick={() => onRate(5)}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-line hover:border-accent hover:text-accent transition-colors"
        aria-label="Yes, helpful"
      >
        <ThumbsUp size={12} /> Yes
      </button>
      <button
        onClick={() => onRate(1)}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-line hover:border-accent hover:text-accent transition-colors"
        aria-label="No, not helpful"
      >
        <ThumbsDown size={12} /> No
      </button>
    </div>
  );
}