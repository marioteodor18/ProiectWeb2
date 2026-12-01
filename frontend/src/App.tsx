import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Moon, Sun, Trees, User as UserIcon } from 'lucide-react';
import { AccountSettings } from './components/AccountSettings';
import { AuthScreen } from './components/AuthScreen';
import { GuestPortal } from './components/GuestPortal';
import { ManagerPanel } from './components/ManagerPanel';
import { OwnerDashboard } from './components/OwnerDashboard';
import { StaffPOS } from './components/StaffPOS';
import { FullScreenQrScannerModal } from './components/FullScreenQrScannerModal';
import { AwardPointsModal, ScannedGuest } from './components/AwardPointsModal';
import { NotificationBell, NotificationItem } from './components/NotificationBell';
import { apiFetch, getStoredToken, setStoredToken } from './lib/api';
import { AuthUser, LocationItem } from './types/loyalty';

type ViewMode = 'guest' | 'staff' | 'manager' | 'owner' | 'account';

function defaultViewForRole(role: AuthUser['role']): ViewMode {
  if (role === 'OWNER') return 'owner';
  if (role === 'MANAGER') return 'manager';
  if (role === 'STAFF') return 'staff';
  return 'guest';
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [view, setView] = useState<ViewMode>('guest');
  const [checkingSession, setCheckingSession] = useState(true);
  const [dark, setDark] = useState(() => localStorage.getItem('pw2_theme') === 'dark');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    if (profileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileMenuOpen]);

  // Global Quick QR Scanner & Award Modal
  const [globalScannerOpen, setGlobalScannerOpen] = useState(false);
  const [globalAwardModalOpen, setGlobalAwardModalOpen] = useState(false);
  const [globalScannedGuest, setGlobalScannedGuest] = useState<ScannedGuest | null>(null);

  async function handleGlobalScan(code: string) {
    setGlobalScannerOpen(false);
    try {
      const res = await apiFetch<{ guests: ScannedGuest[] }>(
        `/api/staff/guests/lookup?q=${encodeURIComponent(code.trim())}`
      );
      if (res.guests && res.guests.length > 0) {
        setGlobalScannedGuest(res.guests[0]);
        setGlobalAwardModalOpen(true);
      } else {
        alert(`Nu a fost găsit niciun oaspete cu codul: ${code}`);
      }
    } catch {
      alert('Eroare la identificarea oaspetelui.');
    }
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('pw2_theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Reset accidental mobile pinch-zoom and horizontal offset when tapping buttons/tabs
  useEffect(() => {
    function resetMobileZoom() {
      if (window.scrollX !== 0) {
        window.scrollTo(0, window.scrollY);
      }
      document.documentElement.scrollLeft = 0;
      document.body.scrollLeft = 0;

      const vv = window.visualViewport;
      if (vv && vv.scale > 1.01) {
        const viewport = document.querySelector('meta[name="viewport"]');
        if (viewport) {
          viewport.setAttribute(
            'content',
            'width=device-width, initial-scale=1.0, maximum-scale=1.0'
          );
          window.setTimeout(() => {
            viewport.setAttribute('content', 'width=device-width, initial-scale=1.0');
            window.scrollTo(0, window.scrollY);
          }, 60);
        }
      }
    }

    function handleInteractionClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, [role="tab"]')) {
        resetMobileZoom();
      }
    }

    function handleFocusOut(e: FocusEvent) {
      const target = e.target as HTMLElement | null;
      if (!target?.matches('input, textarea, select')) return;
      window.setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (active?.matches('input, textarea, select')) return;
        const maxScrollY = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );
        if (window.scrollY > maxScrollY || window.scrollX !== 0) {
          window.scrollTo({
            top: Math.min(window.scrollY, maxScrollY),
            left: 0,
            behavior: 'smooth',
          });
        }
      }, 100);
    }

    document.addEventListener('click', handleInteractionClick, true);
    document.addEventListener('focusout', handleFocusOut, true);
    return () => {
      document.removeEventListener('click', handleInteractionClick, true);
      document.removeEventListener('focusout', handleFocusOut, true);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const vv = window.visualViewport;
    if (vv && vv.scale > 1.01) {
      const viewport = document.querySelector('meta[name="viewport"]');
      if (viewport) {
        viewport.setAttribute(
          'content',
          'width=device-width, initial-scale=1.0, maximum-scale=1.0'
        );
        window.setTimeout(() => {
          viewport.setAttribute('content', 'width=device-width, initial-scale=1.0');
          window.scrollTo(0, window.scrollY);
        }, 60);
      }
    }
  }, [view]);

  useEffect(() => {
    async function init() {
      try {
        const locRes = await apiFetch<{ locations: LocationItem[] }>('/api/locations');
        setLocations(locRes.locations);
      } catch {
        // Non-blocking if backend still starting
      }

      const token = getStoredToken();
      if (!token) {
        setCheckingSession(false);
        return;
      }

      try {
        const me = await apiFetch<AuthUser>('/api/auth/me');
        setUser(me);
        setView(defaultViewForRole(me.role));
      } catch {
        setStoredToken(null);
      } finally {
        setCheckingSession(false);
      }
    }
    init();
  }, []);

  function handleNotificationClick(notification: NotificationItem) {
    if (!user) return;
    if (notification.type === 'APPROVAL_NEEDED') {
      if (user.role === 'MANAGER' || user.role === 'OWNER') {
        setView('manager');
      }
    } else if (notification.type === 'FRAUD_ALERT') {
      if (user.role === 'OWNER') {
        setView('owner');
      } else if (user.role === 'MANAGER') {
        setView('manager');
      }
    } else if (user.role === 'GUEST') {
      setView('guest');
    } else if (user.role === 'STAFF') {
      setView('staff');
    } else if (user.role === 'MANAGER') {
      setView('manager');
    } else if (user.role === 'OWNER') {
      setView('owner');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
  }

  const isGuestPortalView = Boolean((user && user.role === 'GUEST' && view === 'guest') || (!checkingSession && !user));
  const isManagerForestView = Boolean(
    user &&
      ((user.role === 'MANAGER' || user.role === 'OWNER') && view === 'manager' ||
        (user.role !== 'GUEST' && view === 'staff'))
  );
  const isDarkHeaderView = isGuestPortalView || isManagerForestView;

  return (
    <div
      className={`min-h-[100dvh] flex flex-col ${
        !user
          ? 'bg-[#FBF8F3] text-stone-800 dark:bg-[#0F2A1E] dark:text-[#ecf3ee]'
          : isManagerForestView
          ? 'bg-[#F5F6F2] text-stone-800 dark:bg-[#07100b] dark:text-[#ecf3ee]'
          : isGuestPortalView
          ? 'bg-[#FAF8F5] text-stone-800 dark:bg-[#07100b] dark:text-[#ecf3ee]'
          : 'bg-[var(--color-bg)] text-[var(--color-text)]'
      }`}
    >
      <header
        className={`sticky top-0 z-20 backdrop-blur ${
          isDarkHeaderView
            ? `border-b border-white/10 ${isManagerForestView ? 'bg-[#0D291A]' : 'bg-[#0A1C13]'} text-white`
            : 'border-b border-[var(--color-border)] bg-[var(--color-surface)]/95'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Trees className="h-5 w-5 shrink-0 text-[var(--color-brand)]" />
            <span className="truncate text-xs font-bold sm:text-base">
              Poiana Avrigului &amp; Green Garden
            </span>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <div className="hidden flex-wrap gap-1 sm:flex">
                {user.role === 'OWNER' && (
                  <button
                    type="button"
                    onClick={() => setView('owner')}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium ${
                      view === 'owner'
                        ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                        : 'hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    Dashboard
                  </button>
                )}
                {(user.role === 'MANAGER' || user.role === 'OWNER') && (
                  <button
                    type="button"
                    onClick={() => setView('manager')}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium ${
                      view === 'manager'
                        ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                        : 'hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    Management
                  </button>
                )}
                {user.role !== 'GUEST' && (
                  <button
                    type="button"
                    onClick={() => setView('staff')}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium ${
                      view === 'staff'
                        ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                        : 'hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    Casă / Scanare
                  </button>
                )}
                {user.role === 'GUEST' && (
                  <button
                    type="button"
                    onClick={() => setView('guest')}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium ${
                      view === 'guest'
                        ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                        : 'hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    Cardul meu
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              aria-label={dark ? 'Activează tema luminoasă' : 'Activează tema întunecată'}
              onClick={() => setDark((d) => !d)}
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border transition ${
                isDarkHeaderView
                  ? 'border-white/20 bg-white/10 text-white hover:border-[#F5C451]'
                  : 'border-[var(--color-border)] hover:border-[var(--color-brand)]'
              }`}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && <NotificationBell onNotificationClick={handleNotificationClick} />}

            {user && (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  aria-label="Meniu cont"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className={`flex min-h-[40px] items-center gap-2 rounded-full border pl-1.5 pr-2.5 text-xs font-semibold transition ${
                    isDarkHeaderView
                      ? view === 'account' || profileMenuOpen
                        ? 'border-[#F5C451] bg-white/15 text-[#F5C451]'
                        : 'border-white/20 bg-white/10 text-white hover:border-[#F5C451]'
                      : view === 'account' || profileMenuOpen
                      ? 'border-[var(--color-brand)] bg-[var(--color-accent-soft)] text-[var(--color-brand)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-brand)]'
                  }`}
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-brand)] text-[11px] font-bold text-[var(--color-brand-fg)]">
                      {user.name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[110px] truncate sm:inline">
                    {user.name.split(' ')[0]}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl z-50">
                    <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 px-4 py-3">
                      <p className="truncate text-xs font-bold text-[var(--color-text)]">
                        {user.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                        {user.phone}
                      </p>
                    </div>
                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setView('account');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition"
                      >
                        <UserIcon className="h-4 w-4 text-[var(--color-brand)]" />
                        <span>Contul meu (Date &amp; Parolă)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleLogout();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--color-danger-text)] hover:bg-[var(--color-danger-bg)] transition"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Ieșire din cont</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile role switcher for staff/manager/owner */}
        {user && user.role !== 'GUEST' && (
          <div
            className={`flex gap-2 border-t px-4 py-2 sm:hidden ${
              isDarkHeaderView ? 'border-white/10' : 'border-[var(--color-border)]'
            }`}
          >
            {user.role === 'OWNER' && (
              <button
                type="button"
                onClick={() => setView('owner')}
                className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  view === 'owner'
                    ? 'bg-[#D4AF37] text-[#091A11] shadow-sm'
                    : isDarkHeaderView
                    ? 'bg-white/10 text-emerald-100 hover:bg-white/15'
                    : 'bg-[var(--color-surface-muted)] text-[var(--color-text)]'
                }`}
              >
                Dashboard
              </button>
            )}
            {(user.role === 'MANAGER' || user.role === 'OWNER') && (
              <button
                type="button"
                onClick={() => setView('manager')}
                className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  view === 'manager'
                    ? 'bg-[#D4AF37] text-[#091A11] shadow-sm'
                    : isDarkHeaderView
                    ? 'bg-white/10 text-emerald-100 hover:bg-white/15'
                    : 'bg-[var(--color-surface-muted)] text-[var(--color-text)]'
                }`}
              >
                Management
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('staff')}
              className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                view === 'staff'
                  ? 'bg-[#D4AF37] text-[#091A11] shadow-sm'
                  : isDarkHeaderView
                  ? 'bg-white/10 text-emerald-100 hover:bg-white/15'
                  : 'bg-[var(--color-surface-muted)] text-[var(--color-text)]'
              }`}
            >
              Casă / Scanare
            </button>
          </div>
        )}
      </header>

      <main key={view} className="animate-tab-enter flex-1 flex flex-col">
        {checkingSession ? (
          <div className="mx-auto max-w-md p-8 text-center text-sm text-[var(--color-text-muted)]">
            Se încarcă sesiunea...
          </div>
        ) : !user ? (
          <AuthScreen
            onAuthenticated={(u) => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              window.scrollTo(0, 0);
              setUser(u);
              setView(defaultViewForRole(u.role));
            }}
          />
        ) : view === 'account' ? (
          <AccountSettings
            user={user}
            onUserUpdated={(updated) => setUser(updated)}
            onBack={() => setView(defaultViewForRole(user.role))}
          />
        ) : view === 'owner' && user.role === 'OWNER' ? (
          <OwnerDashboard locations={locations} />
        ) : view === 'manager' && (user.role === 'MANAGER' || user.role === 'OWNER') ? (
          <ManagerPanel user={user} locations={locations} />
        ) : view === 'staff' && user.role !== 'GUEST' ? (
          <StaffPOS user={user} locations={locations} />
        ) : (
          <GuestPortal />
        )}
      </main>

      {/* Global Fullscreen Scanner Modal with X */}
      <FullScreenQrScannerModal
        isOpen={globalScannerOpen}
        onClose={() => setGlobalScannerOpen(false)}
        onScan={handleGlobalScan}
      />

      {/* Global Award Points Modal with Poiana / Green Garden selector */}
      <AwardPointsModal
        isOpen={globalAwardModalOpen}
        guest={globalScannedGuest}
        locations={locations}
        defaultLocationId={user?.locationId ?? undefined}
        lockedLocationId={user?.role === 'STAFF' ? user.locationId : null}
        onClose={() => setGlobalAwardModalOpen(false)}
        onScanAnother={() => {
          setGlobalAwardModalOpen(false);
          setGlobalScannerOpen(true);
        }}
      />
    </div>
  );
}
export default App;
