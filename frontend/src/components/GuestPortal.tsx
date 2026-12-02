import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  ChevronRight,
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
import { CelebrationBurst } from './CelebrationBurst';
import { showToast } from './Toast';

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
  const [showTierModal, setShowTierModal] = useState(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rewardFilter, setRewardFilter] = useState<'ALL' | 'RESTAURANT' | 'ACCOMMODATION'>('ALL');
  const [confirmReward, setConfirmReward] = useState<RewardItem | null>(null);
  const [activeTab, setActiveTab] = useState<'card' | 'vouchers' | 'rewards' | 'history'>('card');
  const [cardQrExpanded, setCardQrExpanded] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const handledExpiredIdsRef = useRef<Set<string>>(new Set());
  const prevTierRef = useRef<string | null>(null);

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
      if (
        prevTierRef.current &&
        prevTierRef.current !== sumRes.tier.tier &&
        (sumRes.tier.tier === 'SILVER' || sumRes.tier.tier === 'GOLD')
      ) {
        setCelebrate(true);
        showToast(`Felicitări! Ai atins nivelul ${sumRes.tier.tier}!`, 'success');
      }
      prevTierRef.current = sumRes.tier.tier;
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

      const newlyExpired = summary.vouchers.filter(
        (v) =>
          v.status === 'ACTIVE' &&
          new Date(v.expiresAt).getTime() <= current &&
          !handledExpiredIdsRef.current.has(v.id)
      );

      if (newlyExpired.length > 0) {
        newlyExpired.forEach((v) => handledExpiredIdsRef.current.add(v.id));
        setSelectedVoucherForModal((prev) =>
          prev && new Date(prev.expiresAt).getTime() <= current ? null : prev
        );
        loadData();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [summary, loadData]);

  // Ascundem automat bannerul de voucher activat după 15 secunde
  useEffect(() => {
    if (!actionMsg) return;
    const timer = window.setTimeout(() => setActionMsg(null), 15000);
    return () => window.clearTimeout(timer);
  }, [actionMsg]);

  // Resetăm scroll-ul sus la schimbarea oricărui tab (Card / Vouchere / Recompense / Istoric)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeTab]);

  // Blocăm scroll-ul paginii din spate fără a muta body-ul cu position:fixed
  useEffect(() => {
    const anyModalOpen = Boolean(
      cardQrExpanded || selectedVoucherForModal || showTierModal || confirmReward
    );
    if (!anyModalOpen) return;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      document.body.style.overscrollBehavior = '';
    };
  }, [cardQrExpanded, selectedVoucherForModal, showTierModal, confirmReward]);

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
      setConfirmReward(null);
      setCelebrate(true);
      const msg = `Voucher activat pentru „${res.voucher.reward.title}”. Îl găsești în secțiunea Vouchere.`;
      setActionMsg(msg);
      showToast(msg, 'success');
      await loadData();
      setActiveTab('vouchers');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la generarea voucherului.');
    } finally {
      setRedeemingId(null);
    }
  }

  function handleSaveWalletCard(walletName: 'Apple Wallet' | 'Google Wallet') {
    const svgEl = qrWrapperRef.current?.querySelector('svg');
    if (!svgEl || !summary) return;

    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Fundal smarald
      const grad = ctx.createLinearGradient(0, 0, 720, 920);
      grad.addColorStop(0, '#1b5e3c');
      grad.addColorStop(1, '#0c2f1e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 720, 920);

      // Titlu & nivel
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CARD DIGITAL DE FIDELITATE', 360, 75);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('Poiana Avrigului & Green Garden', 360, 125);

      ctx.fillStyle = '#fcd34d';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`NIVEL ${summary.tier.tier}`, 360, 170);

      // Cutie albă pentru QR
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(140, 220, 440, 440, 28);
      ctx.fill();

      ctx.drawImage(img, 175, 255, 370, 370);

      // Cod card
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(summary.guest.qrToken, 360, 730);

      ctx.fillStyle = '#d1fae5';
      ctx.font = '20px sans-serif';
      ctx.fillText('Arată acest cod QR la recepție sau restaurant', 360, 785);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `card-poiana-avrigului-${summary.guest.qrToken}.png`;
      link.click();

      URL.revokeObjectURL(url);
      setWalletNotice(`Cardul QR a fost descărcat în telefon pentru ${walletName}!`);
      showToast(`Cardul QR a fost descărcat pentru ${walletName}!`, 'info');
      setTimeout(() => setWalletNotice(null), 5000);
    };

    img.src = url;
  }

  if (loading && !summary) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 space-y-5">
        <div className="h-52 animate-pulse rounded-3xl bg-[#0F2A1E]/25 dark:bg-white/10" />
        <div className="grid grid-cols-3 gap-2.5">
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
        </div>
        <div className="space-y-2.5">
          <div className="h-16 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
          <div className="h-16 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
          <div className="h-16 animate-pulse rounded-2xl bg-[var(--color-surface-muted)]" />
        </div>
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
      return '/images/mic-dejun.webp';
    }
    if (code.includes('DESERT')) {
      return 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=400&auto=format&fit=crop&q=80';
    }
    if (code.includes('NOAPTE')) {
      return '/images/noapte-cadou.jpg';
    }
    if (code.includes('NOTA')) {
      return '/images/restaurant.jpg';
    }
    if (code.includes('RED-100')) {
      return '/images/reducere-100.jpg';
    }
    if (code.includes('RED-250')) {
      return '/images/reducere-250.jpg';
    }
    if (code.includes('RED-500')) {
      return '/images/reducere-500.jpg';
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
    <div className="mx-auto w-full max-w-3xl overflow-x-clip space-y-5 px-4 pt-5 pb-24">
      <CelebrationBurst active={celebrate} onDone={() => setCelebrate(false)} />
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
      {/* TAB 1: CARDUL MEU (STIL FOREST + GOLD + DIGITAL PASS)        */}
      {/* ============================================================ */}
      {activeTab === 'card' && (
        <div key="tab-card" className="animate-tab-enter -mx-4 -mt-5 space-y-5">
          {/* Top Forest Header cu colțuri rotunjite jos + Hero Card Gold-Shimmer */}
          <div className="relative overflow-hidden rounded-b-[32px] bg-[#0A1C13] px-4 pt-3 pb-10 text-white shadow-lg">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#1F4B35]/35 blur-2xl" />
            <div className="pointer-events-none absolute bottom-0 left-6 h-32 w-32 rounded-full bg-amber-500/10 blur-2xl" />

            <div className="relative z-10 mb-3 px-1">
              <p className="text-lg font-extrabold tracking-tight text-[#F5C451]">
                Bine ai revenit
              </p>
            </div>

            <div className="relative z-10 rounded-3xl border border-[#F5C451]/30 bg-gradient-to-br from-[#163827] via-[#102A1D] to-[#0A1C13] p-5 shadow-xl">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C451]/40 bg-[#F5C451]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FDE08D]">
                  <Crown className="h-3.5 w-3.5 text-[#F5C451]" />
                  <span>NIVEL {summary.tier.tier}</span>
                </span>
              </div>

              <div className="mb-4">
                <p className="mb-0.5 text-xs font-medium text-emerald-200/75">
                  Soldul tău de puncte
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-white">
                    {summary.spendableBalance}
                  </span>
                  <span className="text-sm font-semibold text-[#F5C451]">puncte</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mb-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-emerald-100/90">
                    {summary.tier.nextTier
                      ? `${summary.tier.pointsToNext} puncte până la ${summary.tier.nextTier}`
                      : `Nivel Gold activ · ${summary.tier.earnedLast12Months} pct (12 luni)`}
                  </span>
                  <span className="font-bold text-[#F5C451]">{progressPercent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-white/10 bg-[#0A1C13]/90 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D9A12B] via-[#F5C451] to-[#FDE08D] transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Alertă puncte care expiră în curând (în interiorul cardului) */}
              {summary.expiringSoonLots.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('rewards')}
                  className="mb-3 flex w-full items-center justify-between gap-2.5 rounded-2xl border border-[#F5C451]/55 bg-[#F5C451]/15 px-3.5 py-2.5 text-left text-[#FDE08D] transition hover:bg-[#F5C451]/25 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <CalendarClock className="h-4 w-4 shrink-0 text-[#F5C451]" />
                    <p className="text-[11px] font-semibold leading-snug">
                      <strong className="text-[#F5C451]">
                        {summary.expiringSoonLots.reduce((s, l) => s + l.remainingPoints, 0)} puncte
                      </strong>{' '}
                      expiră pe{' '}
                      {new Date(summary.expiringSoonLots[0].expiresAt).toLocaleDateString('ro-RO')}.
                      Folosește-le din timp!
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#F5C451]" />
                </button>
              )}

              {/* Banner rapid auriu */}
              {activeVouchers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('vouchers')}
                  className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#D9A12B] to-[#F5C451] px-3.5 py-2.5 text-[#0A1C13] shadow-md transition hover:brightness-105 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-left">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#0A1C13]/15">
                      <Ticket className="h-4 w-4 text-[#0A1C13]" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold leading-tight">
                        Ai {activeVouchers.length}{' '}
                        {activeVouchers.length === 1 ? 'voucher activ!' : 'vouchere active!'}
                      </p>
                      <p className="text-[10px] font-semibold text-[#102A1D]/80">
                        Apasă să îl prezinți la recepție sau restaurant
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#0A1C13]" />
                </button>
              ) : (
                rewards.some((r) => summary.spendableBalance >= r.pointsCost) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('rewards')}
                    className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#D9A12B] to-[#F5C451] px-3.5 py-2.5 text-[#0A1C13] shadow-md transition hover:brightness-105 active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#0A1C13]/15">
                        <Star className="h-4 w-4 fill-[#0A1C13] text-[#0A1C13]" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold leading-tight">
                          Poți revendica o recompensă!
                        </p>
                        <p className="text-[10px] font-semibold text-[#102A1D]/80">
                          Apasă să alegi din catalogul de oferte
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#0A1C13]" />
                  </button>
                )
              )}
            </div>
          </div>

          {/* Card Digital suprapus (-mt-7) curat ca în mockup (alb pe light, contrast clar pe dark) */}
          <div className="relative z-20 -mt-7 px-4 space-y-5">
            <div className="rounded-3xl border border-[#E5DFD5]/90 dark:border-emerald-500/20 bg-white dark:bg-[#13261c] p-5 text-center shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#102A1D]/5 dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#1F4B35] dark:text-emerald-200">
                  Card Digital
                </span>
                <button
                  type="button"
                  onClick={() => setCardQrExpanded(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#163827] dark:text-[#F5C451] hover:opacity-80 transition cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Mărește</span>
                </button>
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-[#0A1C13] dark:text-white">
                  Cardul tău digital
                </h2>
                <p className="text-xs text-stone-500 dark:text-emerald-200/70">
                  Prezintă codul la recepție sau la masă
                </p>
              </div>

              <div className="flex justify-center pt-1">
                <div
                  ref={qrWrapperRef}
                  onClick={() => setCardQrExpanded(true)}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-[#163827]/20 dark:border-[#F5C451]/40 hover:border-[#D9A12B] bg-[#FAF8F5] dark:bg-white p-3.5 shadow-inner transition active:scale-95"
                >
                  <QRCodeSVG value={summary.guest.qrToken} size={172} level="M" />
                </div>
              </div>

              <div className="inline-flex items-center rounded-full border border-[#E5DFD5] dark:border-white/10 bg-[#F3EFEA] dark:bg-[#0A1C13]/70 px-3.5 py-1.5">
                <span className="font-mono text-xs font-bold tracking-wider text-[#102A1D] dark:text-emerald-100">
                  {summary.guest.qrToken}
                </span>
              </div>
            </div>

            {/* Niveluri de Fidelitate (3-column strip ca în mockup) */}
            <section>
              <div className="mb-2.5 px-0.5">
                <h3 className="text-base font-extrabold text-[#0A1C13] dark:text-white">
                  Niveluri de Fidelitate
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {/* Bronze */}
                <button
                  type="button"
                  onClick={() => setShowTierModal(true)}
                  className={`flex flex-col overflow-hidden rounded-2xl border shadow-sm transition active:scale-95 ${
                    summary.tier.tier === 'BRONZE'
                      ? 'border-2 border-[#D9A12B] shadow-md'
                      : 'border-stone-200/90 dark:border-white/10'
                  } bg-white dark:bg-[#13261c]`}
                >
                  <div className="w-full flex-1 bg-gradient-to-b from-amber-700/20 to-amber-800/35 px-2 py-3 text-center">
                    <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 dark:bg-black/25 shadow-sm">
                      <Award className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                    </div>
                    <p className="text-xs font-extrabold text-[#0A1C13] dark:text-white leading-tight">
                      Bronze
                    </p>
                    <p className="text-[10px] font-semibold text-stone-600 dark:text-emerald-200/75">
                      0+ pct
                    </p>
                  </div>
                  <div className="w-full py-2 px-1.5 text-center">
                    <span className="inline-block rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      {summary.tier.tier === 'BRONZE' ? 'Activ' : 'Deblocat'}
                    </span>
                  </div>
                </button>

                {/* Silver */}
                <button
                  type="button"
                  onClick={() => setShowTierModal(true)}
                  className={`flex flex-col overflow-hidden rounded-2xl border shadow-sm transition active:scale-95 ${
                    summary.tier.tier === 'SILVER'
                      ? 'border-2 border-[#D9A12B] shadow-md'
                      : 'border-stone-200/90 dark:border-white/10'
                  } bg-white dark:bg-[#13261c]`}
                >
                  <div className="w-full flex-1 bg-gradient-to-b from-slate-200 to-slate-300/80 dark:from-slate-700/70 dark:to-slate-800/80 px-2 py-3 text-center">
                    <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 dark:bg-black/25 shadow-sm">
                      <Star className="h-4 w-4 fill-slate-400 text-slate-500 dark:text-slate-200" />
                    </div>
                    <p className="text-xs font-extrabold text-slate-800 dark:text-white leading-tight">
                      Silver
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      500+ pct
                    </p>
                  </div>
                  <div className="w-full py-2 px-1.5 text-center">
                    <span className="inline-block rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      {summary.tier.tier === 'SILVER'
                        ? 'Activ'
                        : summary.tier.tier === 'GOLD'
                        ? 'Deblocat'
                        : '500 pct'}
                    </span>
                  </div>
                </button>

                {/* Gold */}
                <button
                  type="button"
                  onClick={() => setShowTierModal(true)}
                  className={`flex flex-col overflow-hidden rounded-2xl border shadow-sm transition active:scale-95 ${
                    summary.tier.tier === 'GOLD'
                      ? 'border-2 border-[#F5C451] shadow-md'
                      : 'border-stone-200/90 dark:border-white/10'
                  } bg-white dark:bg-[#13261c]`}
                >
                  <div className="w-full flex-1 bg-gradient-to-b from-[#FDE08D] via-[#F5C451] to-[#D9A12B] px-2 py-3 text-center">
                    <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#0A1C13]/15 shadow-sm">
                      <Crown className="h-4 w-4 text-[#0A1C13]" />
                    </div>
                    <p className="text-xs font-extrabold text-[#0A1C13] leading-tight">Gold</p>
                    <p className="text-[10px] font-bold text-[#102A1D]">1.500+ pct</p>
                  </div>
                  <div className="w-full py-2 px-1.5 text-center">
                    <span className="text-[10px] font-extrabold text-[#B5811B] dark:text-[#F5C451]">
                      {summary.tier.tier === 'GOLD'
                        ? 'Nivel curent'
                        : summary.tier.nextTier === 'GOLD'
                        ? `Încă ${summary.tier.pointsToNext}`
                        : '1.500 pct'}
                    </span>
                  </div>
                </button>
              </div>
            </section>

            {/* Quick-action grid (Beneficiile tale) */}
            <section>
              <h3 className="mb-2.5 px-0.5 text-base font-extrabold text-[#0A1C13] dark:text-white">
                Beneficiile tale
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('rewards')}
                  className="group rounded-2xl border border-[#1F4B35]/60 bg-[#102A1D] hover:bg-[#163827] p-4 text-left text-white shadow-md transition active:scale-[0.98]"
                >
                  <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5C451]/30 bg-[#F5C451]/15">
                    <Gift className="h-5 w-5 text-[#F5C451]" />
                  </div>
                  <p className="text-sm font-bold text-white">Recompense</p>
                  <p className="mt-0.5 text-[11px] text-emerald-200/75">Descoperă cadourile</p>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTierModal(true)}
                  className="group rounded-2xl border border-[#1F4B35]/60 bg-[#102A1D] hover:bg-[#163827] p-4 text-left text-white shadow-md transition active:scale-[0.98]"
                >
                  <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5C451]/30 bg-[#F5C451]/15">
                    <Crown className="h-5 w-5 text-[#F5C451]" />
                  </div>
                  <p className="text-sm font-bold text-white">Beneficii {summary.tier.tier}</p>
                  <p className="mt-0.5 text-[11px] text-emerald-200/75">
                    Avantajele nivelului tău
                  </p>
                </button>
              </div>
            </section>

            {/* Activitate recentă (preview ca în mockup) */}
            {summary.ledger.length > 0 && (
              <section className="pb-2">
                <div className="mb-2.5 flex items-center justify-between px-0.5">
                  <h3 className="text-base font-extrabold text-[#0A1C13] dark:text-white">
                    Activitate recentă
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[#1F4B35] dark:text-[#F5C451] hover:opacity-80 transition cursor-pointer"
                  >
                    <span>Vezi tot</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-2">
                  {summary.ledger.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5DFD5]/80 dark:border-white/10 bg-white dark:bg-[#13261c] px-4 py-3 shadow-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0A1C13] dark:text-white">
                          {item.note}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-emerald-200/70">
                          {new Date(item.createdAt).toLocaleDateString('ro-RO')}
                          {item.location ? ` · ${item.location.name}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          item.pointsDelta >= 0
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {item.pointsDelta >= 0 ? `+${item.pointsDelta}` : item.pointsDelta} pct
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: VOUCHERE ACTIVE                                       */}
      {/* ============================================================ */}
      {activeTab === 'vouchers' && (activeVouchers.length > 0 ? (
        <section key="tab-vouchers" className="animate-tab-enter space-y-3">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold sm:text-lg">
              <Ticket className="h-5 w-5 shrink-0 text-[var(--color-brand)]" />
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
                      Expiră în {formatRemainingTime(v.expiresAt)} min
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
      ) : (
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center space-y-3 shadow-sm">
          <Ticket className="mx-auto h-10 w-10 text-[var(--color-text-muted)] opacity-60" />
          <div>
            <h3 className="text-base font-bold">Nu ai vouchere active momentan</h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Poți revendica un voucher din catalogul de recompense folosind punctele tale.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('rewards')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--color-brand)] px-4 py-2 text-xs font-bold text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] transition"
          >
            <Gift className="h-4 w-4" />
            <span>Vezi recompensele disponibile</span>
          </button>
        </div>
      ))}

      {/* ============================================================ */}
      {/* TAB 3: RECOMPENSE & BENEFICII                                */}
      {/* ============================================================ */}
      {activeTab === 'rewards' && (
      <div key="tab-rewards" className="animate-tab-enter space-y-4">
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
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
              <Gift className="h-6 w-6 text-[var(--color-brand)]" />
              <span>Recompense &amp; Beneficii</span>
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--color-text-muted)] sm:text-sm">
              Alege ce vrei să primești în schimbul punctelor la Pensiunea Poiana Avrigului și Green Garden Avrig.
            </p>
          </div>

          <div className="self-start flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-xs font-semibold sm:self-auto">
            {(
              [
                { id: 'ALL', label: 'Toate' },
                { id: 'RESTAURANT', label: 'Restaurant' },
                { id: 'ACCOMMODATION', label: 'Cazare' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRewardFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  rewardFilter === f.id
                    ? 'bg-[var(--color-brand)] text-white shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {rewards
            .filter((r) => {
              if (rewardFilter === 'ALL') return true;
              const isAccom = r.code.includes('RED-100') || r.code.includes('RED-250') || r.code.includes('RED-500') || r.code.includes('NOAPTE');
              return rewardFilter === 'ACCOMMODATION' ? isAccom : !isAccom;
            })
            .map((r) => {
            const canAfford =
              summary.spendableBalance >= r.pointsCost && activeVouchers.length < 3;
            const pointsNeeded = r.pointsCost - summary.spendableBalance;
            const isRecommended = r.code.includes('MIC-DEJUN') || r.code.includes('RED-NOTA-10');
            const cleanDesc = r.description.replace(
              /oricare dintre cele două locații/gi,
              'Pensiunea Poiana Avrigului și Green Garden Avrig'
            );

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
                    {isRecommended && (
                      <div className="absolute top-2.5 left-2.5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
                        ★ Recomandat
                      </div>
                    )}
                    <div className="absolute top-2.5 right-2.5 rounded-full bg-black/60 backdrop-blur-md px-2.5 py-1 text-[11px] font-black text-amber-300 shadow">
                      {r.pointsCost} puncte
                    </div>
                  </div>

                  <div className="p-4">
                    <h3 className="font-bold text-sm sm:text-base leading-snug text-[var(--color-text)]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-[var(--color-text-muted)] line-clamp-2 leading-relaxed">
                      {cleanDesc}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0">
                  <div className="pt-2 border-t border-[var(--color-border)]">
                    {canAfford ? (
                      <button
                        type="button"
                        disabled={redeemingId === r.id}
                        onClick={() => setConfirmReward(r)}
                        className="min-h-[44px] w-full rounded-xl bg-[var(--color-brand)] px-3 py-2 text-xs font-bold text-white shadow hover:bg-[var(--color-brand-hover)] active:scale-[0.99] transition disabled:opacity-50"
                      >
                        {redeemingId === r.id ? 'Se generează voucherul...' : 'Revendică voucherul'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] w-full cursor-not-allowed rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--color-text-muted)]"
                      >
                        {activeVouchers.length >= 3
                          ? 'Limita de 3 vouchere active atinsă'
                          : `Îți mai trebuie ${pointsNeeded} puncte`}
                      </button>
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

      </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: ISTORIC TRANZACȚII                                    */}
      {/* ============================================================ */}
      {activeTab === 'history' && (
        <div key="tab-history" className="animate-tab-enter space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[var(--color-brand)]" />
            <h2 className="text-base font-bold">Istoricul tranzacțiilor tale</h2>
          </div>
          {summary.ledger.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-4 text-center">
              Nu există tranzacții înregistrate încă.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {summary.ledger.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <p className="font-medium">{item.note}</p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {new Date(item.createdAt).toLocaleString('ro-RO')}
                      {item.location ? ` · ${item.location.name}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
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
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* BOTTOM NAVIGATION BAR FIX PE MOBIL (FOREST + GOLD ACTIVE)    */}
      {/* ============================================================ */}
      <nav
        aria-label="Navigare card fidelitate"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-white/10 bg-[#0A1C13]/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(0,0,0,0.22)]"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1 px-3 py-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('card');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] transition ${
              activeTab === 'card'
                ? 'bg-white/10 font-bold text-[#F5C451]'
                : 'font-semibold text-emerald-200/65 hover:text-white'
            }`}
          >
            <QrCode className="h-5 w-5" />
            <span>Card</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('vouchers');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] transition ${
              activeTab === 'vouchers'
                ? 'bg-white/10 font-bold text-[#F5C451]'
                : 'font-semibold text-emerald-200/65 hover:text-white'
            }`}
          >
            <div className="relative">
              <Ticket className="h-5 w-5" />
              {activeVouchers.length > 0 && (
                <span className="absolute -right-2.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D9A12B] px-1 text-[9px] font-black text-[#0A1C13]">
                  {activeVouchers.length}
                </span>
              )}
            </div>
            <span>Vouchere</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('rewards');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] transition ${
              activeTab === 'rewards'
                ? 'bg-white/10 font-bold text-[#F5C451]'
                : 'font-semibold text-emerald-200/65 hover:text-white'
            }`}
          >
            <Gift className="h-5 w-5" />
            <span>Recompense</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] transition ${
              activeTab === 'history'
                ? 'bg-white/10 font-bold text-[#F5C451]'
                : 'font-semibold text-emerald-200/65 hover:text-white'
            }`}
          >
            <History className="h-5 w-5" />
            <span>Istoric</span>
          </button>
        </div>
      </nav>

      {/* POPUP MODAL QR CARD DIGITAL MĂRIT HD */}
      {cardQrExpanded && createPortal(
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/85 backdrop-blur-sm p-4 overscroll-none"
          onClick={() => setCardQrExpanded(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-3xl bg-white p-6 text-center text-neutral-900 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setCardQrExpanded(false)}
              aria-label="Închide fereastra"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-600 transition"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Poiana Avrigului &amp; Green Garden
              </p>
              <h3 className="text-lg font-extrabold text-neutral-900">Card Digital</h3>
            </div>
            <div className="mx-auto inline-block rounded-2xl border-2 border-neutral-200 bg-white p-4">
              <QRCodeSVG value={summary.guest.qrToken} size={240} level="M" />
            </div>
            <p className="font-mono text-sm font-bold text-neutral-600">{summary.guest.qrToken}</p>
            <button
              type="button"
              onClick={() => setCardQrExpanded(false)}
              className="w-full min-h-[44px] rounded-xl bg-emerald-700 font-bold text-sm text-white hover:bg-emerald-800 transition"
            >
              Închide
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* POPUP MODAL QR VOUCHER MĂRIT HD */}
      {selectedVoucherForModal && createPortal(
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/80 backdrop-blur-sm p-4 overscroll-none"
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
                {formatRemainingTime(selectedVoucherForModal.expiresAt)} min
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
        </div>,
        document.body
      )}

      {/* POPUP MODAL EXPLICATIV: NIVELURI ȘI BENEFICII VIP */}
      {showTierModal && createPortal(
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/80 backdrop-blur-sm p-4 overscroll-none"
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
        </div>,
        document.body
      )}

      {/* POPUP MODAL CONFIRMARE REVENDICARE VOUCHER */}
      {confirmReward && createPortal(
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/75 backdrop-blur-sm p-4 overscroll-none"
          onClick={() => setConfirmReward(null)}
        >
          <div
            className="relative w-full max-w-sm rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setConfirmReward(null)}
              aria-label="Închide confirmarea"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-surface-muted)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="space-y-1.5 pr-6">
              <span className="inline-block rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-brand)]">
                Confirmare activare
              </span>
              <h3 className="text-lg font-bold text-[var(--color-text)] leading-snug">
                {confirmReward.title}
              </h3>
            </div>

            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 p-3.5 text-xs space-y-1.5 text-[var(--color-text)]">
              <p>
                Vei folosi <strong>{confirmReward.pointsCost} puncte</strong> din soldul tău curent.
              </p>
              <p className="text-[var(--color-text-muted)]">
                Voucherul este valabil <strong>10 minute</strong> de la activare (dacă nu îl scanezi la timp, punctele revin automat în cont).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmReward(null)}
                className="min-h-[44px] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition"
              >
                Anulează
              </button>
              <button
                type="button"
                disabled={redeemingId === confirmReward.id}
                onClick={() => handleGenerateVoucher(confirmReward.id)}
                className="min-h-[44px] rounded-xl bg-[var(--color-brand)] px-3 text-xs font-bold text-white shadow hover:bg-[var(--color-brand-hover)] disabled:opacity-50 transition"
              >
                {redeemingId === confirmReward.id ? 'Se activează...' : 'Activează voucherul'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
