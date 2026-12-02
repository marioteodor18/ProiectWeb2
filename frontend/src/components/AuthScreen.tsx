import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Trees,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, ApiError, setStoredToken } from '../lib/api';
import { AuthUser } from '../types/loyalty';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot password inline flow
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState<string | null>(null);
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  async function handleForgotSendCode() {
    setError(null);
    setForgotSuccess(null);
    setForgotLoading(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        resetSessionToken: string | null;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: forgotIdentifier }),
      });
      setForgotResetToken(res.resetSessionToken);
      setForgotSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la trimiterea codului.');
    } finally {
      setForgotLoading(false);
    }
  }

  async function handleForgotResetSubmit() {
    if (!forgotResetToken) return;
    setError(null);
    setForgotSuccess(null);
    setForgotLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetSessionToken: forgotResetToken,
          code: forgotCode,
          newPassword: forgotNewPassword,
        }),
      });
      setForgotSuccess(res.message);
      setForgotOpen(false);
      setForgotResetToken(null);
      setForgotCode('');
      setForgotNewPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la resetarea parolei.');
    } finally {
      setForgotLoading(false);
    }
  }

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
          body: JSON.stringify({
            name,
            phone,
            email: email.trim() || undefined,
            password,
            consentAccepted,
          }),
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

  return (
    <div className="mx-auto flex w-full flex-1 max-w-md flex-col bg-[#FBF8F3] dark:bg-[#0F2A1E] sm:my-6 sm:flex-none sm:overflow-hidden sm:rounded-[36px] sm:border sm:border-[#E6DEC8] dark:sm:border-white/10 sm:shadow-2xl">
      {/* HERO PHOTOGRAPH HEADER */}
      <div className="relative flex h-[230px] shrink-0 flex-col justify-center overflow-hidden bg-[#091A13]">
        <img
          src="https://cf.bstatic.com/xdata/images/hotel/max1024x768/548063440.jpg?k=dd64ad23f6e1c64cc15b11f7c162afe50a2ebff1b70e4d7021c69bc77e1cd300&o="
          alt="Poiana Avrigului & Green Garden"
          className="hero-ken-burns absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#091A13]/75 via-[#091A13]/45 to-[#091A13]/95" />

        {/* Brand Emblem & Title */}
        <div className="relative z-10 px-6 pb-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5C365]/50 bg-[#0F2A1E]/90 shadow-xl backdrop-blur-md">
            <Trees className="h-6 w-6 text-[#E5C365]" />
          </div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-white leading-snug drop-shadow-md">
            Poiana Avrigului &amp; Green Garden
          </h1>
        </div>
      </div>

      {/* MAIN INTERACTIVE LOGIN CARD (Overlaps Hero smoothly) */}
      <div className="relative z-20 -mt-8 flex flex-1 flex-col justify-between rounded-t-[32px] bg-[#FBF8F3] dark:bg-[#0F2A1E] px-6 pt-6 pb-7 shadow-[0_-12px_30px_rgba(9,26,19,0.35)]">
        <div>
          {forgotSuccess && !forgotOpen && (
            <div className="mb-4 rounded-2xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              ✓ {forgotSuccess}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <div className="animate-tab-enter space-y-4">
              <div>
                <h2 className="text-2xl font-extrabold leading-tight text-[#091A13] dark:text-white">
                  Accesează contul tău
                </h2>
                <p className="mt-1 text-xs text-stone-500 dark:text-emerald-200/75">
                  Bine ai revenit! Conectează-te pentru puncte și beneficii.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label
                    className="mb-1 block text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                    htmlFor="login-identifier"
                  >
                    Email sau telefon *
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="nume@email.ro / 0740..."
                      className="min-h-[46px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-3.5 py-3 text-sm font-medium text-[#091A13] dark:text-white placeholder:text-stone-400 focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none focus:ring-2 focus:ring-[#D8AE48]/30 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      className="text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                      htmlFor="auth-password"
                    >
                      Parolă *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotOpen((o) => !o);
                        setForgotIdentifier(identifier);
                        setError(null);
                        setForgotSuccess(null);
                      }}
                      className="text-[11px] font-bold text-[#1F513B] dark:text-[#E5C365] hover:opacity-80 transition"
                    >
                      Ai uitat parola?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="min-h-[46px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-10 py-3 text-sm font-medium text-[#091A13] dark:text-white placeholder:text-stone-400 focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none focus:ring-2 focus:ring-[#D8AE48]/30 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-[#0F2A1E] dark:hover:text-[#E5C365] transition"
                      aria-label="Arată sau ascunde parola"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Inline Forgot Password Box */}
                {forgotOpen && (
                  <div className="animate-tab-enter space-y-2.5 rounded-2xl border border-[#E5C365]/60 bg-white dark:bg-[#091A13] p-3.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#091A13] dark:text-white">
                        Resetare parolă pe email
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotOpen(false);
                          setForgotResetToken(null);
                        }}
                        className="text-[11px] font-semibold text-stone-400 hover:text-[#091A13] dark:hover:text-white"
                      >
                        Închide
                      </button>
                    </div>

                    {forgotSuccess && (
                      <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                        ✓ {forgotSuccess}
                      </p>
                    )}

                    {!forgotResetToken ? (
                      <>
                        <p className="text-[11px] leading-relaxed text-stone-500 dark:text-emerald-200/75">
                          Introdu adresa de email sau telefonul contului și îți trimitem pe email codul de 6 cifre.
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={forgotIdentifier}
                            onChange={(e) => setForgotIdentifier(e.target.value)}
                            placeholder="Email sau telefon"
                            className="min-h-[40px] flex-1 rounded-xl border border-[#E6DEC8] dark:border-white/15 bg-[#FBF8F3] dark:bg-[#0F2A1E] px-3 text-xs text-[#091A13] dark:text-white focus:border-[#1F513B] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={forgotLoading || forgotIdentifier.trim().length < 3}
                            onClick={handleForgotSendCode}
                            className="min-h-[40px] shrink-0 rounded-xl bg-[#0F2A1E] px-3.5 text-[11px] font-extrabold text-[#F5E1A4] hover:bg-[#163B2B] transition disabled:opacity-50"
                          >
                            {forgotLoading ? 'Se trimite...' : 'Trimite'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={forgotCode}
                          onChange={(e) => setForgotCode(e.target.value)}
                          placeholder="Codul de 6 cifre din email"
                          className="min-h-[40px] w-full rounded-xl border border-[#E6DEC8] dark:border-white/15 bg-[#FBF8F3] dark:bg-[#0F2A1E] px-3 text-xs font-mono font-bold text-[#091A13] dark:text-white focus:border-[#1F513B] focus:outline-none"
                        />
                        <input
                          type="password"
                          minLength={4}
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="Parola nouă (minim 4 caractere)"
                          className="min-h-[40px] w-full rounded-xl border border-[#E6DEC8] dark:border-white/15 bg-[#FBF8F3] dark:bg-[#0F2A1E] px-3 text-xs text-[#091A13] dark:text-white focus:border-[#1F513B] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            forgotLoading ||
                            forgotCode.trim().length !== 6 ||
                            forgotNewPassword.length < 4
                          }
                          onClick={handleForgotResetSubmit}
                          className="min-h-[40px] w-full rounded-xl bg-gradient-to-r from-[#D8AE48] to-[#E5C365] text-[11px] font-extrabold text-[#091A13] transition hover:brightness-105 disabled:opacity-50"
                        >
                          {forgotLoading ? 'Se salvează...' : 'Confirmă parola nouă'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end pt-0.5">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-[#1F513B] dark:text-emerald-200/80">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#B58D2B] dark:text-[#E5C365]" />
                    Conexiune securizată
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D8AE48] via-[#E5C365] to-[#D8AE48] py-3.5 text-xs font-extrabold tracking-wide text-[#091A13] shadow-[0_8px_20px_-4px_rgba(216,174,72,0.55)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                >
                  <span>{loading ? 'Se procesează...' : 'Intră în cont'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className="text-xs font-medium text-stone-600 dark:text-emerald-200/80 hover:text-[#091A13] dark:hover:text-white transition"
                >
                  Nu ai cont încă?{' '}
                  <span className="font-extrabold text-[#0F2A1E] dark:text-[#E5C365] underline decoration-[#D8AE48] decoration-2 underline-offset-4">
                    Creează cont (+100 pct cadou)
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="animate-tab-enter space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-extrabold text-[#091A13] dark:text-white">
                    Creează cont nou
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-emerald-200/75">
                    Primești <span className="font-bold text-[#B58D2B] dark:text-[#E5C365]">+100 puncte cadou</span> la activare
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="flex items-center gap-1 text-xs font-bold text-[#163B2B] dark:text-[#E5C365] hover:opacity-80 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Înapoi</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label
                    className="mb-1 block text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                    htmlFor="reg-name"
                  >
                    Nume complet *
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nume și prenume"
                      className="min-h-[44px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-3.5 py-2.5 text-sm font-medium text-[#091A13] dark:text-white focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="mb-1 block text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                    htmlFor="reg-phone"
                  >
                    Număr de telefon *
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07XXXXXXXX"
                      className="min-h-[44px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-3.5 py-2.5 text-sm font-medium text-[#091A13] dark:text-white focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="mb-1 block text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                    htmlFor="reg-email"
                  >
                    Adresă de email <span className="font-normal opacity-70">(opțional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="adresa@email.com"
                      className="min-h-[44px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-3.5 py-2.5 text-sm font-medium text-[#091A13] dark:text-white focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="mb-1 block text-[11px] font-bold text-[#0F2A1E] dark:text-emerald-100"
                    htmlFor="reg-password"
                  >
                    Parolă *
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1F513B]/60 dark:text-emerald-300/60" />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minim 4 caractere"
                      className="min-h-[44px] w-full rounded-2xl border border-[#E6DEC8] dark:border-white/15 bg-white dark:bg-[#091A13] pl-10 pr-10 py-2.5 text-sm font-medium text-[#091A13] dark:text-white focus:border-[#1F513B] dark:focus:border-[#E5C365] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-[#0F2A1E] dark:hover:text-[#E5C365] transition"
                      aria-label="Arată sau ascunde parola"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-[11px] text-stone-600 dark:text-emerald-200/75">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    required
                    className="mt-0.5 h-4 w-4 accent-[#163B2B] dark:accent-[#E5C365]"
                  />
                  <span>
                    Sunt de acord cu prelucrarea datelor personale și notificările privind punctele.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D8AE48] to-[#E5C365] py-3.5 text-xs font-extrabold text-[#091A13] shadow-lg transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                >
                  <span>
                    {loading ? 'Se procesează...' : 'Activează cardul meu de fidelitate'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Bottom Welcome Gift Banner */}
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#163B2B]/10 dark:border-white/10 bg-[#0F2A1E]/5 dark:bg-[#091A13]/60 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F2A1E] text-[#E5C365] shadow-sm">
            <Gift className="h-4 w-4" />
          </div>
          <p className="text-[11px] leading-snug text-[#0F2A1E] dark:text-emerald-100/85">
            <span className="font-extrabold">Programul nostru:</span> Acumulezi puncte la fiecare
            vizită și deblochezi beneficii exclusive.
          </p>
        </div>
      </div>
    </div>
  );
}
