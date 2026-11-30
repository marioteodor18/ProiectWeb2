import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BedDouble,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coffee,
  Crown,
  Gift,
  HelpCircle,
  History,
  Info,
  KeyRound,
  Lock,
  Mail,
  Maximize2,
  Phone,
  QrCode,
  Save,
  ShieldCheck,
  Sparkles,
  Smartphone,
  Star,
  Tag,
  Ticket,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { GuestSummaryResponse, RewardItem } from '../types/loyalty';

export function GuestPortal() {
  const [summary, setSummary] = useState<GuestSummaryResponse | null>(null);
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<
    Array<{ id: string; name: string; description: string | null; multiplier: number; weekdaysOnly: boolean }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showTierModal, setShowTierModal] = useState(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<'card' | 'account'>('card');
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [selectedVoucherForModal, setSelectedVoucherForModal] = useState<{
    code: string;
    title: string;
    expiresAt: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, rewRes] = await Promise.all([
        apiFetch<GuestSummaryResponse>('/api/guest/summary'),
        apiFetch<{
          rewards: RewardItem[];
          activeCampaigns: Array<{
            id: string;
            name: string;
            description: string | null;
            multiplier: number;
            weekdaysOnly: boolean;
          }>;
        }>('/api/guest/rewards'),
      ]);
      setSummary(sumRes);
      setProfileName(sumRes.guest.name);
      setProfileEmail(sumRes.guest.email);
      setProfilePhone(sumRes.guest.phone);
      setRewards(rewRes.rewards);
      setActiveCampaigns(rewRes.activeCampaigns);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!summary?.vouchers.some((v) => v.status === 'ACTIVE')) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const hasJustExpired = summary.vouchers.some(
        (v) => v.status === 'ACTIVE' && new Date(v.expiresAt).getTime() <= current
      );
      if (hasJustExpired) {
        setSelectedVoucherForModal(null);
        loadData();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [summary, loadData]);

  async function handleGenerateVoucher(rewardId: string) {
    setError(null);
    setActionMsg(null);
    setRedeemingId(rewardId);
    try {
      const res = await apiFetch<{ voucher: { code: string; reward: { title: string } } }>(
        '/api/guest/vouchers',
        {
          method: 'POST',
          body: JSON.stringify({ rewardId }),
        }
      );
      setNowMs(Date.now());
      setActionMsg(`🎉 Felicitări! Ai deblocat: ${res.voucher.reward.title}! Cod: ${res.voucher.code}`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la generarea voucherului.');
    } finally {
      setRedeemingId(null);
    }
  }

  async function handleMarkNotificationsRead() {
    await apiFetch('/api/guest/notifications/read', { method: 'POST' });
    await loadData();
  }

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileSaving(true);
    try {
      const res = await apiFetch<{ message: string; user: { name: string; email: string; phone: string } }>(
        '/api/guest/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            name: profileName,
            email: profileEmail,
            phone: profilePhone,
            currentPassword: currentPassword || undefined,
            newPassword: newPassword || undefined,
          }),
        }
      );
      setProfileSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      await loadData();
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Eroare la actualizarea profilului.');
    } finally {
      setProfileSaving(false);
    }
  }

  if (loading && !summary) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger-text)]">
          {error ?? 'Date indisponibile.'}
        </div>
      </div>
    );
  }

  const unreadCount = summary.notifications.filter((n) => !n.readAt).length;
  const activeVouchers = summary.vouchers.filter(
    (v) => v.status === 'ACTIVE' && new Date(v.expiresAt).getTime() > nowMs
  );

  function formatRemainingTime(expiresAt: string): string {
    const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  const tierColor =
    summary.tier.tier === 'GOLD'
      ? 'var(--color-tier-gold)'
      : summary.tier.tier === 'SILVER'
      ? 'var(--color-tier-silver)'
      : 'var(--color-tier-bronze)';

  const progressPercent =
    summary.tier.tier === 'GOLD'
      ? 100
      : summary.tier.tier === 'SILVER'
      ? Math.min(100, Math.round(((summary.tier.earnedLast12Months - 150) / 350) * 100))
      : Math.min(100, Math.round((summary.tier.earnedLast12Months / 150) * 100));

  function getRewardThumbnail(code: string, imageUrl?: string | null) {
    if (imageUrl) {
      return imageUrl;
    }
    if (code.includes('MIC-DEJUN')) {
      return 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=400&auto=format&fit=crop&q=80';
    }
    if (code.includes('DESERT')) {
      return 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=400&auto=format&fit=crop&q=80';
    }
    if (code.includes('NOAPTE')) {
      return '/images/noapte-cadou.jpg';
    }
    if (code.includes('NOTA')) {
      return 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&auto=format&fit=crop&q=80';
    }
    return 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400&auto=format&fit=crop&q=80';
  }

  // Calculăm cea mai apropiată recompensă pe care oaspetele încă nu și-o permite
  const nextAffordableReward = rewards
    .filter((r) => r.pointsCost > summary.spendableBalance)
    .sort((a, b) => a.pointsCost - b.pointsCost)[0];

  const pointsNeededForNext = nextAffordableReward
    ? nextAffordableReward.pointsCost - summary.spendableBalance
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      {/* Selector Tab-uri: Cardul meu vs Contul meu */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('card')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold sm:text-sm transition ${
            activeTab === 'card'
              ? 'bg-[var(--color-brand)] text-white shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Card &amp; Puncte Fidelitate</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold sm:text-sm transition ${
            activeTab === 'account'
              ? 'bg-[var(--color-brand)] text-white shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <User className="h-4 w-4" />
          <span>Contul meu</span>
        </button>
      </div>

      {activeTab === 'account' ? (
        /* ============================================================ */
        /* TAB CONTUL MEU: EDITARE DATE & PAROLĂ                        */
        /* ============================================================ */
        <div className="space-y-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text)]">
              <User className="h-5 w-5 text-[var(--color-brand)]" />
              <span>Datele contului tău</span>
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Actualizează numărul de telefon, adresa de email sau parola contului tău de oaspete.
            </p>
          </div>

          {profileError && (
            <div className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)] font-semibold">
              {profileError}
            </div>
          )}

          {profileSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-xs text-[var(--color-success-text)] font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                  <User className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                  <span>Nume complet</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Numele tău"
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
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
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
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="adresa@email.com"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Pe această adresă primești notificările despre puncte și confirmările voucherelor.
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Securitate &amp; Schimbare Parolă (Opțional)
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                    <span>Parola curentă</span>
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Necesară pentru salvare"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                    <span>Noua parolă (opțional)</span>
                  </label>
                  <input
                    type="password"
                    minLength={4}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Lasă gol dacă nu schimbi"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={profileSaving}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 active:scale-95 disabled:opacity-50 transition"
              >
                <Save className="h-4 w-4" />
                <span>{profileSaving ? 'Se salvează...' : 'Salvează modificările'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          {/* Mesaje de stare / alerte */}
      {summary.spendableBalance < 0 && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3.5 text-sm text-[var(--color-danger-text)] shadow-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Sold negativ: {summary.spendableBalance} puncte</p>
            <p className="text-xs">
              În urma unei anulări de tranzacție ale cărei puncte au fost deja consumate, soldul
              este negativ și se va acoperi automat din următoarele acumulări.
            </p>
          </div>
        </div>
      )}

      {summary.expiringSoonLots.length > 0 && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3.5 text-sm text-[var(--color-warning-text)] shadow-sm">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Puncte care expiră în următoarele 30 de zile</p>
            <p className="text-xs">
              Ai {summary.expiringSoonLots.reduce((s, l) => s + l.remainingPoints, 0)} puncte care
              expiră cel mai devreme pe{' '}
              {new Date(summary.expiringSoonLots[0].expiresAt).toLocaleDateString('ro-RO')}.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm text-[var(--color-danger-text)]">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3.5 text-sm font-medium text-[var(--color-success-text)] shadow-sm">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* 1. DIGITAL LOYALTY CARD (PIESA CENTRALĂ)                     */}
      {/* ============================================================ */}
      <div className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-gradient-to-br from-[#1b5e3c] via-[#14482e] to-[#0c2f1e] p-6 text-white shadow-xl">
        {/* Glow decorativ subtil */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative z-10 space-y-6">
          {/* Header Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-200 uppercase">
                Card Digital de Fidelitate
              </p>
              <h1 className="text-lg font-extrabold sm:text-xl">
                Poiana Avrigului &amp; Green Garden
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTierModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 text-xs font-bold text-amber-300 backdrop-blur transition cursor-pointer"
                title="Apasă pentru a vedea beneficiile fiecărui nivel"
              >
                <Award className="h-4 w-4" />
                <span>NIVEL {summary.tier.tier}</span>
                <HelpCircle className="h-3 w-3 text-amber-200/80 ml-0.5" />
              </button>
            </div>
          </div>

          {/* Centru: Sold Mare + Cod QR gata de scanat */}
          <div className="grid items-center gap-6 sm:grid-cols-2">
            <div className="space-y-3 text-center sm:text-left">
              <p className="text-xs font-medium text-emerald-100/80">Sold puncte disponibile</p>
              <div className="flex items-baseline justify-center gap-2 sm:justify-start">
                <span className="text-5xl font-black tracking-tight text-white drop-shadow-sm">
                  {summary.spendableBalance}
                </span>
                <span className="text-xl font-bold text-emerald-200">puncte</span>
              </div>

              <div className="rounded-[var(--radius-sm)] bg-white/10 p-2.5 text-xs text-emerald-50 backdrop-blur">
                <p className="font-semibold text-white">{summary.guest.name}</p>
                <p className="text-emerald-200/90">{summary.guest.phone}</p>
                <p className="mt-1 font-mono text-[11px] text-emerald-300">
                  Cod card: <strong>{summary.guest.qrToken}</strong>
                </p>
              </div>
            </div>

            {/* Codul QR luminos gata de scanare */}
            <div className="flex flex-col items-center justify-center">
              <div className="rounded-[var(--radius-lg)] bg-white p-3.5 shadow-2xl ring-4 ring-white/20">
                <QRCodeSVG value={summary.guest.qrToken} size={150} level="M" />
              </div>
              <p className="mt-2 text-center text-xs font-medium text-emerald-100/90">
                Arată acest QR la casă sau recepție
              </p>
            </div>
          </div>

          {/* Bară de progres nivel */}
          <div className="space-y-1.5 border-t border-white/15 pt-4 text-xs">
            <div className="flex items-center justify-between text-emerald-100">
              <span>
                Puncte în ultimele 12 luni: <strong>{summary.tier.earnedLast12Months} pct</strong>
              </span>
              {summary.tier.nextTier ? (
                <span>
                  Încă <strong>{summary.tier.pointsToNext} pct</strong> până la{' '}
                  <strong className="text-amber-300">{summary.tier.nextTier}</strong>
                </span>
              ) : (
                <span className="font-bold text-amber-300">
                  ★ Nivel maxim Gold atins!
                </span>
              )}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-200 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Butoane Apple Wallet / Google Wallet */}
          <div className="border-t border-white/15 pt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-emerald-100/75 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-emerald-300" />
              <span>Salvează cardul în portofelul telefonului:</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWalletNotice('Cardul digital de fidelitate este gata pentru Apple Wallet!');
                  setTimeout(() => setWalletNotice(null), 4000);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0b271c]/80 hover:bg-[#0b271c] border border-white/25 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition active:scale-95"
              >
                <svg viewBox="0 0 28 22" className="h-4 w-5 shrink-0" aria-hidden="true">
                  <rect x="1" y="1" width="26" height="20" rx="4" fill="#2C2C2E" stroke="#555" strokeWidth="1" />
                  <rect x="3" y="3.5" width="22" height="5" rx="1.5" fill="#32ADE6" />
                  <rect x="3" y="6.5" width="22" height="5" rx="1.5" fill="#FFCC00" />
                  <rect x="3" y="9.5" width="22" height="5" rx="1.5" fill="#34C759" />
                  <rect x="3" y="12.5" width="22" height="5" rx="1.5" fill="#FF3B30" />
                  <path d="M1 12h8.2a5 5 0 0 0 9.6 0H27v5a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4v-5z" fill="#1C1C1E" />
                </svg>
                <span>Apple Wallet</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWalletNotice('Cardul digital de fidelitate este sincronizat pentru Google Wallet!');
                  setTimeout(() => setWalletNotice(null), 4000);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0b271c]/80 hover:bg-[#0b271c] border border-white/25 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition active:scale-95"
              >
                <svg viewBox="0 0 28 22" className="h-4 w-5 shrink-0" aria-hidden="true">
                  <rect x="2" y="2" width="24" height="10" rx="3" fill="#4285F4" />
                  <rect x="2" y="5" width="24" height="10" rx="3" fill="#34A853" />
                  <rect x="2" y="8" width="24" height="10" rx="3" fill="#FBBC04" />
                  <path d="M2 11h7.5a4.5 4.5 0 0 0 9 0H26v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-6z" fill="#EA4335" />
                </svg>
                <span>Google Wallet</span>
              </button>
            </div>
          </div>

          {walletNotice && (
            <div className="rounded-lg bg-white/20 backdrop-blur p-2 text-center text-xs text-white font-medium animate-fadeIn">
              ✓ {walletNotice}
            </div>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. VOUCHERE ACTIVE (Dacă are cel puțin un voucher activ)      */}
      {/* ============================================================ */}
      {activeVouchers.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold sm:text-lg">
              <Ticket className="h-5 w-5 text-[var(--color-brand)]" />
              <span>Voucherele tale active ({activeVouchers.length}/3)</span>
            </h2>
            <span className="text-xs text-[var(--color-text-muted)]">
              Gata de prezentat la recepție sau masă
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {activeVouchers.map((v) => (
              <div
                key={v.id}
                className="relative overflow-hidden flex flex-col justify-between rounded-[var(--radius-lg)] border-2 border-[var(--color-brand)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]"
              >
                {/* Imagine de fundal pentru voucherul activ */}
                <img
                  src={getRewardThumbnail(v.reward.code, v.reward.imageUrl)}
                  alt={v.reward.title}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 dark:opacity-25"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--color-surface)]/85 via-[var(--color-surface)]/70 to-[var(--color-surface)]/90" />

                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-[var(--color-success-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-success-text)]">
                      Activ · 1 singură folosință
                    </span>
                    <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2.5 py-0.5 text-xs font-mono font-bold text-amber-800 dark:text-amber-300 shadow-sm">
                      {formatRemainingTime(v.expiresAt)}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-bold">{v.reward.title}</h3>
                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                    Valabil la Pensiunea Poiana Avrigului &amp; Green Garden
                  </p>
                  <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                    * Indisponibil în sezon de vârf (1 iul – 31 aug &amp; sărbători legale).
                  </p>
                </div>

                <div
                  onClick={() =>
                    setSelectedVoucherForModal({
                      code: v.code,
                      title: v.reward.title,
                      expiresAt: v.expiresAt,
                    })
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedVoucherForModal({
                        code: v.code,
                        title: v.reward.title,
                        expiresAt: v.expiresAt,
                      });
                    }
                  }}
                  className="relative z-10 mt-3 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/90 backdrop-blur-sm p-2.5 cursor-pointer hover:border-[var(--color-brand)] transition group"
                  title="Apasă pentru a mări codul QR"
                >
                  <div>
                    <p className="text-[10px] text-[var(--color-text-muted)] flex items-center gap-1">
                      <span>Cod voucher:</span>
                      <span className="text-[9px] text-[var(--color-brand)] font-semibold group-hover:underline">
                        (Mărește QR)
                      </span>
                    </p>
                    <p className="font-mono text-sm font-extrabold text-[var(--color-brand)]">
                      {v.code}
                    </p>
                  </div>
                  <div className="relative rounded-[var(--radius-sm)] bg-white p-1.5 shadow-sm group-hover:ring-2 group-hover:ring-[var(--color-brand)] transition">
                    <QRCodeSVG value={v.code} size={70} />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-[var(--radius-sm)] opacity-0 group-hover:opacity-100 transition">
                      <Maximize2 className="h-5 w-5 text-white drop-shadow" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sugestie Progres Următoarea Recompensă (Gamification) */}
      {nextAffordableReward && pointsNeededForNext && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-brand)]/30 bg-gradient-to-r from-emerald-50/80 to-[var(--color-accent-soft)] dark:from-emerald-950/40 dark:to-neutral-900/60 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand)] text-white shadow-sm">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--color-text)]">
                Următoarea ta recompensă: <span className="text-[var(--color-brand)] font-extrabold">{nextAffordableReward.title}</span>
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                Mai ai nevoie de doar <strong className="text-[var(--color-brand)] font-bold">{pointsNeededForNext} puncte</strong> pentru a debloca acest voucher.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 shrink-0 rounded-full bg-white dark:bg-neutral-800 px-3 py-1 text-xs font-bold text-[var(--color-brand)] border border-[var(--color-border)] shadow-sm">
            <span>{Math.round((summary.spendableBalance / nextAffordableReward.pointsCost) * 100)}% atins</span>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. RECOMPENSE & BENEFICII                                     */}
      {/* ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
            <Gift className="h-6 w-6 text-[var(--color-brand)]" />
            <span>Recompense &amp; Beneficii</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] sm:text-sm">
            Alege ce vrei să primești în schimbul punctelor acumulate la mese sau cazare.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {rewards.map((r) => {
            const canAfford =
              summary.spendableBalance >= r.pointsCost && activeVouchers.length < 3;
            const pointsNeeded = r.pointsCost - summary.spendableBalance;

            return (
              <div
                key={r.id}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl border transition-all ${
                  canAfford
                    ? 'border-[var(--color-brand)] bg-[var(--color-surface)] shadow-md'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] opacity-95'
                }`}
              >
                <div>
                  {/* Poză de prezentare Recompensă */}
                  <div className="relative h-32 w-full overflow-hidden bg-neutral-100 dark:bg-neutral-800">
                    <img
                      src={getRewardThumbnail(r.code, r.imageUrl)}
                      alt={r.title}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute top-2.5 right-2.5 rounded-full bg-black/60 backdrop-blur-md px-2.5 py-1 text-[11px] font-black text-amber-300 shadow">
                      {r.pointsCost} puncte
                    </div>
                  </div>

                  <div className="p-4">
                    <h3 className="font-bold text-sm sm:text-base leading-snug text-[var(--color-text)]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-[var(--color-text-muted)] line-clamp-2 leading-relaxed">
                      {r.description}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0">
                  <div className="pt-2 border-t border-[var(--color-border)]">
                    {canAfford ? (
                      <button
                        type="button"
                        disabled={redeemingId === r.id}
                        onClick={() => handleGenerateVoucher(r.id)}
                        className="min-h-[44px] w-full rounded-xl bg-[var(--color-brand)] px-3 py-2 text-xs font-bold text-white shadow hover:bg-[var(--color-brand-hover)] active:scale-[0.99] transition disabled:opacity-50"
                      >
                        {redeemingId === r.id ? 'Se generează voucherul...' : 'Revendică voucherul'}
                      </button>
                    ) : (
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] py-1.5">
                        <span>
                          {activeVouchers.length >= 3
                            ? 'Ai atins limita de 3 vouchere active'
                            : `Mai ai nevoie de ${pointsNeeded} pct`}
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {Math.round((summary.spendableBalance / r.pointsCost) * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Campanii active (dacă sunt) */}
      {activeCampaigns.length > 0 && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-accent-soft)] p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--color-brand)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-brand)]">
              Campanii active în această perioadă
            </h3>
          </div>
          <ul className="mt-2 space-y-1.5 text-xs">
            {activeCampaigns.map((c) => {
              // Curățăm orice repetiție redundantă de tip (Puncte Duble) sau (2x) din titlu
              const cleanName = c.name.replace(/\s*\((puncte duble|2x|3x)\)/gi, '').trim();
              return (
                <li key={c.id}>
                  <strong>{cleanName}</strong> —{' '}
                  {c.description
                    ? c.description.replace(/\s*\(2x\)|\s*\(3x\)/gi, '')
                    : (c.weekdaysOnly ? 'Valabil de luni până vineri' : 'Valabil în toate zilele')}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* ============================================================ */}
      {/* 4. DETALII SECUNDARE: ISTORIC TRANZACȚII                     */}
      {/* ============================================================ */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-brand)] transition"
          >
            <History className="h-4 w-4" />
            <span>{showHistory ? 'Ascunde istoricul tranzacțiilor' : 'Istoric tranzacții'}</span>
            {showHistory ? <ChevronUp className="h-3.5 w-3.5 ml-1" /> : <ChevronDown className="h-3.5 w-3.5 ml-1" />}
          </button>
        </div>

        {/* Istoric derulabil */}
        {showHistory && (
          <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm">
            <h3 className="text-sm font-bold">Istoricul tranzacțiilor tale</h3>
            <div className="divide-y divide-[var(--color-border)] max-h-72 overflow-y-auto">
              {summary.ledger.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <div>
                    <p className="font-medium">{item.note}</p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {new Date(item.createdAt).toLocaleString('ro-RO')}
                      {item.location ? ` · ${item.location.name}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-bold ${
                        item.pointsDelta >= 0
                          ? 'text-[var(--color-success-text)]'
                          : 'text-[var(--color-danger-text)]'
                      }`}
                    >
                      {item.pointsDelta >= 0 ? `+${item.pointsDelta}` : item.pointsDelta} pct
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      Sold după: {item.balanceAfter}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* POPUP MODAL QR VOUCHER MĂRIT HD */}
      {selectedVoucherForModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn"
          onClick={() => setSelectedVoucherForModal(null)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center shadow-2xl space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Buton închidere X */}
            <button
              type="button"
              onClick={() => setSelectedVoucherForModal(null)}
              aria-label="Închide fereastra"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-surface-muted)] hover:bg-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="inline-block rounded-full bg-[var(--color-success-bg)] px-3 py-1 text-xs font-bold text-[var(--color-success-text)] mb-2">
                Voucher Activ
              </span>
              <h3 className="text-lg font-black text-[var(--color-text)] leading-snug">
                {selectedVoucherForModal.title}
              </h3>
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                Prezintă acest cod la recepție sau la masă pentru scanare
              </p>
            </div>

            {/* Cod QR Mărit HD */}
            <div className="flex justify-center py-2">
              <div className="rounded-2xl bg-white p-5 shadow-inner ring-4 ring-[var(--color-brand)]/20">
                <QRCodeSVG
                  value={selectedVoucherForModal.code}
                  size={240}
                  level="H"
                  includeMargin={false}
                />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Cod Alfanumeric:
              </p>
              <p className="font-mono text-xl font-black tracking-wider text-[var(--color-brand)] bg-[var(--color-surface-muted)] py-1.5 px-3 rounded-lg border border-[var(--color-border)] inline-block">
                {selectedVoucherForModal.code}
              </p>
            </div>

            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              Expiră în{' '}
              <span className="font-mono font-bold">
                {formatRemainingTime(selectedVoucherForModal.expiresAt)}
              </span>
            </p>

            <button
              type="button"
              onClick={() => setSelectedVoucherForModal(null)}
              className="w-full rounded-xl bg-[var(--color-brand)] py-3 text-sm font-bold text-white hover:bg-[var(--color-brand-hover)] transition"
            >
              Închide
            </button>
          </div>
        </div>
      )}

      {/* POPUP MODAL EXPLICATIV: NIVELURI ȘI BENEFICII VIP */}
      {showTierModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn"
          onClick={() => setShowTierModal(false)}
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl space-y-5 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowTierModal(false)}
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-surface-muted)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                <Crown className="h-3.5 w-3.5" />
                <span>Clubul VIP Poiana &amp; Green Garden</span>
              </span>
              <h3 className="text-lg font-black text-[var(--color-text)] mt-1.5">
                Nivelurile Programului de Fidelitate
              </h3>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Progresezi automat pe măsură ce acumulezi puncte la oricare dintre locațiile noastre.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              {/* Bronze */}
              <div className={`rounded-2xl border p-3.5 transition ${
                summary.tier.tier === 'BRONZE'
                  ? 'border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 shadow-sm'
                  : 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/40'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-800 text-white font-bold text-xs">
                      B
                    </span>
                    <strong className="font-bold text-sm text-[var(--color-text)]">Nivel BRONZE</strong>
                  </div>
                  <span className="font-semibold text-[var(--color-text-muted)]">0 – 149 puncte</span>
                </div>
                <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--color-text-muted)] list-disc list-inside">
                  <li>Acumulare continuă de puncte la mese și cazări.</li>
                  <li>Acces la toate voucherele de restaurant și desert.</li>
                  <li>Valabilitate extinsă a punctelor în cont.</li>
                </ul>
              </div>

              {/* Silver */}
              <div className={`rounded-2xl border p-3.5 transition ${
                summary.tier.tier === 'SILVER'
                  ? 'border-slate-400 bg-slate-50/60 dark:bg-slate-900/30 shadow-sm'
                  : 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/40'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-400 text-slate-900 font-bold text-xs">
                      S
                    </span>
                    <strong className="font-bold text-sm text-[var(--color-text)]">Nivel SILVER</strong>
                  </div>
                  <span className="font-semibold text-[var(--color-text-muted)]">150 – 499 puncte</span>
                </div>
                <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--color-text-muted)] list-disc list-inside">
                  <li>Toate beneficiile nivelului Bronze.</li>
                  <li>Prioritate la rezervările de mese pe terasă și foișor.</li>
                  <li>Acces la campaniile speciale cu puncte accelerate.</li>
                </ul>
              </div>

              {/* Gold */}
              <div className={`rounded-2xl border p-3.5 transition ${
                summary.tier.tier === 'GOLD'
                  ? 'border-amber-400 bg-amber-500/10 shadow-sm'
                  : 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/40'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-amber-950 font-bold text-xs">
                      ★
                    </span>
                    <strong className="font-bold text-sm text-[var(--color-text)]">Nivel GOLD (VIP)</strong>
                  </div>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">500+ puncte</span>
                </div>
                <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--color-text-muted)] list-disc list-inside">
                  <li>Statut de oaspete preferențial în ambele locații.</li>
                  <li>Late check-out gratuit la pensiune (în funcție de disponibilitate).</li>
                  <li>Acces la voucherele speciale pentru nopți cadou de cazare.</li>
                </ul>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowTierModal(false)}
              className="w-full rounded-xl bg-[var(--color-brand)] py-2.5 text-xs font-bold text-white hover:bg-[var(--color-brand-hover)] transition"
            >
              Am înțeles
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
