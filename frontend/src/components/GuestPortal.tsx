import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Award,
  BedDouble,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Gift,
  History,
  QrCode,
  Sparkles,
  Tag,
  Ticket,
  Utensils,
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
  const [showNotifications, setShowNotifications] = useState(false);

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
  const activeVouchers = summary.vouchers.filter((v) => v.status === 'ACTIVE');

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

  function getRewardIcon(code: string) {
    if (code.includes('NOTA')) return <Utensils className="h-5 w-5 text-amber-500" />;
    if (code.includes('MIC-DEJUN')) return <Coffee className="h-5 w-5 text-orange-500" />;
    if (code.includes('DESERT')) return <Gift className="h-5 w-5 text-pink-500" />;
    if (code.includes('NOAPTE')) return <BedDouble className="h-5 w-5 text-indigo-500" />;
    return <Tag className="h-5 w-5 text-emerald-600" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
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
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-amber-300 backdrop-blur">
              <Award className="h-4 w-4" />
              <span>
                NIVEL {summary.tier.tier} · {summary.tier.discountPercent}% REDUCERE DIRECTĂ
              </span>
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
              <p className="text-xs text-emerald-100/90">
                Echivalent: <strong>~{Math.floor(summary.spendableBalance / 10)} lei reducere</strong> la
                cazare sau restaurant.
              </p>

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
                  ★ Nivel maxim Gold atins (5% reducere garantată)!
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
                className="flex flex-col justify-between rounded-[var(--radius-lg)] border-2 border-[var(--color-brand)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-[var(--color-success-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-success-text)]">
                      Activ · 1 singură folosință
                    </span>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      Expiră: {new Date(v.expiresAt).toLocaleDateString('ro-RO')}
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

                <div className="mt-3 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-2.5">
                  <div>
                    <p className="text-[10px] text-[var(--color-text-muted)]">Cod voucher:</p>
                    <p className="font-mono text-sm font-extrabold text-[var(--color-brand)]">
                      {v.code}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-sm)] bg-white p-1.5 shadow-sm">
                    <QRCodeSVG value={v.code} size={70} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ============================================================ */}
      {/* 3. RECOMPENSE & BENEFICII DIN 3 CLICK-URI                    */}
      {/* ============================================================ */}
      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
            <Gift className="h-6 w-6 text-[var(--color-brand)]" />
            <span>Recompense &amp; Beneficii din 1 Click</span>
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
                className={`flex flex-col justify-between rounded-[var(--radius-lg)] border p-4 transition-shadow ${
                  canAfford
                    ? 'border-[var(--color-brand)] bg-[var(--color-surface)] shadow-md'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] opacity-90'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-muted)]">
                        {getRewardIcon(r.code)}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm sm:text-base leading-snug">{r.title}</h3>
                        <span className="text-xs font-semibold text-[var(--color-brand)]">
                          {r.pointsCost} puncte
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs text-[var(--color-text-muted)] line-clamp-2">
                    {r.description}
                  </p>
                </div>

                <div className="mt-4 pt-2 border-t border-[var(--color-border)]">
                  {canAfford ? (
                    <button
                      type="button"
                      disabled={redeemingId === r.id}
                      onClick={() => handleGenerateVoucher(r.id)}
                      className="min-h-[44px] w-full rounded-[var(--radius-md)] bg-[var(--color-brand)] px-3 py-2 text-xs font-bold text-white shadow hover:bg-[var(--color-brand-hover)] active:scale-[0.99] transition disabled:opacity-50"
                    >
                      {redeemingId === r.id ? 'Se emite voucherul...' : 'Revendică acum (1 click)'}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] py-1.5">
                      <span>
                        {activeVouchers.length >= 3
                          ? 'Limita de 3 vouchere atinsă'
                          : `Mai ai nevoie de ${pointsNeeded} pct`}
                      </span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {Math.round((summary.spendableBalance / r.pointsCost) * 100)}%
                      </span>
                    </div>
                  )}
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
            {activeCampaigns.map((c) => (
              <li key={c.id}>
                <strong>{c.name} ({c.multiplier}x puncte)</strong> —{' '}
                {c.description ?? (c.weekdaysOnly ? 'În timpul săptămânii' : 'Toate zilele')}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ============================================================ */}
      {/* 4. DETALII SECUNDARE: ISTORIC ȘI NOTIFICĂRI (PLIABILE)       */}
      {/* ============================================================ */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-brand)] transition"
          >
            <History className="h-4 w-4" />
            <span>{showHistory ? 'Ascunde istoricul punctelor' : 'Vezi istoricul punctelor (FIFO)'}</span>
            {showHistory ? <ChevronUp className="h-3.5 w-3.5 ml-1" /> : <ChevronDown className="h-3.5 w-3.5 ml-1" />}
          </button>

          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-brand)] transition"
          >
            <Bell className="h-4 w-4" />
            <span>
              Mesaje și notificări {unreadCount > 0 ? `(${unreadCount} noi)` : ''}
            </span>
            {showNotifications ? <ChevronUp className="h-3.5 w-3.5 ml-1" /> : <ChevronDown className="h-3.5 w-3.5 ml-1" />}
          </button>
        </div>

        {/* Istoric derulabil */}
        {showHistory && (
          <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm">
            <h3 className="text-sm font-bold">Jurnalul operațiunilor tale (5 ani audit)</h3>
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

        {/* Notificări derulabile */}
        {showNotifications && (
          <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Notificări primite</h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2.5 py-1 text-xs hover:border-[var(--color-brand)]"
                >
                  Marchează ca citite
                </button>
              )}
            </div>

            {summary.notifications.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">Nu ai notificări primite.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {summary.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[var(--radius-sm)] border p-2.5 text-xs ${
                      n.readAt
                        ? 'border-[var(--color-border)] bg-[var(--color-surface)]'
                        : 'border-[var(--color-brand)] bg-[var(--color-accent-soft)]'
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5 text-[var(--color-text-muted)]">{n.body}</p>
                    <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
                      {new Date(n.createdAt).toLocaleString('ro-RO')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
