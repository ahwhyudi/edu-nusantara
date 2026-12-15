import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';

export type FeedbackTone = 'success' | 'error' | 'danger' | 'warning' | 'info';

export interface ToastOptions {
  tone?: FeedbackTone;
  title: string;
  message?: string;
  durationMs?: number;
}

export interface ConfirmOptions {
  tone?: FeedbackTone;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface AlertPopupOptions {
  tone?: FeedbackTone;
  title: string;
  message: string;
  okLabel?: string;
}

interface ToastItem extends Required<Pick<ToastOptions, 'tone' | 'title' | 'durationMs'>> {
  id: number;
  message?: string;
  paused: boolean;
}

interface DialogState {
  mode: 'confirm' | 'alert';
  tone: FeedbackTone;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  resolve: (result: boolean) => void;
}

interface FeedbackContextValue {
  notify: (opts: ToastOptions) => void;
  notifySuccess: (title: string, message?: string, durationMs?: number) => void;
  notifyError: (title: string, message?: string, durationMs?: number) => void;
  notifyWarning: (title: string, message?: string, durationMs?: number) => void;
  notifyInfo: (title: string, message?: string, durationMs?: number) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  alertPopup: (opts: AlertPopupOptions) => Promise<void>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

const TONE_STYLES: Record<
  FeedbackTone,
  {
    iconBg: string;
    iconText: string;
    accentBar: string;
    border: string;
    confirmBtn: string;
  }
> = {
  success: {
    iconBg: 'bg-emerald-50 border border-emerald-200',
    iconText: 'text-emerald-600',
    accentBar: 'bg-emerald-500',
    border: 'border-emerald-200',
    confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-500',
  },
  error: {
    iconBg: 'bg-rose-50 border border-rose-200',
    iconText: 'text-rose-600',
    accentBar: 'bg-rose-500',
    border: 'border-rose-200',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500',
  },
  danger: {
    iconBg: 'bg-rose-50 border border-rose-200',
    iconText: 'text-rose-600',
    accentBar: 'bg-rose-500',
    border: 'border-rose-200',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500',
  },
  warning: {
    iconBg: 'bg-amber-50 border border-amber-200',
    iconText: 'text-amber-600',
    accentBar: 'bg-amber-500',
    border: 'border-amber-200',
    confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-500',
  },
  info: {
    iconBg: 'bg-violet-50 border border-violet-200',
    iconText: 'text-violet-700',
    accentBar: 'bg-violet-600',
    border: 'border-violet-200',
    confirmBtn: 'bg-violet-700 hover:bg-violet-800 text-white focus-visible:ring-violet-600',
  },
};

function ToneIcon({ tone, className }: { tone: FeedbackTone; className?: string }) {
  if (tone === 'success') return <CheckCircle2 className={className} />;
  if (tone === 'error' || tone === 'danger') return <XCircle className={className} />;
  if (tone === 'warning') return <AlertTriangle className={className} />;
  return <Info className={className} />;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const dismissToast = useCallback((id: number) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastRemoval = useCallback(
    (id: number, durationMs: number) => {
      const existingTimer = timersRef.current.get(id);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const notify = useCallback(
    ({ tone = 'info', title, message, durationMs = 3800 }: ToastOptions) => {
      const id = nextIdRef.current++;
      setToasts((prev) => {
        const next = [...prev, { id, tone, title, message, durationMs, paused: false }];
        return next.slice(-4);
      });
      scheduleToastRemoval(id, durationMs);
    },
    [scheduleToastRemoval]
  );

  const notifySuccess = useCallback(
    (title: string, message?: string, durationMs = 3800) => {
      notify({ tone: 'success', title, message, durationMs });
    },
    [notify]
  );

  const notifyError = useCallback(
    (title: string, message?: string, durationMs = 5000) => {
      notify({ tone: 'error', title, message, durationMs });
    },
    [notify]
  );

  const notifyWarning = useCallback(
    (title: string, message?: string, durationMs = 4500) => {
      notify({ tone: 'warning', title, message, durationMs });
    },
    [notify]
  );

  const notifyInfo = useCallback(
    (title: string, message?: string, durationMs = 3600) => {
      notify({ tone: 'info', title, message, durationMs });
    },
    [notify]
  );

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog((prev) => {
        if (prev) prev.resolve(false);
        return {
          mode: 'confirm',
          tone: opts.tone ?? 'warning',
          title: opts.title,
          message: opts.message,
          confirmLabel: opts.confirmLabel ?? 'Ya, Lanjutkan',
          cancelLabel: opts.cancelLabel ?? 'Batal',
          resolve,
        };
      });
    });
  }, []);

