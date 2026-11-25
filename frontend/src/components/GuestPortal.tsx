import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Award,
  Bell,
  CalendarClock,
  Gift,
  History,
  QrCode,
  Ticket,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { GuestSummaryResponse, RewardItem } from '../types/loyalty';

type Tab = 'card' | 'vouchers' | 'history' | 'notifications';

export function GuestPortal() {
  const [tab, setTab] = useState<Tab>('card');
  const [summary, setSummary] = useState<GuestSummaryResponse | null>(null);
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<
    Array<{ id: string; name: string; description: string | null; multiplier: number; weekdaysOnly: boolean }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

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
      setActionMsg(`Voucher generat: ${res.voucher.reward.title} (${res.voucher.code})`);
      await loadData();
      setTab('vouchers');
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
      <div className="mx-auto max-w-3xl p-4">
        <div className="h-44 animate-pulse rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mx-auto max-w-3xl p-4">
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

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-5">
      {/* Negative balance or 30-day expiry warnings */}
      {summary.spendableBalance < 0 && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm text-[var(--color-danger-text)]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Sold negativ: {summary.spendableBalance} puncte</p>
            <p className="text-xs">
              În urma unei anulări de tranzacție ale cărei puncte au fost deja folosite, soldul
              este negativ și se va acoperi automat din acumulările viitoare.
            </p>
          </div>
        </div>
      )}

      {summary.expiringSoonLots.length > 0 && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3 text-sm text-[var(--color-warning-text)]">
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
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm text-[var(--color-danger-text)]">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-sm text-[var(--color-success-text)]">
          {actionMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-4 gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5">
        <button
          type="button"
          onClick={() => setTab('card')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium sm:flex-row sm:text-sm ${
            tab === 'card'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Cardul meu</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('vouchers')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium sm:flex-row sm:text-sm ${
            tab === 'vouchers'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <Ticket className="h-4 w-4" />
          <span>Vouchere ({activeVouchers.length}/3)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium sm:flex-row sm:text-sm ${
            tab === 'history'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <History className="h-4 w-4" />
          <span>Istoric</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium sm:flex-row sm:text-sm ${
            tab === 'notifications'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>Mesaje {unreadCount > 0 ? `(${unreadCount})` : ''}</span>
        </button>
      </div>

      {/* TAB 1: Digital Card */}
      {tab === 'card' && (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
            <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
              <div className="space-y-3 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-1 text-xs font-semibold">
                  <Award className="h-4 w-4" style={{ color: tierColor }} />
                  <span style={{ color: tierColor }}>
                    Nivel {summary.tier.tier} · {summary.tier.discountPercent}% reducere
                  </span>
                </div>

                <div>
                  <p className="text-sm text-[var(--color-text-muted)]">Puncte disponibile</p>
                  <p className="text-4xl font-extrabold tracking-tight">
                    {summary.spendableBalance} <span className="text-lg font-medium">pct</span>
                  </p>
                </div>

                <div className="text-xs text-[var(--color-text-muted)]">
                  <p className="font-medium text-[var(--color-text)]">{summary.guest.name}</p>
                  <p>Telefon: {summary.guest.phone}</p>
                  <p>Cod card: {summary.guest.qrToken}</p>
                </div>
              </div>

              <div className="flex flex-col items-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-3">
                <QRCodeSVG value={summary.guest.qrToken} size={150} />
                <span className="mt-2 text-[11px] font-mono font-semibold text-neutral-800">
                  {summary.guest.qrToken}
                </span>
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--color-border)] pt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-[var(--color-text-muted)]">
                  Acumulat în ultimele 12 luni: <strong>{summary.tier.earnedLast12Months} pct</strong>
                </span>
                {summary.tier.nextTier ? (
                  <span>
                    Încă <strong>{summary.tier.pointsToNext} pct</strong> până la{' '}
                    <strong>{summary.tier.nextTier}</strong>
                  </span>
                ) : (
                  <span className="font-semibold text-[var(--color-brand)]">
                    Nivel maxim Gold atins (5% reducere)
                  </span>
                )}
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--color-brand)] transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
                Valabil la Pensiunea Poiana Avrigului și Green Garden Avrig. Poți adăuga această
                pagină pe ecranul principal al telefonului din meniul browserului.
              </p>
            </div>
          </div>

          {activeCampaigns.length > 0 && (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-accent-soft)] p-4">
              <h2 className="mb-1 text-sm font-semibold">Campanii active / programate</h2>
              <ul className="space-y-1 text-xs">
                {activeCampaigns.map((c) => (
                  <li key={c.id}>
                    <strong>
                      {c.name} ({c.multiplier}x puncte)
                    </strong>{' '}
                    — {c.description ?? (c.weekdaysOnly ? 'În timpul săptămânii' : 'Toate zilele')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Rewards & Vouchers */}
      {tab === 'vouchers' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Voucherele mele ({activeVouchers.length}/3 active)</h2>
              <span className="text-xs text-[var(--color-text-muted)]">
                Utilizabile la ambele locații
              </span>
            </div>

            {summary.vouchers.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-center text-sm text-[var(--color-text-muted)]">
                Nu ai generat încă niciun voucher. Alege o recompensă mai jos!
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {summary.vouchers.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]"
                  >
                    {/* Demo Feedback (Page 13): Expiry date & peak season notice prominently at TOP */}
                    <div className="mb-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            v.status === 'ACTIVE'
                              ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                              : v.status === 'USED'
                              ? 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]'
                              : 'bg-[var(--color-danger-bg)] text-[var(--color-danger-text)]'
                          }`}
                        >
                          {v.status === 'ACTIVE'
                            ? 'Activ · Unică folosință'
                            : v.status === 'USED'
                            ? 'Folosit'
                            : v.status === 'EXPIRED'
                            ? 'Expirat (puncte returnate)'
                            : 'Invalidat'}
                        </span>
                        <span className="text-xs font-semibold">
                          Expiră: {new Date(v.expiresAt).toLocaleDateString('ro-RO')}
                        </span>
                      </div>

                      <div className="rounded-[var(--radius-sm)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-warning-text)]">
                        Restricție sezon de vârf: indisponibil 1 iul – 31 aug și în sărbătorile
                        legale (valabil în weekend în extrasezon; necumulabil).
                      </div>
                    </div>

                    <div className="mb-3">
                      <h3 className="font-bold">{v.reward.title}</h3>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Cost: {v.pointsSpent} pct · Emis: {new Date(v.issuedAt).toLocaleDateString('ro-RO')}
                      </p>
                      {v.usedAt && (
                        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                          Folosit pe {new Date(v.usedAt).toLocaleString('ro-RO')} la{' '}
                          {v.usedLocation?.name}
                        </p>
                      )}
                      {v.invalidatedReason && (
                        <p className="mt-1 text-xs text-[var(--color-danger-text)]">
                          {v.invalidatedReason}
                        </p>
                      )}
                    </div>

                    {v.status === 'ACTIVE' && (
                      <div className="flex flex-col items-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white p-3">
                        <QRCodeSVG value={v.code} size={120} />
                        <span className="mt-1.5 font-mono text-xs font-bold text-neutral-900">
                          {v.code}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Gift className="h-5 w-5 text-[var(--color-brand)]" />
              <span>Catalog recompense</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {rewards.map((r) => {
                const canAfford =
                  summary.spendableBalance >= r.pointsCost && activeVouchers.length < 3;
                return (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{r.title}</h3>
                        <span className="shrink-0 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--color-brand)]">
                          {r.pointsCost} pct
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-text-muted)]">{r.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford || redeemingId === r.id}
                      onClick={() => handleGenerateVoucher(r.id)}
                      className="mt-4 min-h-[44px] w-full rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 py-2 text-xs font-semibold text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {redeemingId === r.id
                        ? 'Se generează...'
                        : activeVouchers.length >= 3
                        ? 'Limită 3 vouchere active atinsă'
                        : summary.spendableBalance < r.pointsCost
                        ? `Mai ai nevoie de ${r.pointsCost - summary.spendableBalance} pct`
                        : 'Revendică voucher QR'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Immutable History & Lots */}
      {tab === 'history' && (
        <div className="space-y-5">
          <section className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <h2 className="mb-3 text-base font-bold">Loturi active de puncte (ordine FIFO)</h2>
            {summary.activeLots.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">Nu ai loturi active.</p>
            ) : (
              <div className="space-y-2">
                {summary.activeLots.map((lot) => (
                  <div
                    key={lot.id}
                    className="flex items-center justify-between rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">
                        {lot.remainingPoints} / {lot.originalPoints} pct disponibile
                      </p>
                      <p className="text-[var(--color-text-muted)]">
                        Acordat: {new Date(lot.earnedAt).toLocaleDateString('ro-RO')}
                      </p>
                    </div>
                    <span className="font-semibold">
                      Expiră: {new Date(lot.expiresAt).toLocaleDateString('ro-RO')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <h2 className="mb-3 text-base font-bold">Jurnal complet operațiuni (păstrat min. 5 ani)</h2>
            <div className="divide-y divide-[var(--color-border)]">
              {summary.ledger.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <p className="font-medium">{item.note}</p>
                    <p className="text-[var(--color-text-muted)]">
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
                      Sold: {item.balanceAfter}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Notifications */}
      {tab === 'notifications' && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Notificări</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkNotificationsRead}
                className="min-h-[36px] rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 text-xs font-medium hover:border-[var(--color-brand)]"
              >
                Marchează toate ca citite
              </button>
            )}
          </div>
          {summary.notifications.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Nu ai notificări.</p>
          ) : (
            <div className="space-y-2">
              {summary.notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-[var(--radius-sm)] border p-3 text-xs ${
                    n.readAt
                      ? 'border-[var(--color-border)] bg-[var(--color-surface)]'
                      : 'border-[var(--color-brand)] bg-[var(--color-accent-soft)]'
                  }`}
                >
                  <p className="font-semibold">{n.title}</p>
                  <p className="mt-1 text-[var(--color-text-muted)]">{n.body}</p>
                  <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                    {new Date(n.createdAt).toLocaleString('ro-RO')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
