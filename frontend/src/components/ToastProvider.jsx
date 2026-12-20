import { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { cn } from '../lib/utils';

const ToastContext = createContext(null);

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertTriangle,
};

const TONES = {
  info: 'border-line bg-paper text-ink',
  success: 'border-success/30 bg-success/5 text-ink',
  warning: 'border-warning/30 bg-warning/5 text-ink',
  danger: 'border-danger/30 bg-danger/5 text-ink',
};

const ICON_TONES = {
  info: 'text-accent',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((curr) => curr.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entry = { id, variant: 'info', autoDismissMs: 6000, ...toast };
    setToasts((curr) => [...curr, entry]);
    if (entry.autoDismissMs !== null) {
      setTimeout(() => dismiss(id), entry.autoDismissMs);
    }
    return id;
  }, [dismiss]);

  const value = { push, dismiss };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

function ToastViewport({ toasts, onDismiss }) {
  return (
    <div
      className="fixed top-4 right-4 z-[70] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon = ICONS[t.variant] ?? ICONS.info;
          const toneClass = TONES[t.variant] ?? TONES.info;
          const iconClass = ICON_TONES[t.variant] ?? ICON_TONES.info;

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'pointer-events-auto rounded-lg border shadow-lg p-3.5 flex items-start gap-3',
                toneClass
              )}
              role="status"
            >
              <span className={cn('shrink-0 mt-0.5', iconClass)} aria-hidden>
                <Icon size={18} strokeWidth={2} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink">{t.title}</p>
                {t.message && (
                  <p className="mt-0.5 text-xs text-muted whitespace-pre-wrap">{t.message}</p>
                )}
                {t.action && (
                  <button
                    onClick={() => { t.action.onClick(); onDismiss(t.id); }}
                    className="mt-2 text-xs font-medium text-accent hover:underline"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button
                onClick={() => onDismiss(t.id)}
                className="shrink-0 p-1 -m-1 text-muted hover:text-ink rounded"
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
