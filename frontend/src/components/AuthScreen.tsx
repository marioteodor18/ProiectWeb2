import { FormEvent, useState } from 'react';
import { Sparkles, Trees } from 'lucide-react';
import { apiFetch, ApiError, setStoredToken } from '../lib/api';
import { AuthUser } from '../types/loyalty';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Oaspete (Gold)', identifier: 'oaspete@exemplu.ro' },
  { label: 'Recepție Poiana', identifier: 'receptie.poiana@poianaavrigului.ro' },
  { label: 'Recepție Green Garden', identifier: 'receptie.greengarden@poianaavrigului.ro' },
  { label: 'Manager Poiana', identifier: 'manager.poiana@poianaavrigului.ro' },
  { label: 'Proprietar', identifier: 'proprietar@poianaavrigului.ro' },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, phone, email, password, consentAccepted }),
        });
        setStoredToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare neașteptată.');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setMode('login');
    setIdentifier(demoEmail);
    setPassword('parola123');
    setError(null);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-brand)]">
            <Trees className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold leading-tight">
              Poiana Avrigului &amp; Green Garden
            </h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Card digital și program de fidelitate
            </p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[44px] rounded-[var(--radius-sm)] text-sm font-medium transition ${
              mode === 'login'
                ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            Autentificare
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[44px] rounded-[var(--radius-sm)] text-sm font-medium transition ${
              mode === 'register'
                ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            Înscriere (+20 pct)
          </button>
        </div>

        {mode === 'register' && (
          <div className="mb-4 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-2 text-xs text-[var(--color-success-text)]">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Primești automat 20 de puncte la înscriere și card digital QR!</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger-text)]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="login-identifier">
                Email sau număr de telefon
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="ex. oaspete@exemplu.ro sau 0740..."
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium" htmlFor="reg-name">
                  Nume complet
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ex. Andrei Popescu"
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium" htmlFor="reg-phone">
                  Număr de telefon
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07xxxxxxxx"
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium" htmlFor="reg-email">
                  Adresă de email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nume@exemplu.ro"
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="auth-password">
              Parolă
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minim 6 caractere"
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:border-[var(--color-brand)] focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--color-text-muted)]">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
              />
              <span>
                Sunt de acord cu prelucrarea datelor personale și cu primirea notificărilor
                privind punctele de fidelitate și expirarea acestora.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm font-semibold text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] disabled:opacity-60"
          >
            {loading
              ? 'Se procesează...'
              : mode === 'login'
              ? 'Intră în cont'
              : 'Creează card digital'}
          </button>
        </form>

        <div className="mt-6 border-t border-[var(--color-border)] pt-4">
          <p className="mb-2 text-xs font-medium text-[var(--color-text-muted)]">
            Acces rapid conturi demo (parolă: parola123):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.identifier}
                type="button"
                onClick={() => fillDemo(acc.identifier)}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-1.5 text-xs hover:border-[var(--color-brand)]"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
