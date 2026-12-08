import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { cx } from '../utils/format';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
  action?: { label: string; onClick: () => void };
}

interface ToastApi {
  notify: (t: Omit<Toast, 'id'>) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE = {
  success: { icon: CheckCircle2, cls: 'text-emerald-600', bar: 'bg-emerald-500' },
  info: { icon: Info, cls: 'text-blue-600', bar: 'bg-blue-500' },
  warning: { icon: AlertTriangle, cls: 'text-amber-600', bar: 'bg-amber-500' },
  error: { icon: XCircle, cls: 'text-red-600', bar: 'bg-red-500' },
} as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const notify = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.action ? 8000 : 4500);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:w-96" aria-live="polite">
        {toasts.map((t) => {
          const { icon: Icon, cls, bar } = TONE[t.tone];
          return (
            <div key={t.id} className="pointer-events-auto relative flex w-full gap-3 overflow-hidden rounded-md border border-slate-200 bg-white p-3.5 pl-4 shadow-lg">
              <span className={cx('absolute inset-y-0 left-0 w-1', bar)} />
              <Icon className={cx('mt-0.5 h-5 w-5 shrink-0', cls)} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                {t.message && <p className="mt-0.5 text-sm text-slate-600">{t.message}</p>}
                {t.action && (
                  <button
                    className="mt-2 text-sm font-semibold text-blue-600 hover:text-blue-700"
                    onClick={() => {
                      t.action!.onClick();
                      dismiss(t.id);
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button onClick={() => dismiss(t.id)} className="h-6 w-6 shrink-0 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Dismiss">
                <X className="mx-auto h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
