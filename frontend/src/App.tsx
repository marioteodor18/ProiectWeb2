import { useEffect, useState } from 'react';
import { Camera, LogOut, Moon, Sun, Trees, User as UserIcon } from 'lucide-react';
import { AccountSettings } from './components/AccountSettings';
import { AuthScreen } from './components/AuthScreen';
import { GuestPortal } from './components/GuestPortal';
import { ManagerPanel } from './components/ManagerPanel';
import { OwnerDashboard } from './components/OwnerDashboard';
import { StaffPOS } from './components/StaffPOS';
import { FullScreenQrScannerModal } from './components/FullScreenQrScannerModal';
import { AwardPointsModal, ScannedGuest } from './components/AwardPointsModal';
import { NotificationBell } from './components/NotificationBell';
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

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Trees className="h-5 w-5 text-[var(--color-brand)]" />
            <span className="text-sm font-bold sm:text-base">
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
                    Manager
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
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] hover:border-[var(--color-brand)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && <NotificationBell />}

            {user && (
              <button
                type="button"
                aria-label="Contul meu"
                onClick={() =>
                  setView((prev) => (prev === 'account' ? defaultViewForRole(user.role) : 'account'))
                }
                className={`flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 text-xs font-medium transition ${
                  view === 'account'
                    ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                    : 'border-[var(--color-border)] hover:border-[var(--color-brand)]'
                }`}
              >
                <UserIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Contul meu</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                aria-label="Deconectare"
                onClick={handleLogout}
                className="flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 text-xs font-medium hover:border-[var(--color-danger-border)]"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Ieșire</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile role switcher for staff/manager/owner */}
        {user && user.role !== 'GUEST' && (
          <div className="flex gap-1 overflow-x-auto border-t border-[var(--color-border)] px-4 py-1.5 sm:hidden">
            {user.role === 'OWNER' && (
              <button
                type="button"
                onClick={() => setView('owner')}
                className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                  view === 'owner'
                    ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                    : 'bg-[var(--color-surface-muted)]'
                }`}
              >
                Dashboard
              </button>
            )}
            {(user.role === 'MANAGER' || user.role === 'OWNER') && (
              <button
                type="button"
                onClick={() => setView('manager')}
                className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                  view === 'manager'
                    ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                    : 'bg-[var(--color-surface-muted)]'
                }`}
              >
                Manager
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('staff')}
              className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                view === 'staff'
                  ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
                  : 'bg-[var(--color-surface-muted)]'
              }`}
            >
              Casă / Scanare
            </button>
          </div>
        )}
      </header>

      <main>
        {checkingSession ? (
          <div className="mx-auto max-w-md p-8 text-center text-sm text-[var(--color-text-muted)]">
            Se încarcă sesiunea...
          </div>
        ) : !user ? (
          <AuthScreen
            onAuthenticated={(u) => {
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

      {/* Floating Fast Scan Button for Staff/Manager/Owner */}
      {user && user.role !== 'GUEST' && (
        <button
          type="button"
          onClick={() => setGlobalScannerOpen(true)}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 rounded-full bg-emerald-700 px-5 py-3.5 text-sm font-black text-white shadow-2xl transition-all hover:bg-emerald-800 hover:scale-105 active:scale-95 ring-4 ring-emerald-500/30"
          aria-label="Scanează QR Oaspete"
        >
          <Camera className="h-5 w-5 text-emerald-200" />
          <span>Scanează QR</span>
        </button>
      )}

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
