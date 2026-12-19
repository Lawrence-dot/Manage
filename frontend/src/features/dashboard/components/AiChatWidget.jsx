// src/features/dashboard/components/AiChatWidget.jsx
import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Send, MessageSquareText, ArrowRight, Loader2 } from 'lucide-react';
import { aiAdvisorService } from '../../../services/aiAdvisor';
import { extractDraft } from '../../advisor/draftExtractor';
import { DraftPreview } from '../../advisor/components/DraftPreview';

const SUGGESTIONS = [
  'How much do my customers owe me?',
  'Who are my top five debtors?',
  'Record ₦25,000 credit for Olamide for provisions.',
  'How much do I owe my suppliers?',
];

export function AiChatWidget() {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const ask = async (text) => {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    setError('');
    setInput('');
    setLoading(true);
    try {
      const response = await aiAdvisorService.sendMessage(message, conversationId);
      setConversationId(response.conversationId);
      setMessages((curr) => [...curr, response.userMessage, response.assistantMessage]);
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
      <div className="rounded-lg border border-line bg-white overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-9 w-9 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0" aria-hidden>
              <MessageSquareText size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg text-ink leading-tight">Ask about your money</h2>
              <p className="text-xs text-muted mt-0.5">
                Answers grounded in your recorded transactions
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
        <div ref={scrollRef} className="px-5 py-4 max-h-[420px] overflow-y-auto space-y-4">
          {messages.length === 0 ? (
            <div>
              <p className="text-sm text-muted mb-3">Try asking:</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="text-sm px-3 py-2 rounded-md border border-line bg-white text-ink hover:border-accent hover:bg-accent/5 transition-colors text-left"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => {
              const draftInfo = m.role === 'assistant' ? extractDraft(m) : null;
              return (
                <div key={m.id ?? i}>
                  {m.role === 'user' ? (
                    <div className="flex justify-end">
                      <div className="max-w-[80%] bg-accent text-white rounded-lg rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap break-words">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <div className="h-7 w-7 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0 mt-0.5" aria-hidden>
                        <MessageSquareText size={14} strokeWidth={1.75} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="bg-surface rounded-lg rounded-tl-sm px-4 py-2.5 text-sm text-ink whitespace-pre-wrap break-words">
                          {m.content}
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
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-2 text-muted text-sm">
              <div className="h-7 w-7 rounded-full bg-accent/10 text-accent flex items-center justify-center" aria-hidden>
                <MessageSquareText size={14} strokeWidth={1.75} />
              </div>
              <div className="flex items-center gap-1" aria-label="Thinking">
                <span className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse" style={{ animationDelay: '150ms' }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted animate-pulse" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-line px-3 py-3">
          {error && (
            <p className="text-xs text-danger mb-2 px-1" role="alert">{error}</p>
          )}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                conversationId
                  ? 'Ask a follow-up…'
                  : 'Ask about your business or record a transaction…'
              }
              className="flex-1 h-11 px-3 rounded-md border border-line bg-white text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
              aria-label="Message the AI advisor"
              disabled={loading}
              maxLength={2000}
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="h-11 w-11 rounded-md bg-accent text-white hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0"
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