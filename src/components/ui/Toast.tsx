/**
 * نظام التنبيهات (Toasts) مع زر تراجع (Undo)
 * يغني عن alert/confirm القبيحة ويسمح بتراجع عن الحذف.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, AlertTriangle, Info, X, Undo2 } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  detail?: string;
  undoLabel?: string;
  onUndo?: () => void;
  duration: number;
}

interface ToastContextValue {
  push: (
    kind: ToastKind,
    message: string,
    opts?: { detail?: string; undoLabel?: string; onUndo?: () => void; duration?: number }
  ) => void;
  success: (message: string, opts?: { detail?: string; onUndo?: () => void; undoLabel?: string }) => void;
  error: (message: string, opts?: { detail?: string }) => void;
  info: (message: string, opts?: { detail?: string }) => void;
  warning: (message: string, opts?: { detail?: string; onUndo?: () => void; undoLabel?: string }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let counter = 0;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<Record<number, number>>({});

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const push = useCallback<ToastContextValue['push']>(
    (kind, message, opts) => {
      const id = ++counter;
      const duration = opts?.duration ?? (opts?.onUndo ? 9000 : kind === 'error' ? 7000 : 4000);
      const item: ToastItem = {
        id,
        kind,
        message,
        detail: opts?.detail,
        undoLabel: opts?.undoLabel,
        onUndo: opts?.onUndo,
        duration,
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      timers.current[id] = window.setTimeout(() => remove(id), duration);
    },
    [remove]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      push,
      success: (m, o) => push('success', m, o),
      error: (m, o) => push('error', m, o),
      info: (m, o) => push('info', m, o),
      warning: (m, o) => push('warning', m, o),
    }),
    [push]
  );

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach((id) => clearTimeout(id));
  }, []);

  const styles: Record<ToastKind, { bg: string; border: string; icon: React.ReactNode }> = {
    success: {
      bg: 'bg-emerald-50',
      border: 'border-emerald-300',
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />,
    },
    error: {
      bg: 'bg-rose-50',
      border: 'border-rose-300',
      icon: <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />,
    },
    warning: {
      bg: 'bg-amber-50',
      border: 'border-amber-300',
      icon: <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />,
    },
    info: {
      bg: 'bg-sky-50',
      border: 'border-sky-300',
      icon: <Info className="w-5 h-5 text-sky-700 shrink-0" />,
    },
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] w-[min(94vw,30rem)] space-y-2 no-print pointer-events-none">
        {toasts.map((t) => {
          const s = styles[t.kind];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border shadow-lg ${s.bg} ${s.border} animate-[fadeIn_.18s_ease-out]`}
              role="status"
            >
              {s.icon}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-900 leading-snug">{t.message}</p>
                {t.detail && (
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{t.detail}</p>
                )}
              </div>
              {t.onUndo && (
                <button
                  onClick={() => {
                    t.onUndo?.();
                    remove(t.id);
                  }}
                  className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 border border-slate-300 hover:bg-white text-[11px] font-bold text-slate-800"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  {t.undoLabel || 'تراجع'}
                </button>
              )}
              <button
                onClick={() => remove(t.id)}
                className="shrink-0 text-slate-400 hover:text-slate-700"
                aria-label="إغلاق"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