  const alertPopup = useCallback((opts: AlertPopupOptions) => {
    return new Promise<void>((resolve) => {
      setDialog((prev) => {
        if (prev) prev.resolve(false);
        return {
          mode: 'alert',
          tone: opts.tone ?? 'info',
          title: opts.title,
          message: opts.message,
          confirmLabel: opts.okLabel ?? 'Oke, Mengerti',
          cancelLabel: '',
          resolve: () => resolve(),
        };
      });
    });
  }, []);

  const closeDialog = useCallback((accepted: boolean) => {
    setDialog((prev) => {
      if (prev) {
        prev.resolve(accepted);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const focusTimer = window.setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDialog(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dialog, closeDialog]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
    };
  }, []);

  const contextValue = useMemo<FeedbackContextValue>(
    () => ({
      notify,
      notifySuccess,
      notifyError,
      notifyWarning,
      notifyInfo,
      confirm,
      alertPopup,
    }),
    [notify, notifySuccess, notifyError, notifyWarning, notifyInfo, confirm, alertPopup]
  );

  return (
    <FeedbackContext.Provider value={contextValue}>
      {children}

      {/* Floating Modern Toast Popups */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] flex flex-col gap-2.5 pointer-events-none"
        >
          {toasts.map((item) => {
            const style = TONE_STYLES[item.tone];
            return (
              <div
                key={item.id}
                role={item.tone === 'error' ? 'alert' : 'status'}
                onMouseEnter={() => {
                  const t = timersRef.current.get(item.id);
                  if (t !== undefined) {
                    window.clearTimeout(t);
                    timersRef.current.delete(item.id);
                  }
                  setToasts((prev) =>
                    prev.map((x) => (x.id === item.id ? { ...x, paused: true } : x))
                  );
                }}
                onMouseLeave={() => {
                  setToasts((prev) =>
                    prev.map((x) => (x.id === item.id ? { ...x, paused: false } : x))
                  );
                  scheduleToastRemoval(item.id, 1800);
                }}
                className={`pointer-events-auto relative overflow-hidden bg-white border ${style.border} rounded-2xl shadow-xl shadow-slate-900/10 p-4 flex items-start gap-3 animate-toast-in`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.iconBg}`}
                >
                  <ToneIcon tone={item.tone} className={`w-5 h-5 ${style.iconText}`} />
                </div>

                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="text-sm font-bold text-slate-900 leading-snug break-words">
                    {item.title}
                  </div>
                  {item.message && (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">
                      {item.message}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Tutup pemberitahuan"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>

                <div
                  aria-hidden="true"
                  className={`absolute bottom-0 left-0 right-0 h-0.5 origin-left ${style.accentBar} opacity-75`}
                  style={
                    item.paused
                      ? undefined
                      : { animation: `toastProgress ${item.durationMs}ms linear forwards` }
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Centered Interactive Confirmation & Alert Modal Popup */}
      {dialog && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-backdrop-in"
          onClick={() => closeDialog(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-modal-title"
            aria-describedby="feedback-modal-desc"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl shadow-slate-950/20 p-5 sm:p-6 animate-modal-in"
          >
            <div className="flex items-start gap-3 sm:gap-4">
              <div
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  TONE_STYLES[dialog.tone].iconBg
                }`}
              >
                <ToneIcon
                  tone={dialog.tone}
                  className={`w-5 h-5 sm:w-6 sm:h-6 ${TONE_STYLES[dialog.tone].iconText}`}
                />
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  id="feedback-modal-title"
                  className="text-lg font-bold text-slate-900 leading-snug break-words"
                >
                  {dialog.title}
                </h2>
                <p
                  id="feedback-modal-desc"
                  className="text-sm text-slate-600 mt-1.5 leading-relaxed break-words"
                >
                  {dialog.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => closeDialog(false)}
                aria-label="Tutup dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
              {dialog.mode === 'confirm' && (
                <button
                  type="button"
                  onClick={() => closeDialog(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  {dialog.cancelLabel}
                </button>
              )}
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => closeDialog(true)}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  TONE_STYLES[dialog.tone].confirmBtn
                }`}
              >
                {dialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

const FALLBACK_FEEDBACK: FeedbackContextValue = {
  notify: () => {},
  notifySuccess: () => {},
  notifyError: () => {},
  notifyWarning: () => {},
  notifyInfo: () => {},
  confirm: async () => true,
  alertPopup: async () => {},
};

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  return ctx ?? FALLBACK_FEEDBACK;
}
