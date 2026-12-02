import { ChangeEvent, FormEvent, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AuthUser } from '../types/loyalty';
import { showToast } from './Toast';

interface AccountSettingsProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onBack: () => void;
}

const ROLE_LABELS: Record<AuthUser['role'], string> = {
  GUEST: 'Oaspete',
  STAFF: 'Personal Recepție / Casă',
  MANAGER: 'Manager Locație',
  OWNER: 'Proprietar / Administrator',
};

export function AccountSettings({ user, onUserUpdated, onBack }: AccountSettingsProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [email, setEmail] = useState(user.email);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string; user: AuthUser }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          phone,
          email,
          avatarUrl: avatarUrl || null,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      setSuccess(res.message);
      showToast(res.message, 'success');
      setCurrentPassword('');
      setNewPassword('');
      setShowPasswordChange(false);
      onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la actualizarea profilului.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-brand)] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Înapoi</span>
        </button>
      </div>

      <div className="space-y-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text)]">
              <User className="h-5 w-5 text-[var(--color-brand)]" />
              <span>Contul meu</span>
            </h1>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Gestionează datele tale de contact și securitatea contului.
            </p>
          </div>

          <div className="flex flex-col items-end gap-1 text-right">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-soft)] px-3 py-1 text-[11px] font-bold text-[var(--color-brand)]">
              <Shield className="h-3.5 w-3.5" />
              <span>{ROLE_LABELS[user.role]}</span>
            </span>
            {user.locationName && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
                <MapPin className="h-3 w-3" />
                <span>{user.locationName}</span>
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)] font-semibold">
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-xs text-[var(--color-success-text)] font-bold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Poză de profil */}
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 p-4">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[var(--color-brand)] bg-[var(--color-brand)] text-white flex items-center justify-center font-bold text-lg shadow-sm">
              {avatarUrl ? (
                <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
              ) : (
                <span>
                  {name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[var(--color-text)]">Fotografie de profil</p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-semibold hover:border-[var(--color-brand)] transition">
                  <Camera className="h-3.5 w-3.5 text-[var(--color-brand)]" />
                  <span>{avatarUrl ? 'Schimbă poza' : 'Încarcă poză'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-danger-text)] hover:border-[var(--color-danger-border)] transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Elimină</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                <User className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                <span>Nume complet</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nume și prenume"
                className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                <Phone className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                <span>Număr de telefon</span>
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07XXXXXXXX"
                className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                <Mail className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                <span>Adresă de email</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="adresa@email.com"
                className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Securitate
                </h3>
                {!showPasswordChange && (
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Actualizează parola de acces oricând dorești.
                  </p>
                )}
              </div>
              {!showPasswordChange ? (
                <button
                  type="button"
                  onClick={() => setShowPasswordChange(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 px-3.5 text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-brand)] transition"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[var(--color-brand)]" />
                  <span>Schimbă parola</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordChange(false);
                    setCurrentPassword('');
                    setNewPassword('');
                  }}
                  className="text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition"
                >
                  Anulează
                </button>
              )}
            </div>

            {showPasswordChange && (
              <div className="grid gap-4 sm:grid-cols-2 pt-1">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                    <span>Parola actuală</span>
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Introdu parola actuală"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                    <span>Parola nouă</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minim 4 caractere"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Buton centrat pe mijloc */}
          <div className="flex justify-center pt-3">
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[46px] min-w-[220px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-8 py-2.5 text-sm font-bold text-white shadow-md hover:bg-emerald-800 active:scale-95 disabled:opacity-50 transition"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Se salvează...' : 'Salvează modificările'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
