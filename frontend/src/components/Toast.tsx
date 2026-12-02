import { useEffect, useState } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'error';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

type Listener = (toast: ToastItem) => void;

const listeners = new Set<Listener>();
let nextToastId = 1;

export function showToast(message: string, variant: ToastVariant = 'success'): void {
  const item: ToastItem = { id: nextToastId++, message, variant };
  listeners.forEach((fn) => fn(item));
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast: Listener = (item) => {
      setToasts((prev) => [...prev.slice(-2), item]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-16 right-4 z-[60] flex max-w-[calc(100vw-2rem)] flex-col gap-2 sm:w-96"
    >
      {toasts.map((t) => {
        const Icon =
          t.variant === 'error' ? XCircle : t.variant === 'info' ? Info : CheckCircle2;
        const borderClass =
          t.variant === 'error'
            ? 'border-red-500/40 bg-red-950/95 text-red-100'
            : t.variant === 'info'
            ? 'border-[#D9A12B]/45 bg-[#0D291A]/95 text-[#F5E1A4]'
            : 'border-emerald-400/40 bg-[#0A1C13]/95 text-emerald-50';
        const iconClass =
          t.variant === 'error'
            ? 'text-red-400'
            : t.variant === 'info'
            ? 'text-[#F5C451]'
            : 'text-emerald-400';

        return (
          <div
            key={t.id}
            role="status"
            className={`toast-enter pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md ${borderClass}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              aria-label="Închide notificarea"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="shrink-0 rounded-lg p-0.5 opacity-70 hover:opacity-100 transition"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
