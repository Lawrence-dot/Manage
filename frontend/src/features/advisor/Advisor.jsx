// src/features/advisor/Advisor.jsx
import { useState, useRef, useEffect } from 'react';
import { Send, MessageSquareText } from 'lucide-react';
import { PageHeader, Button } from '../../components/ui';
import { advisorService } from '../../services/advisor';

const SUGGESTED = [
  'How much do I owe my suppliers?',
  'Which customers have overdue payments?',
  'Who should I follow up with today?',
  'Can I afford to buy more goods on credit?',
  'Which customers consistently pay on time?',
  'How much should I reserve for supplier payments?',
];

export function Advisor() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Hello. Ask me anything about your customers, suppliers, debts or cash position.',
      references: [], followUps: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const ask = async (question) => {
    if (!question.trim() || loading) return;
    setMessages((m) => [...m, { role: 'user', content: question }]);
    setInput('');
    setLoading(true);
    try {
      const response = await advisorService.ask(question);
      setMessages((m) => [...m, { role: 'assistant', ...response }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        title="AI Debt Advisor"
        description="Ask about your business finances. Answers are based on your records."
      />
      <div className="mb-4 rounded-md border border-line bg-surface p-3 text-xs text-muted">
        <strong className="text-ink font-medium">Demo mode.</strong> Responses are simulated until the backend AI service is connected. Figures are based on your current mock data.
      </div>

      {messages.length === 1 && (
        <div className="mb-6">
          <p className="text-sm text-muted mb-3">Try asking:</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((q) => (
              <button key={q} onClick={() => ask(q)}
                className="text-sm px-3 py-2 rounded-md border border-line bg-paper text-ink hover:border-accent hover:bg-accent/5 transition-colors">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-line bg-paper">
        <div className="p-5 space-y-4 max-h-[520px] overflow-y-auto">
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
              {m.role === 'user' ? (
                <div className="max-w-[85%] bg-accent text-white rounded-lg rounded-tr-sm px-4 py-2.5 text-sm">
                  {m.content}
                </div>
              ) : (
                <div className="max-w-[90%]">
                  <div className="flex items-start gap-2">
                    <div className="h-7 w-7 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0">
                      <MessageSquareText size={14} />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-ink bg-surface rounded-lg rounded-tl-sm px-4 py-2.5">
                        {m.content}
                      </p>
                      {m.references?.length > 0 && (
                        <div className="mt-2 space-y-1.5 pl-1">
                          {m.references.map((r, j) => (
                            <div key={j} className="text-xs bg-surface-2 rounded px-3 py-2">
                              <p className="text-ink font-medium">{r.label}</p>
                              <p className="text-muted">{r.detail}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {m.followUps?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.followUps.map((f, j) => (
                            <button key={j} onClick={() => ask(f)}
                              className="text-xs px-2.5 py-1.5 rounded border border-line text-muted hover:text-ink hover:border-accent bg-paper">
                              {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-muted text-sm">
              <div className="h-7 w-7 rounded-full bg-accent/10 text-accent flex items-center justify-center">
                <MessageSquareText size={14} />
              </div>
              <div className="h-4 w-4 border-2 border-line border-t-accent rounded-full animate-spin" />
              <span>Thinking…</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        <div className="border-t border-line p-3">
          <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your money…"
              className="flex-1 h-11 px-3 rounded-md border border-line bg-paper text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20"
              aria-label="Message the AI Debt Advisor"
            />
            <Button type="submit" disabled={!input.trim() || loading} aria-label="Send">
              <Send size={16} />
            </Button>
          </form>
        </div>
      </div>
    </>
  );
}