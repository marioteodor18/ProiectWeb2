import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Gift,
  ImagePlus,
  MapPin,
  PlusCircle,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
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

  // Sub-section navigation
  const [activeSection, setActiveSection] = useState<
    'approvals' | 'transactions' | 'team' | 'offers'
  >('approvals');

  // Transactions search & filter
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'approved' | 'cancelled'>('all');

  // New reward form
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDescription, setRewardDescription] = useState('');
  const [rewardCost, setRewardCost] = useState('250');
  const [rewardDiscount, setRewardDiscount] = useState('');
  const [rewardImageUrl, setRewardImageUrl] = useState('');

  // Cancellation modal state
  const [cancelTx, setCancelTx] = useState<ManagedTx | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  // Add staff modal & form
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'STAFF' | 'MANAGER'>('STAFF');
  const [staffLocationId, setStaffLocationId] = useState(
    user.locationId ?? locations[0]?.id ?? ''
  );

  // Auto-dismiss success banner after 10s
  useEffect(() => {
    if (!success) return;
    const t = window.setTimeout(() => setSuccess(null), 10000);
    return () => window.clearTimeout(t);
  }, [success]);

  // Reset scroll to top when switching manager module
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeSection]);

  // Lock background scroll without body position:fixed when modals are open
  useEffect(() => {
    const anyModal = Boolean(cancelTx || showAddStaffModal);
    if (!anyModal) return;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      document.body.style.overscrollBehavior = '';
    };
  }, [cancelTx, showAddStaffModal]);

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
      setShowAddStaffModal(false);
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

  const activeStaffCount = staff.filter((s) => s.isActive).length;
  const activeRewardsCount = rewards.filter((r) => r.isActive).length;
  const totalRecentPoints = transactions.reduce(
    (sum, t) => sum + Math.max(0, t.pointsCalculated - t.cancelledPoints),
    0
  );

  const filteredTransactions = transactions.filter((t) => {
    const q = txSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.guest.name.toLowerCase().includes(q) ||
      t.guest.phone.toLowerCase().includes(q) ||
      t.location.name.toLowerCase().includes(q);
    const matchesFilter =
      txFilter === 'all' ||
      (txFilter === 'approved' && (t.status === 'APPROVED' || t.status === 'PARTIALLY_REFUNDED')) ||
      (txFilter === 'cancelled' && (t.status === 'CANCELLED' || t.status === 'REJECTED'));
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="mx-auto w-full max-w-4xl pb-10">
      {/* TOP FOREST MANAGER HEADER */}
      <div className="relative overflow-hidden rounded-b-[28px] bg-[#0D291A] px-4 pt-3 pb-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#D4AF37]/15 blur-2xl" />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#FDE08D]">
                <ShieldCheck className="h-3 w-3 text-[#EAB308]" />
                MOD MANAGER
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-300/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Tură Activă
              </span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight text-white leading-tight">
              Poiana Avrigului &amp; Green Garden
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-emerald-200/80">
              <MapPin className="h-3 w-3 text-[#EAB308]" />
              <span>{user.locationName ?? 'Toate locațiile'}</span>
              <span className="mx-1 text-white/30">•</span>
              <span className="font-medium text-[#FDE08D]">{user.name}</span>
            </p>
          </div>
        </div>

        {/* KPI Summary Strip (3 cards) */}
        <div className="relative z-10 mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('approvals')}
            className="rounded-2xl border border-white/10 bg-[#091A11]/75 hover:bg-[#091A11] p-2.5 text-left transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-extrabold text-[#EAB308]">{pending.length}</span>
              <Clock className="h-3.5 w-3.5 text-[#EAB308]/80" />
            </div>
            <p className="mt-0.5 text-[10px] font-medium leading-tight text-emerald-100/80">
              Aprobări în așteptare
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('transactions')}
            className="rounded-2xl border border-white/10 bg-[#091A11]/75 hover:bg-[#091A11] p-2.5 text-left transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-extrabold text-white">{totalRecentPoints}</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <p className="mt-0.5 text-[10px] font-medium leading-tight text-emerald-100/80">
              Pct recente
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('team')}
            className="rounded-2xl border border-white/10 bg-[#091A11]/75 hover:bg-[#091A11] p-2.5 text-left transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-lg font-extrabold text-emerald-300">{activeStaffCount}</span>
              <Users className="h-3.5 w-3.5 text-emerald-300" />
            </div>
            <p className="mt-0.5 text-[10px] font-medium leading-tight text-emerald-100/80">
              Echipă activă
            </p>
          </button>
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
        {/* 4 Interactive Module Selector Cards */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#143B26] dark:text-emerald-300">
              Module Administrare
            </span>
            <span className="text-[11px] font-semibold text-stone-500 dark:text-emerald-200/70">
              Selectează secțiunea
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveSection('approvals')}
              className={`rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                activeSection === 'approvals'
                  ? 'border-2 border-[#D4AF37] bg-[#0D291A] text-white shadow-md'
                  : 'border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] text-[#091A11] dark:text-white shadow-sm hover:border-[#1C5135]/50 dark:hover:border-[#D4AF37]/50'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    activeSection === 'approvals'
                      ? 'bg-[#D4AF37]/20 text-[#EAB308]'
                      : 'bg-[#0D291A]/10 dark:bg-white/10 text-[#143B26] dark:text-emerald-300'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    activeSection === 'approvals'
                      ? 'bg-[#D4AF37] text-[#091A11]'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {pending.length}
                </span>
              </div>
              <p className="text-sm font-extrabold leading-tight">Aprobări</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  activeSection === 'approvals'
                    ? 'text-emerald-200/75'
                    : 'text-stone-500 dark:text-emerald-200/70'
                }`}
              >
                Sume &gt; 1.000 lei
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('transactions')}
              className={`rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                activeSection === 'transactions'
                  ? 'border-2 border-[#D4AF37] bg-[#0D291A] text-white shadow-md'
                  : 'border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] text-[#091A11] dark:text-white shadow-sm hover:border-[#1C5135]/50 dark:hover:border-[#D4AF37]/50'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    activeSection === 'transactions'
                      ? 'bg-[#D4AF37]/20 text-[#EAB308]'
                      : 'bg-[#0D291A]/10 dark:bg-white/10 text-[#143B26] dark:text-emerald-300'
                  }`}
                >
                  <Receipt className="h-4 w-4" />
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    activeSection === 'transactions'
                      ? 'text-[#FDE08D]'
                      : 'text-stone-500 dark:text-emerald-200/70'
                  }`}
                >
                  {transactions.length}
                </span>
              </div>
              <p className="text-sm font-extrabold leading-tight">Tranzacții</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  activeSection === 'transactions'
                    ? 'text-emerald-200/75'
                    : 'text-stone-500 dark:text-emerald-200/70'
                }`}
              >
                Anulări &amp; istoric
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('team')}
              className={`rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                activeSection === 'team'
                  ? 'border-2 border-[#D4AF37] bg-[#0D291A] text-white shadow-md'
                  : 'border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] text-[#091A11] dark:text-white shadow-sm hover:border-[#1C5135]/50 dark:hover:border-[#D4AF37]/50'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    activeSection === 'team'
                      ? 'bg-[#D4AF37]/20 text-[#EAB308]'
                      : 'bg-[#0D291A]/10 dark:bg-white/10 text-[#143B26] dark:text-emerald-300'
                  }`}
                >
                  <Users className="h-4 w-4" />
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    activeSection === 'team'
                      ? 'text-[#FDE08D]'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {activeStaffCount} activi
                </span>
              </div>
              <p className="text-sm font-extrabold leading-tight">Conturi echipă</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  activeSection === 'team'
                    ? 'text-emerald-200/75'
                    : 'text-stone-500 dark:text-emerald-200/70'
                }`}
              >
                Staff &amp; acces POS
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('offers')}
              className={`rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                activeSection === 'offers'
                  ? 'border-2 border-[#D4AF37] bg-[#0D291A] text-white shadow-md'
                  : 'border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] text-[#091A11] dark:text-white shadow-sm hover:border-[#1C5135]/50 dark:hover:border-[#D4AF37]/50'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    activeSection === 'offers'
                      ? 'bg-[#D4AF37]/20 text-[#EAB308]'
                      : 'bg-[#0D291A]/10 dark:bg-white/10 text-[#143B26] dark:text-emerald-300'
                  }`}
                >
                  <Gift className="h-4 w-4" />
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    activeSection === 'offers'
                      ? 'text-[#FDE08D]'
                      : 'text-[#B08D21] dark:text-[#FDE08D]'
                  }`}
                >
                  {activeRewardsCount} active
                </span>
              </div>
              <p className="text-sm font-extrabold leading-tight">Adaugă oferte</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  activeSection === 'offers'
                    ? 'text-emerald-200/75'
                    : 'text-stone-500 dark:text-emerald-200/70'
                }`}
              >
                Catalog recompense
              </p>
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 p-3 text-xs font-medium text-red-800 dark:text-red-200">
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/60 p-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span>✓ {success}</span>
            <button
              type="button"
              onClick={() => setSuccess(null)}
              className="text-[11px] underline opacity-80"
            >
              Închide
            </button>
          </div>
        )}

        {/* SUB-VIEW A: APROBĂRI */}
        {activeSection === 'approvals' && (
          <section key="mgr-approvals" className="animate-tab-enter space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-extrabold text-[#091A11] dark:text-white">
                Cereri în așteptare ({pending.length})
              </h2>
              <span className="text-[11px] font-semibold text-stone-500 dark:text-emerald-200/70">
                Prag validare &gt; 1.000 lei
              </span>
            </div>

            {pending.length === 0 ? (
              <div className="rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-6 text-center text-xs text-stone-500 dark:text-emerald-200/70 shadow-sm">
                Nu există tranzacții în așteptarea aprobării.
              </div>
            ) : (
              <div className="space-y-3">
                {pending.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#B08D21] dark:text-[#FDE08D]">
                        ANGAJAT: {p.staff.name}
                      </span>
                      <span className="text-[11px] font-medium text-stone-400 dark:text-emerald-200/60">
                        {new Date(p.createdAt).toLocaleString('ro-RO')}
                      </span>
                    </div>

                    <div>
                      <p className="text-base font-extrabold text-[#091A11] dark:text-white leading-snug">
                        Acordare +{p.pointsCalculated} pct
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-emerald-200/75">
                        {p.location.name} · {p.eligibleAmount} lei
                        {p.receiptRef ? ` · ${p.receiptRef}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEE7] dark:border-white/10 pt-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-emerald-100/85">
                        <Users className="h-3.5 w-3.5 text-stone-400 dark:text-emerald-300/70" />
                        <span>
                          {p.guest.name} ({p.guest.phone})
                        </span>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDecision(p.id, 'REJECT')}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 px-3 text-xs font-extrabold text-red-700 dark:text-red-300 transition active:scale-95"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Respinge</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(p.id, 'APPROVE')}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition active:scale-95"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Aprobă</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SUB-VIEW B: TRANZACȚII RECENTE */}
        {activeSection === 'transactions' && (
          <section key="mgr-transactions" className="animate-tab-enter space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-extrabold text-[#091A11] dark:text-white">
                Tranzacții recente
              </h2>
              <span className="text-[11px] font-semibold text-[#1C5135] dark:text-emerald-300">
                Anulare max. 30 zile
              </span>
            </div>

            {/* Search & Filter */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Caută client, telefon sau locație..."
                  className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-white dark:bg-[#13261c] pl-9 pr-3 text-xs text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <select
                value={txFilter}
                onChange={(e) => setTxFilter(e.target.value as 'all' | 'approved' | 'cancelled')}
                className="min-h-[42px] rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-white dark:bg-[#13261c] px-2.5 text-xs font-semibold text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">Toate</option>
                <option value="approved">Valide</option>
                <option value="cancelled">Anulate</option>
              </select>
            </div>

            <div className="space-y-2.5">
              {filteredTransactions.length === 0 ? (
                <div className="rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-6 text-center text-xs text-stone-500 dark:text-emerald-200/70">
                  Nicio tranzacție găsită.
                </div>
              ) : (
                filteredTransactions.map((t) => {
                  const canCancel = t.status === 'APPROVED' || t.status === 'PARTIALLY_REFUNDED';
                  const remainingLei = (Number(t.eligibleAmount) - Number(t.cancelledAmount)).toFixed(2);
                  return (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-3.5 shadow-sm text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#091A11] dark:text-white">
                          {t.guest.name} · {t.eligibleAmount} lei ({t.pointsCalculated} pct)
                        </p>
                        <p className="mt-0.5 text-[11px] text-stone-500 dark:text-emerald-200/70">
                          {t.location.name} · {new Date(t.createdAt).toLocaleString('ro-RO')} ·{' '}
                          <span className="font-semibold">{t.status}</span>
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
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 font-semibold text-[#091A11] dark:text-white hover:border-red-500 transition active:scale-95"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-red-500" />
                          <span>Anulează / Rambursare</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* SUB-VIEW C: CONTURI ECHIPĂ */}
        {activeSection === 'team' && (
          <section key="mgr-team" className="animate-tab-enter space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-base font-extrabold text-[#091A11] dark:text-white">
                  Conturi echipă
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-emerald-200/70">
                  Acces scanare POS &amp; administrare locație
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStaffModal(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0D291A] hover:bg-[#143B26] px-3.5 py-2 text-xs font-extrabold text-[#FDE08D] shadow-sm transition active:scale-95"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Adaugă membru</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {staff.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-3.5 shadow-sm text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#091A11] dark:text-white">{s.name}</span>
                      <span className="rounded-full bg-[#0D291A]/10 dark:bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#143B26] dark:text-[#FDE08D]">
                        {s.role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-500 dark:text-emerald-200/70">
                      {s.phone} · {s.locationName ?? 'Toate locațiile'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleStaff(s.id)}
                    className={`min-h-[38px] rounded-xl px-3 font-bold transition active:scale-95 ${
                      s.isActive
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/40'
                        : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-700/40'
                    }`}
                  >
                    {s.isActive ? 'Activ (Dezactivează)' : 'Dezactivat (Activează)'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SUB-VIEW D: ADAUGĂ OFERTE */}
        {activeSection === 'offers' && (
          <section key="mgr-offers" className="animate-tab-enter space-y-4">
            <div className="rounded-3xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-2.5 border-b border-[#ECEEE7] dark:border-white/10 pb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#B08D21] dark:text-[#FDE08D]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#091A11] dark:text-white">
                    Creează ofertă nouă
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-emerald-200/70">
                    Apare instant în catalogul oaspeților
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateReward} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#0D291A] dark:text-emerald-100">
                    Titlu ofertă / recompensă *
                  </label>
                  <input
                    type="text"
                    required
                    value={rewardTitle}
                    onChange={(e) => setRewardTitle(e.target.value)}
                    placeholder="ex: Mic dejun gratuit din partea casei"
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-xs text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#0D291A] dark:text-emerald-100">
                    Descriere *
                  </label>
                  <input
                    type="text"
                    required
                    value={rewardDescription}
                    onChange={(e) => setRewardDescription(e.target.value)}
                    placeholder="ex: Valabil la restaurantul Poiana Avrigului"
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-xs text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#0D291A] dark:text-emerald-100">
                      Cost în puncte *
                    </label>
                    <input
                      type="number"
                      required
                      min="10"
                      value={rewardCost}
                      onChange={(e) => setRewardCost(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-xs text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#0D291A] dark:text-emerald-100">
                      Reducere (lei, opțional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={rewardDiscount}
                      onChange={(e) => setRewardDiscount(e.target.value)}
                      placeholder="ex: 100"
                      className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-xs text-[#091A11] dark:text-white focus:border-[#1C5135] dark:focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#0D291A] dark:text-emerald-100">
                    Imagine ofertă (opțional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 font-semibold text-[#091A11] dark:text-white hover:border-[#D4AF37] transition">
                      <ImagePlus className="h-4 w-4 text-[#B08D21] dark:text-[#FDE08D]" />
                      <span>Încarcă poză</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleRewardImageUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="url"
                      value={rewardImageUrl}
                      onChange={(e) => setRewardImageUrl(e.target.value)}
                      placeholder="sau link URL poză..."
                      className="min-h-[40px] flex-1 rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-xs text-[#091A11] dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0D291A] hover:bg-[#143B26] text-xs font-extrabold text-[#FDE08D] shadow-md transition active:scale-[0.99]"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Publică Oferta în Catalog</span>
                </button>
              </form>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-extrabold text-[#091A11] dark:text-white">
                  Oferte în sistem ({rewards.length})
                </h3>
              </div>

              {rewards.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-4 shadow-sm space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        r.isActive
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {r.isActive ? 'Ofertă activă' : 'Dezactivată'}
                    </span>
                    <span className="rounded-full bg-[#D4AF37]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#B08D21] dark:text-[#FDE08D]">
                      {r.pointsCost} pct
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-extrabold text-[#091A11] dark:text-white leading-snug">
                      {r.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-500 dark:text-emerald-200/70">
                      {r.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-[#ECEEE7] dark:border-white/10 pt-2.5">
                    <button
                      type="button"
                      disabled={!r.isActive}
                      onClick={() => r.isActive && handleToggleReward(r.id)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 px-3 text-xs font-extrabold text-red-700 dark:text-red-300 transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Dezactivează</span>
                    </button>
                    <button
                      type="button"
                      disabled={r.isActive}
                      onClick={() => !r.isActive && handleToggleReward(r.id)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Activează</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* PORTAL MODAL: ANULARE / RAMBURSARE */}
      {cancelTx &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/80 backdrop-blur-sm p-4 overscroll-none"
            onClick={() => setCancelTx(null)}
          >
            <div
              className="relative w-full max-w-md rounded-3xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-5 text-[#091A11] dark:text-white shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">Anulare / Rambursare</h3>
                <button
                  type="button"
                  onClick={() => setCancelTx(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-stone-600 dark:text-emerald-200/80">
                Oaspete: <strong>{cancelTx.guest.name}</strong> · Eligibil rămas:{' '}
                <strong>
                  {(Number(cancelTx.eligibleAmount) - Number(cancelTx.cancelledAmount)).toFixed(2)}{' '}
                  lei
                </strong>
              </p>

              <form onSubmit={handleCancelSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Sumă rambursată (lei) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Motiv retragere puncte *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="ex: Bon anulat la casă"
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCancelTx(null)}
                    className="min-h-[42px] rounded-xl border border-[#DDE0D5] dark:border-white/15 font-semibold"
                  >
                    Renunță
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-red-600 font-bold text-white hover:bg-red-700"
                  >
                    Confirmă retragerea
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* PORTAL MODAL: ADAUGĂ MEMBRU ECHIPĂ */}
      {showAddStaffModal &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-black/80 backdrop-blur-sm p-4 overscroll-none"
            onClick={() => setShowAddStaffModal(false)}
          >
            <div
              className="relative w-full max-w-md rounded-3xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-5 text-[#091A11] dark:text-white shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">Adaugă membru în echipă</h3>
                <button
                  type="button"
                  onClick={() => setShowAddStaffModal(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateStaff} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nume complet *</label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="ex: Maria Ionescu"
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Telefon *</label>
                    <input
                      type="tel"
                      required
                      value={staffPhone}
                      onChange={(e) => setStaffPhone(e.target.value)}
                      placeholder="07XXXXXXXX"
                      className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold">Email *</label>
                    <input
                      type="email"
                      required
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="staff@poiana.ro"
                      className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Parolă cont *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Minim 6 caractere"
                    className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-3 text-sm focus:outline-none"
                  />
                </div>
                {user.role === 'OWNER' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold">Rol</label>
                      <select
                        value={staffRole}
                        onChange={(e) => setStaffRole(e.target.value as 'STAFF' | 'MANAGER')}
                        className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-2.5 text-sm font-semibold"
                      >
                        <option value="STAFF">Staff (Casă)</option>
                        <option value="MANAGER">Manager</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold">Locație</label>
                      <select
                        value={staffLocationId}
                        onChange={(e) => setStaffLocationId(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#DDE0D5] dark:border-white/15 bg-[#F5F6F2] dark:bg-[#091A11] px-2.5 text-sm font-semibold"
                      >
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-xl bg-[#0D291A] font-extrabold text-[#FDE08D] hover:bg-[#143B26] transition"
                >
                  Creează Cont Angajat
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
