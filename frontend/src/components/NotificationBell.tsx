import { useEffect, useRef, useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
}

interface NotificationBellProps {
  onRefreshNeeded?: () => void;
  onNotificationClick?: (notification: NotificationItem) => void;
}

export function NotificationBell({ onRefreshNeeded, onNotificationClick }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  async function loadNotifications() {
    try {
      setLoading(true);
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/auth/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // Ignoră erorile silențios
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000); // refresh periodic
    return () => clearInterval(interval);
  }, []);

  // Închidere la click în exterior
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  async function handleMarkAllAsRead() {
    try {
      await apiFetch('/api/auth/notifications/read', { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() }))
      );
      if (onRefreshNeeded) onRefreshNeeded();
    } catch {
      // ignore
    }
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        aria-label="Notificări"
        onClick={() => {
          setOpen(!open);
          if (!open) {
            loadNotifications();
          }
        }}
        className={`relative flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border transition ${
          unreadCount > 0
            ? 'border-[#F5C451] bg-[#F5C451]/15 shadow-[0_0_14px_rgba(245,196,81,0.45)]'
            : 'border-[var(--color-border)] hover:border-[var(--color-brand)]'
        }`}
      >
        <Bell
          className={`h-4 w-4 ${
            unreadCount > 0 ? 'text-[#F5C451] animate-bell-ring' : 'text-current'
          }`}
        />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F5C451] px-1 text-[10px] font-black text-[#0A1C13] shadow-md animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-3 top-16 w-[min(22rem,calc(100vw-1.5rem))] sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl z-50 overflow-hidden">
          {/* Header Dropdown */}
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">Notificări</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-100 dark:bg-red-950/40 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-400">
                  {unreadCount} necitite
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="flex items-center gap-1 text-xs font-semibold text-[var(--color-brand)] hover:underline"
              >
                <Check className="h-3 w-3" />
                <span>Marchează citite</span>
              </button>
            )}
          </div>

          {/* Listă Notificări */}
          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border)]">
            {loading && notifications.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--color-text-muted)]">
                Se încarcă...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--color-text-muted)]">
                Nu ai nicio notificare în acest moment.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (onNotificationClick) {
                      onNotificationClick(n);
                    }
                  }}
                  className={`w-full text-left p-3.5 transition text-xs hover:bg-[var(--color-surface-muted)]/70 cursor-pointer ${
                    n.readAt
                      ? 'bg-[var(--color-surface)] opacity-85'
                      : 'bg-emerald-50/50 dark:bg-emerald-950/20 font-medium'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-xs ${n.readAt ? 'font-semibold' : 'font-bold text-[var(--color-brand)]'}`}>
                      {n.title}
                    </p>
                    <span className="text-[10px] text-[var(--color-text-muted)] shrink-0">
                      {new Date(n.createdAt).toLocaleDateString('ro-RO', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-text-muted)] leading-relaxed">
                    {n.body}
                  </p>
                  <span className="mt-1.5 inline-block text-[11px] font-semibold text-[var(--color-brand)]">
                    Deschide →
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
