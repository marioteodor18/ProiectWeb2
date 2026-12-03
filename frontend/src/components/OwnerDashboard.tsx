import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BarChart3, BellRing, CalendarPlus, Crown, Download, ShieldAlert, Users } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { LocationItem } from '../types/loyalty';
import { showToast } from './Toast';

interface OwnerDashboardProps {
  locations: LocationItem[];
}

interface DashboardData {
  pointsInCirculation: number;
  activeGuestsLast2Months: number;
  totalVisitingGuests: number;
  returningGuests: number;
  retentionRatePercent: number;
  unacknowledgedAlertsCount: number;
  locationStats: Array<{
    locationId: string;
    code: string;
    name: string;
    distinctGuests: number;
    totalPointsAwarded: number;
    monthPointsAwarded: number;
    vouchersUsedCount: number;
    totalPointsRedeemed: number;
    monthPointsRedeemed: number;
  }>;
  topLoyalGuests: Array<{
    id: string;
    name: string;
    phone: string;
    earned12m: number;
    tier: string;
  }>;
  cohorts?: Array<{
    cohortMonth: string;
    size: number;
    retention: Array<{
      monthOffset: number;
      guestsCount: number;
      percent: number;
    }>;
  }>;
}

interface CampaignItem {
  id: string;
  name: string;
  description: string | null;
  multiplier: number;
  startDate: string;
  endDate: string;
  weekdaysOnly: boolean;
  isActive: boolean;
  location: { id: string; name: string } | null;
}

interface FraudAlertItem {
  id: string;
  type: string;
  message: string;
  acknowledged: boolean;
  createdAt: string;
  location: { name: string };
  guest: { name: string; phone: string };
  staff: { name: string };
}

