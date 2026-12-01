import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, Gift, ImagePlus, RotateCcw, ShieldCheck, UserPlus, X } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AuthUser, LocationItem } from '../types/loyalty';

interface ManagerPanelProps {
  user: AuthUser;
  locations: LocationItem[];
}

interface PendingTx {
  id: string;
  eligibleAmount: string;
  pointsCalculated: number;
  serviceType: string;
  receiptRef: string | null;
  createdAt: string;
  guest: { name: string; phone: string };
  staff: { name: string };
  location: { name: string };
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isActive: boolean;
  locationName: string | null;
}

interface ManagedTx {
  id: string;
  eligibleAmount: string;
  cancelledAmount: string;
  pointsCalculated: number;
  cancelledPoints: number;
  status: string;
  createdAt: string;
  guest: { name: string; phone: string };
  location: { name: string };
}

interface ManagedReward {
  id: string;
  code: string;
  title: string;
  description: string;
  pointsCost: number;
  discountAmount: string | null;
  imageUrl?: string | null;
  isActive: boolean;
}

export function ManagerPanel({ user, locations }: ManagerPanelProps) {
  const [pending, setPending] = useState<PendingTx[]>([]);
  const [transactions, setTransactions] = useState<ManagedTx[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [rewards, setRewards] = useState<ManagedReward[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // New reward form
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDescription, setRewardDescription] = useState('');
  const [rewardCost, setRewardCost] = useState('250');
  const [rewardDiscount, setRewardDiscount] = useState('');
  const [rewardImageUrl, setRewardImageUrl] = useState('');
  const [activeSection, setActiveSection] = useState<'approvals' | 'transactions' | 'team' | 'offers'>('approvals');

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeSection]);

  // Cancellation modal state
  const [cancelTx, setCancelTx] = useState<ManagedTx | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  // New staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'STAFF' | 'MANAGER'>('STAFF');
  const [staffLocationId, setStaffLocationId] = useState(
    user.locationId ?? locations[0]?.id ?? ''
  );

  const loadAll = useCallback(async () => {
    try {
      const [pendRes, txRes, staffRes, rewardsRes] = await Promise.all([
        apiFetch<{ pending: PendingTx[] }>('/api/manager/pending-approvals'),
        apiFetch<{ transactions: ManagedTx[] }>('/api/manager/transactions'),
        apiFetch<{ staff: StaffMember[] }>('/api/manager/staff'),
        apiFetch<{ rewards: ManagedReward[] }>('/api/manager/rewards'),
      ]);
      setPending(pendRes.pending);
      setTransactions(txRes.transactions);
      setStaff(staffRes.staff);
      setRewards(rewardsRes.rewards);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la încărcarea datelor.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleDecision(id: string, decision: 'APPROVE' | 'REJECT') {
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/manager/transactions/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setSuccess(
        decision === 'APPROVE'
          ? 'Tranzacție aprobată și puncte acordate.'
          : 'Tranzacție respinsă.'
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare.');
    }
  }

  async function handleCancelSubmit(e: FormEvent) {
    e.preventDefault();
    if (!cancelTx) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{
        pointsClawedBack: number;
        invalidatedVouchers: string[];
        newGuestBalance: number;
      }>(`/api/manager/transactions/${cancelTx.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          refundAmount: Number(refundAmount),
          reason: cancelReason,
        }),
      });
      setSuccess(
        `Anulare procesată: -${res.pointsClawedBack} pct retrase (${res.invalidatedVouchers.length} vouchere invalidate). Nou sold: ${res.newGuestBalance} pct.`
      );
      setCancelTx(null);
      setRefundAmount('');
      setCancelReason('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la anulare.');
    }
  }

  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/manager/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName,
          email: staffEmail,
          phone: staffPhone,
          password: staffPassword,
          role: user.role === 'OWNER' ? staffRole : 'STAFF',
          locationId: user.role === 'OWNER' ? staffLocationId : undefined,
        }),
      });
      setSuccess(`Cont creat pentru ${staffName}.`);
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setStaffPassword('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la crearea contului.');
    }
  }

  async function handleToggleStaff(id: string) {
    await apiFetch(`/api/manager/staff/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  }

  function handleRewardImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setRewardImageUrl(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateReward(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/manager/rewards', {
        method: 'POST',
        body: JSON.stringify({
          title: rewardTitle,
          description: rewardDescription,
          pointsCost: Number(rewardCost),
          discountAmount: rewardDiscount ? Number(rewardDiscount) : null,
          imageUrl: rewardImageUrl.trim() || null,
        }),
      });
      setSuccess(`Oferta „${rewardTitle}” a fost adăugată în catalog.`);
      setRewardTitle('');
      setRewardDescription('');
      setRewardCost('250');
      setRewardDiscount('');
      setRewardImageUrl('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la adăugarea ofertei.');
    }
  }

  async function handleToggleReward(id: string) {
    await apiFetch(`/api/manager/rewards/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-5">
      {/* Category filter tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveSection('approvals')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition ${
            activeSection === 'approvals'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)] shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Aprobări</span>
          {pending.length > 0 && (
            <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {pending.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('transactions')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition ${
            activeSection === 'transactions'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)] shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span>Tranzacții recente</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('team')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition ${
            activeSection === 'team'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)] shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <UserPlus className="h-4 w-4 shrink-0" />
          <span>Conturi echipă</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('offers')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition ${
            activeSection === 'offers'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)] shadow-sm'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <Gift className="h-4 w-4 shrink-0" />
          <span>Adaugă oferte</span>
        </button>
      </div>

      {error && (
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm text-[var(--color-danger-text)]">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-sm text-[var(--color-success-text)]">
          {success}
        </div>
      )}

      {/* 1. Pending > 1000 lei approvals */}
      {activeSection === 'approvals' && (
      <section key="mgr-approvals" className="animate-tab-enter rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <ShieldCheck className="h-5 w-5 text-[var(--color-brand)]" />
          <span>Aprobări necesare (sume &gt; 1.000 lei) ({pending.length})</span>
        </h2>

        {pending.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Nu există tranzacții în așteptarea aprobării.
          </p>
        ) : (
          <div className="space-y-3">
            {pending.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3 text-xs text-[var(--color-warning-text)]"
              >
                <div>
                  <p className="text-sm font-bold">
                    {p.guest.name} ({p.guest.phone}) — {p.eligibleAmount} lei ({p.pointsCalculated} pct)
                  </p>
                  <p>
                    {p.location.name} · Angajat: {p.staff.name} ·{' '}
                    {new Date(p.createdAt).toLocaleString('ro-RO')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecision(p.id, 'APPROVE')}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-3 font-semibold text-[var(--color-brand-fg)]"
                  >
                    <Check className="h-4 w-4" /> Aprobă
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(p.id, 'REJECT')}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 font-semibold text-[var(--color-danger-text)]"
                  >
                    <X className="h-4 w-4" /> Respinge
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* 2. Cancellations / Partial Refunds */}
      {activeSection === 'transactions' && (
      <section key="mgr-transactions" className="animate-tab-enter rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <RotateCcw className="h-5 w-5 text-[var(--color-brand)]" />
          <span>Tranzacții recente · Anulare / Rambursare (max. 30 zile, cu motiv scris)</span>
        </h2>

        {cancelTx && (
          <form
            onSubmit={handleCancelSubmit}
            className="mb-4 space-y-3 rounded-[var(--radius-md)] border border-[var(--color-danger-border)] bg-[var(--color-surface-muted)] p-3 text-xs"
          >
            <p className="font-bold">
              Anulare / Rambursare pentru {cancelTx.guest.name} (Eligibil rămas:{' '}
              {(Number(cancelTx.eligibleAmount) - Number(cancelTx.cancelledAmount)).toFixed(2)} lei)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder="Sumă rambursată (lei)"
                className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3"
              />
              <input
                type="text"
                required
                minLength={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Motiv retragere puncte"
                className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] rounded-[var(--radius-sm)] bg-[var(--color-danger-border)] px-4 font-semibold text-white"
              >
                Confirmă retragerea punctelor
              </button>
              <button
                type="button"
                onClick={() => setCancelTx(null)}
                className="min-h-[40px] rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3"
              >
                Renunță
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[var(--color-border)] text-xs">
          {transactions.map((t) => {
            const canCancel = t.status === 'APPROVED' || t.status === 'PARTIALLY_REFUNDED';
            const remainingLei = (Number(t.eligibleAmount) - Number(t.cancelledAmount)).toFixed(2);
            return (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold">
                    {t.guest.name} · {t.eligibleAmount} lei ({t.pointsCalculated} pct) ·{' '}
                    <span className="text-[var(--color-text-muted)]">{t.status}</span>
                  </p>
                  <p className="text-[var(--color-text-muted)]">
                    {t.location.name} · {new Date(t.createdAt).toLocaleString('ro-RO')}
                    {t.cancelledPoints > 0 ? ` · Retrase: -${t.cancelledPoints} pct` : ''}
                  </p>
                </div>
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTx(t);
                      setRefundAmount(remainingLei);
                    }}
                    className="min-h-[36px] rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 font-medium hover:border-[var(--color-danger-border)]"
                  >
                    Anulează / Rambursare
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* 3. Team Management */}
      {activeSection === 'team' && (
      <section key="mgr-team" className="animate-tab-enter rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-sm space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text)]">
            <UserPlus className="h-5 w-5 text-[var(--color-brand)]" />
            <span>Administrare conturi echipă</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Adaugă personal nou și gestionează accesul activ în locație.
          </p>
        </div>

        {/* Formular Adăugare Membru Echipă */}
        <form onSubmit={handleCreateStaff} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            Adaugă utilizator nou
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Nume și prenume
              </label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="ex. Mihai Popa"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Adresă email
              </label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="angajat@locatie.ro"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Număr de telefon
              </label>
              <input
                type="tel"
                required
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="07XXXXXXXX"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Parolă inițială
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Minim 6 caractere"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>

            {user.role === 'OWNER' && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                    Rol utilizator
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as 'STAFF' | 'MANAGER')}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
                  >
                    <option value="STAFF">Angajat (Recepție/Restaurant)</option>
                    <option value="MANAGER">Manager locație</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                    Locație alocată
                  </label>
                  <select
                    value={staffLocationId}
                    onChange={(e) => setStaffLocationId(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 active:scale-95 transition"
            >
              <UserPlus className="h-4 w-4" />
              <span>Creează cont angajat</span>
            </button>
          </div>
        </form>

        <div className="divide-y divide-[var(--color-border)] text-xs">
          {staff.map((s) => (
            <div key={s.id} className="flex items-center justify-between py-2">
              <div>
                <p className="font-semibold">
                  {s.name} ({s.role}) · {s.locationName}
                </p>
                <p className="text-[var(--color-text-muted)]">
                  {s.email} · {s.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleStaff(s.id)}
                className={`min-h-[34px] rounded-[var(--radius-sm)] px-3 font-medium ${
                  s.isActive
                    ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                    : 'bg-[var(--color-danger-bg)] text-[var(--color-danger-text)]'
                }`}
              >
                {s.isActive ? 'Activ (Dezactivează)' : 'Dezactivat (Activează)'}
              </button>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* 4. Catalog oferte & recompense */}
      {activeSection === 'offers' && (
      <section key="mgr-offers" className="animate-tab-enter rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-sm space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text)]">
            <Gift className="h-5 w-5 text-[var(--color-brand)]" />
            <span>Catalog oferte &amp; recompense</span>
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Adaugă oferte noi pe care oaspeții le pot revendica în schimbul punctelor.
          </p>
        </div>

        <form
          onSubmit={handleCreateReward}
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-4 space-y-3"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            Adaugă ofertă nouă
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Titlu ofertă
              </label>
              <input
                type="text"
                required
                value={rewardTitle}
                onChange={(e) => setRewardTitle(e.target.value)}
                placeholder="Titlul ofertei (ex: Cafea și prăjitură din partea casei)"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                  Cost puncte
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  value={rewardCost}
                  onChange={(e) => setRewardCost(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                  Valoare lei (opțional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={rewardDiscount}
                  onChange={(e) => setRewardDiscount(e.target.value)}
                  placeholder="Opțional"
                  className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Descriere scurtă
              </label>
              <input
                type="text"
                required
                value={rewardDescription}
                onChange={(e) => setRewardDescription(e.target.value)}
                placeholder="Descrierea beneficiului pentru oaspete"
                className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 space-y-2">
              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-muted)]">
                Imagine ofertă (opțional — încarcă din telefon/PC sau introdu link)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-semibold hover:border-[var(--color-brand)] transition">
                  <ImagePlus className="h-4 w-4 text-[var(--color-brand)]" />
                  <span>Încarcă fotografie</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleRewardImageUpload}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={rewardImageUrl.startsWith('data:') ? '' : rewardImageUrl}
                  onChange={(e) => setRewardImageUrl(e.target.value)}
                  placeholder="sau lipește link imagine (https://...)"
                  className="min-h-[40px] flex-1 min-w-[180px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs focus:border-[var(--color-brand)] focus:outline-none"
                />
              </div>
              {rewardImageUrl && (
                <div className="relative inline-block overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <img
                    src={rewardImageUrl}
                    alt="Previzualizare ofertă"
                    className="h-24 w-40 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setRewardImageUrl('')}
                    aria-label="Șterge imaginea"
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 active:scale-95 transition"
            >
              <Gift className="h-4 w-4" />
              <span>Adaugă ofertă</span>
            </button>
          </div>
        </form>

        <div className="divide-y divide-[var(--color-border)] text-xs">
          {rewards.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="flex items-center gap-3">
                {r.imageUrl && (
                  <img
                    src={r.imageUrl}
                    alt={r.title}
                    className="h-10 w-14 shrink-0 rounded-lg object-cover border border-[var(--color-border)]"
                  />
                )}
                <div>
                  <p className="font-semibold">
                    {r.title} · <span className="text-[var(--color-brand)]">{r.pointsCost} pct</span>
                  </p>
                  <p className="text-[var(--color-text-muted)]">{r.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleReward(r.id)}
                className={`min-h-[34px] rounded-[var(--radius-sm)] px-3 font-medium ${
                  r.isActive
                    ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)]'
                    : 'bg-[var(--color-danger-bg)] text-[var(--color-danger-text)]'
                }`}
              >
                {r.isActive ? 'Activă (Dezactivează)' : 'Dezactivată (Activează)'}
              </button>
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  );
}