export function OwnerDashboard({ locations }: OwnerDashboardProps) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [alerts, setAlerts] = useState<FraudAlertItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  // New campaign state
  const [campName, setCampName] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campMultiplier, setCampMultiplier] = useState(2);
  const [campStart, setCampStart] = useState('');
  const [campEnd, setCampEnd] = useState('');
  const [campWeekdaysOnly, setCampWeekdaysOnly] = useState(true);
  const [campLocationId, setCampLocationId] = useState('');

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [dashRes, campRes, alertRes] = await Promise.all([
        apiFetch<DashboardData>('/api/owner/dashboard'),
        apiFetch<{ campaigns: CampaignItem[] }>('/api/owner/campaigns'),
        apiFetch<{ alerts: FraudAlertItem[] }>('/api/owner/alerts'),
      ]);
      setDashboard(dashRes);
      setCampaigns(campRes.campaigns);
      setAlerts(alertRes.alerts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la încărcarea dashboard-ului.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateCampaign(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/owner/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name: campName,
          description: campDesc || undefined,
          multiplier: campMultiplier,
          startDate: campStart,
          endDate: campEnd,
          weekdaysOnly: campWeekdaysOnly,
          locationId: campLocationId || null,
        }),
      });
      setCampName('');
      setCampDesc('');
      setCampStart('');
      setCampEnd('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la crearea campaniei.');
    }
  }

  async function toggleCampaign(id: string) {
    await apiFetch(`/api/owner/campaigns/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  }

  async function ackAlert(id: string) {
    await apiFetch(`/api/owner/alerts/${id}/acknowledge`, { method: 'PATCH' });
    await loadAll();
  }

  function handleExportCsv() {
    if (!dashboard) return;
    const esc = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['Secțiune', 'Indicator / Locație / Oaspete', 'Valoare 1', 'Valoare 2', 'Valoare 3'].map(esc).join(','),
      ['KPI', 'Puncte în circulație', dashboard.pointsInCirculation, '', ''].map(esc).join(','),
      ['KPI', 'Oaspeți activi (ultimele 2 luni)', dashboard.activeGuestsLast2Months, `Total: ${dashboard.totalVisitingGuests}`, ''].map(esc).join(','),
      ['KPI', 'Rată de retenție (%)', `${dashboard.retentionRatePercent}%`, `Reveniri: ${dashboard.returningGuests}`, ''].map(esc).join(','),
      ...dashboard.locationStats.map((l) =>
        ['Locație', l.name, `Oaspeți: ${l.distinctGuests}`, `Acordate: ${l.totalPointsAwarded}`, `Vouchere: ${l.vouchersUsedCount}`].map(esc).join(',')
      ),
      ...dashboard.topLoyalGuests.map((g) =>
        ['Top Oaspete', g.name, g.phone, g.tier, `${g.earned12m} pct`].map(esc).join(',')
      ),
      ...(dashboard.cohorts ?? []).map((c) =>
        [
          'Cohortă',
          c.cohortMonth,
          `Oaspeți: ${c.size}`,
          c.retention.map((r) => `L+${r.monthOffset}: ${r.percent}% (${r.guestsCount})`).join(' | '),
          '',
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raport-fidelizare-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Raportul CSV a fost descărcat.', 'success');
  }

  if (!dashboard) {
    return (
      <div className="mx-auto max-w-5xl p-4 space-y-5">
        {error ? (
          <div className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] p-4 text-sm text-[var(--color-danger-text)]">
            {error}
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="h-24 animate-pulse rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
              <div className="h-24 animate-pulse rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
              <div className="h-24 animate-pulse rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
              <div className="h-24 animate-pulse rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]" />
              <div className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]" />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-[var(--color-text)]">Raport Executiv</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Performanță program fidelizare &amp; retenție clienți
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-xs font-bold text-[var(--color-text)] shadow-sm hover:border-[var(--color-brand)] transition"
        >
          <Download className="h-4 w-4 text-[var(--color-brand)]" />
          <span>Exportă raport CSV</span>
        </button>
      </div>
      {error && (
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm text-[var(--color-danger-text)]">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--color-text-muted)]">Puncte în circulație</p>
          <p className="mt-1 text-2xl font-extrabold">{dashboard.pointsInCirculation} pct</p>
          <p className="text-[11px] text-[var(--color-text-muted)]">Acordate și încă nefolosite</p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <Users className="h-3.5 w-3.5" /> Oaspeți activi (ultimele 2 luni)
          </p>
          <p className="mt-1 text-2xl font-extrabold">{dashboard.activeGuestsLast2Months}</p>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            Total vizitatori unici: {dashboard.totalVisitingGuests}
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <BarChart3 className="h-3.5 w-3.5" /> Rată de retenție
          </p>
          <p className="mt-1 text-2xl font-extrabold">{dashboard.retentionRatePercent}%</p>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {dashboard.returningGuests} oaspeți reveniți în luni diferite
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <BellRing className="h-3.5 w-3.5" /> Alerte anti-fraudă
          </p>
          <p className="mt-1 text-2xl font-extrabold">{dashboard.unacknowledgedAlertsCount}</p>
          <p className="text-[11px] text-[var(--color-text-muted)]">Neconfirmate</p>
        </div>
      </div>

      {/* Location Comparison */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 text-base font-bold">
          Comparație Locații: Poiana Avrigului vs. Green Garden Avrig
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {dashboard.locationStats.map((loc) => (
            <div
              key={loc.locationId}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4"
            >
              <h3 className="text-sm font-bold text-[var(--color-brand)]">{loc.name}</h3>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[var(--color-text-muted)]">Oaspeți cu puncte</p>
                  <p className="text-lg font-bold">{loc.distinctGuests}</p>
                </div>
                <div>
                  <p className="text-[var(--color-text-muted)]">Vouchere folosite</p>
                  <p className="text-lg font-bold">{loc.vouchersUsedCount}</p>
                </div>
                <div>
                  <p className="text-[var(--color-text-muted)]">Puncte acordate (luna / total)</p>
                  <p className="font-bold">
                    {loc.monthPointsAwarded} / {loc.totalPointsAwarded} pct
                  </p>
                </div>
                <div>
                  <p className="text-[var(--color-text-muted)]">Puncte folosite (luna / total)</p>
                  <p className="font-bold">
                    {loc.monthPointsRedeemed} / {loc.totalPointsRedeemed} pct
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Retenție pe cohorte lunare */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <BarChart3 className="h-5 w-5 text-[var(--color-brand)]" />
            <span>Retenție pe cohorte (lunar)</span>
          </h2>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            Grupare după luna primei vizite (Luna 0 = 100%)
          </span>
        </div>

        {!dashboard.cohorts || dashboard.cohorts.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">Nu există date pentru cohorte.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Cohortă</th>
                  <th className="py-2 px-2 font-semibold">Oaspeți</th>
                  {Array.from(
                    { length: Math.max(...dashboard.cohorts.map((c) => c.retention.length)) },
                    (_, idx) => (
                      <th key={idx} className="py-2 px-2 text-center font-semibold">
                        Luna {idx === 0 ? '0' : `+${idx}`}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {dashboard.cohorts.map((c) => {
                  const maxCols = Math.max(...dashboard.cohorts!.map((x) => x.retention.length));
                  return (
                    <tr key={c.cohortMonth}>
                      <td className="py-2 pr-3 font-bold">{c.cohortMonth}</td>
                      <td className="py-2 px-2 text-[var(--color-text-muted)]">{c.size}</td>
                      {Array.from({ length: maxCols }, (_, idx) => {
                        const cell = c.retention[idx];
                        if (!cell) {
                          return (
                            <td key={idx} className="py-2 px-2 text-center text-[var(--color-text-muted)]">
                              —
                            </td>
                          );
                        }
                        const bgClass =
                          cell.percent >= 60
                            ? 'bg-emerald-600/20 text-emerald-800 dark:text-emerald-200 font-bold'
                            : cell.percent >= 25
                            ? 'bg-emerald-500/10 text-[var(--color-text)] font-semibold'
                            : 'bg-[var(--color-surface-muted)]/60 text-[var(--color-text-muted)]';
                        return (
                          <td key={idx} className="py-1.5 px-1.5 text-center">
                            <span
                              title={`${cell.guestsCount} din ${c.size} oaspeți`}
                              className={`inline-block min-w-[54px] rounded-lg px-2 py-1 ${bgClass}`}
                            >
                              {cell.percent}%
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Top Loyal Guests & Anti-Fraud Alerts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
            <Crown className="h-5 w-5 text-[var(--color-tier-gold)]" />
            <span>Top oaspeți fideli (ultimele 12 luni)</span>
          </h2>
          {dashboard.topLoyalGuests.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Nicio activitate încă.</p>
          ) : (
            <div className="divide-y divide-[var(--color-border)] text-xs">
              {dashboard.topLoyalGuests.map((g, idx) => (
                <div key={g.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-bold">
                      #{idx + 1} {g.name}
                    </span>
                    <span className="ml-2 text-[var(--color-text-muted)]">{g.phone}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold">{g.earned12m} pct</span>
                    <span className="ml-2 rounded-full bg-[var(--color-surface-muted)] px-2 py-0.5 text-[11px]">
                      {g.tier}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
            <ShieldAlert className="h-5 w-5 text-[var(--color-warning-border)]" />
            <span>Alerte anti-fraudă (doar notificare, fără blocare)</span>
          </h2>
          {alerts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Nicio alertă declanșată.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {alerts.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-[var(--radius-sm)] border p-2.5 ${
                    a.acknowledged
                      ? 'border-[var(--color-border)] bg-[var(--color-surface)] opacity-75'
                      : 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning-text)]'
                  }`}
                >
                  <p className="font-semibold">{a.message}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[11px]">
                      {new Date(a.createdAt).toLocaleString('ro-RO')}
                    </span>
                    {!a.acknowledged && (
                      <button
                        type="button"
                        onClick={() => ackAlert(a.id)}
                        className="rounded border border-current px-2 py-0.5 text-[11px] font-semibold"
                      >
                        Confirmă citire
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Campaigns Scheduler */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <CalendarPlus className="h-5 w-5 text-[var(--color-brand)]" />
          <span>Campanii și oferte speciale (necumulabile — se aplică multiplicatorul cel mai mare)</span>
        </h2>

        <form onSubmit={handleCreateCampaign} className="mb-4 grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            required
            value={campName}
            onChange={(e) => setCampName(e.target.value)}
            placeholder="Denumire campanie"
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          />
          <input
            type="text"
            value={campDesc}
            onChange={(e) => setCampDesc(e.target.value)}
            placeholder="Descriere scurtă"
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          />
          <select
            value={campMultiplier}
            onChange={(e) => setCampMultiplier(Number(e.target.value))}
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          >
            <option value={2}>2x Puncte (Duble)</option>
            <option value={3}>3x Puncte (Triple)</option>
          </select>
          <input
            type="date"
            required
            value={campStart}
            onChange={(e) => setCampStart(e.target.value)}
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          />
          <input
            type="date"
            required
            value={campEnd}
            onChange={(e) => setCampEnd(e.target.value)}
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          />
          <select
            value={campLocationId}
            onChange={(e) => setCampLocationId(e.target.value)}
            className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs"
          >
            <option value="">Ambele locații</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                Doar {l.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs sm:col-span-2">
            <input
              type="checkbox"
              checked={campWeekdaysOnly}
              onChange={(e) => setCampWeekdaysOnly(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-brand)]"
            />
            <span>Doar în timpul săptămânii (Luni–Vineri)</span>
          </label>
          <button
            type="submit"
            className="min-h-[40px] rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 text-xs font-semibold text-[var(--color-brand-fg)]"
          >
            Programează campania
          </button>
        </form>

        <div className="divide-y divide-[var(--color-border)] text-xs">
          {campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-bold">
                  {c.name} ({c.multiplier}x) · {c.location?.name ?? 'Ambele locații'}
                </p>
                <p className="text-[var(--color-text-muted)]">
                  {new Date(c.startDate).toLocaleDateString('ro-RO')} –{' '}
                  {new Date(c.endDate).toLocaleDateString('ro-RO')} ·{' '}
                  {c.weekdaysOnly ? 'Doar în timpul săptămânii' : 'Toate zilele'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleCampaign(c.id)}
                className={`min-h-[34px] rounded-[var(--radius-sm)] px-3 font-medium ${
                  c.isActive
                    ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                    : 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]'
                }`}
              >
                {c.isActive ? 'Activă (Oprește)' : 'Oprită (Activează)'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
