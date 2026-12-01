import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Coins, Phone, QrCode, Search, Sparkles, TicketCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AuthUser, LocationItem } from '../types/loyalty';
import { FullScreenQrScannerModal } from './FullScreenQrScannerModal';
import { AwardPointsModal } from './AwardPointsModal';

interface StaffPOSProps {
  user: AuthUser;
  locations: LocationItem[];
}

interface LookupGuest {
  id: string;
  name: string;
  phone: string;
  email: string;
  qrToken: string;
  spendableBalance: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD';
  discountPercent: number;
}

interface StaffActivityResponse {
  transactions: Array<{
    id: string;
    eligibleAmount: string;
    pointsCalculated: number;
    status: string;
    serviceType: string;
    createdAt: string;
    guest: { name: string; phone: string };
    staff: { name: string };
    location: { name: string };
  }>;
  vouchers: Array<{
    id: string;
    code: string;
    usedAt: string;
    reward: { title: string };
    guest: { name: string };
    usedLocation: { name: string } | null;
  }>;
}

export function StaffPOS({ user, locations }: StaffPOSProps) {
  const [tab, setTab] = useState<'earn' | 'voucher' | 'activity'>('earn');
  const [selectedLocationId, setSelectedLocationId] = useState<string>(
    user.locationId ?? locations[0]?.id ?? ''
  );

  // Guest lookup state
  const [lookupQuery, setLookupQuery] = useState('');
  const [foundGuests, setFoundGuests] = useState<LookupGuest[]>([]);
  const [selectedGuest, setSelectedGuest] = useState<LookupGuest | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  // Fast Fullscreen QR Scanner & Instant Award Modal
  const [fullScannerOpen, setFullScannerOpen] = useState(false);
  const [awardModalOpen, setAwardModalOpen] = useState(false);

  // Purchase form state
  const [grossAmount, setGrossAmount] = useState('');
  const [excludedAmount, setExcludedAmount] = useState('0');
  const [serviceType, setServiceType] = useState<'ACCOMMODATION' | 'RESTAURANT' | 'BAR' | 'OTHER'>(
    'ACCOMMODATION'
  );
  const [receiptRef, setReceiptRef] = useState('');
  const [purchaseResult, setPurchaseResult] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Voucher redemption state
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherScannerOpen, setVoucherScannerOpen] = useState(false);
  const [voucherResult, setVoucherResult] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);

  // Activity state
  const [activity, setActivity] = useState<StaffActivityResponse | null>(null);

  const loadActivity = useCallback(async () => {
    try {
      const qs =
        user.role === 'OWNER' && selectedLocationId ? `?locationId=${selectedLocationId}` : '';
      const res = await apiFetch<StaffActivityResponse>(`/api/staff/activity${qs}`);
      setActivity(res);
    } catch {
      // Ignore transient errors
    }
  }, [user.role, selectedLocationId]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (tab === 'activity') {
      loadActivity();
    }
  }, [tab, loadActivity]);

  async function runGuestLookup(query: string) {
    setLookupError(null);
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setLookupError('Introdu minim 3 caractere (cod QR sau telefon).');
      return;
    }
    try {
      const res = await apiFetch<{ guests: LookupGuest[] }>(
        `/api/staff/guests/lookup?q=${encodeURIComponent(trimmed)}`
      );
      setFoundGuests(res.guests);
      if (res.guests.length === 1) {
        setSelectedGuest(res.guests[0]);
      } else if (res.guests.length === 0) {
        setLookupError('Nu a fost găsit niciun oaspete cu aceste date.');
      }
    } catch (err) {
      setLookupError(err instanceof ApiError ? err.message : 'Eroare la căutare.');
    }
  }

  async function handleFastScan(code: string) {
    setFullScannerOpen(false);
    setLookupError(null);
    try {
      const res = await apiFetch<{ guests: LookupGuest[] }>(
        `/api/staff/guests/lookup?q=${encodeURIComponent(code.trim())}`
      );
      if (res.guests && res.guests.length > 0) {
        setSelectedGuest(res.guests[0]);
        setAwardModalOpen(true);
      } else {
        setLookupError(`Nu a fost găsit oaspete cu codul scanat: "${code}".`);
      }
    } catch (err) {
      setLookupError(err instanceof ApiError ? err.message : 'Eroare la căutarea oaspetelui.');
    }
  }

  async function handlePurchaseSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedGuest) return;
    if (!receiptRef.trim()) {
      setPurchaseError('Numărul de bon fiscal este obligatoriu.');
      return;
    }
    setPurchaseError(null);
    setPurchaseResult(null);
    setSubmittingPurchase(true);

    try {
      const res = await apiFetch<{
        requiresManagerApproval: boolean;
        transaction: { pointsCalculated: number; eligibleAmount: string };
        alertsTriggered: string[];
        guestBalance: number;
      }>('/api/staff/purchases', {
        method: 'POST',
        body: JSON.stringify({
          guestId: selectedGuest.id,
          locationId: user.role === 'OWNER' ? selectedLocationId : undefined,
          serviceType,
          grossAmount: Number(grossAmount),
          excludedAmount: Number(excludedAmount || 0),
          receiptRef: receiptRef.trim() || undefined,
        }),
      });

      if (res.requiresManagerApproval) {
        setPurchaseResult(
          `Suma depășește 1.000 lei — tranzacția (${res.transaction.pointsCalculated} pct) a fost trimisă la aprobarea managerului.`
        );
      } else {
        setPurchaseResult(
          `Succes! S-au acordat ${res.transaction.pointsCalculated} puncte (+ eventuale bonusuri). Nou sold oaspete: ${res.guestBalance} pct.`
        );
      }
      setGrossAmount('');
      setExcludedAmount('0');
      setReceiptRef('');
      await runGuestLookup(selectedGuest.qrToken);
    } catch (err) {
      setPurchaseError(err instanceof ApiError ? err.message : 'Eroare la înregistrare.');
    } finally {
      setSubmittingPurchase(false);
    }
  }

  async function handleVoucherRedeem(codeToUse?: string) {
    const code = (codeToUse ?? voucherCode).trim();
    if (!code) return;
    setVoucherError(null);
    setVoucherResult(null);
    setRedeemingVoucher(true);
    try {
      const res = await apiFetch<{ message: string; guestName: string }>('/api/staff/vouchers/redeem', {
        method: 'POST',
        body: JSON.stringify({
          code,
          locationId: user.role === 'OWNER' ? selectedLocationId : undefined,
        }),
      });
      setVoucherResult(`${res.message} · Oaspete: ${res.guestName}`);
      setVoucherCode('');
    } catch (err) {
      setVoucherError(err instanceof ApiError ? err.message : 'Eroare la validarea voucherului.');
    } finally {
      setRedeemingVoucher(false);
    }
  }

  const eligiblePreview = Math.max(0, Number(grossAmount || 0) - Number(excludedAmount || 0));
  const previewPoints = Math.floor(eligiblePreview / 10);

  return (
    <div className="mx-auto w-full max-w-3xl pb-10">
      {/* TOP FOREST POS HEADER */}
      <div className="relative overflow-hidden rounded-b-[28px] bg-[#0D291A] px-4 pt-3 pb-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#D4AF37]/15 blur-2xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#FDE08D]">
                <QrCode className="h-3 w-3 text-[#EAB308]" />
                CASĂ &amp; SCANARE
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-300/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Tură Activă
              </span>
            </div>
            <p className="text-xs text-emerald-200/75">Punct de încasare activ</p>
            <p className="text-base font-extrabold tracking-tight text-white">
              {user.locationName ??
                locations.find((l) => l.id === selectedLocationId)?.name ??
                'Locație neasignată'}
            </p>
          </div>

          {user.role === 'OWNER' && (
            <select
              aria-label="Selectează locația"
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-white/15 bg-[#091A11] px-3 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#DDE0D5] dark:border-white/10 bg-white dark:bg-[#13261c] p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setTab('earn')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold sm:text-sm transition ${
            tab === 'earn'
              ? 'bg-[#0D291A] text-[#FDE08D] border border-[#D4AF37]/50 shadow-sm'
              : 'text-stone-600 dark:text-emerald-200/75 hover:bg-[#F5F6F2] dark:hover:bg-white/5'
          }`}
        >
          <Coins className="h-4 w-4 shrink-0" />
          <span>Acordă puncte</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('voucher')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold sm:text-sm transition ${
            tab === 'voucher'
              ? 'bg-[#0D291A] text-[#FDE08D] border border-[#D4AF37]/50 shadow-sm'
              : 'text-stone-600 dark:text-emerald-200/75 hover:bg-[#F5F6F2] dark:hover:bg-white/5'
          }`}
        >
          <TicketCheck className="h-4 w-4 shrink-0" />
          <span>Validează voucher</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold sm:text-sm transition ${
            tab === 'activity'
              ? 'bg-[#0D291A] text-[#FDE08D] border border-[#D4AF37]/50 shadow-sm'
              : 'text-stone-600 dark:text-emerald-200/75 hover:bg-[#F5F6F2] dark:hover:bg-white/5'
          }`}
        >
          <QrCode className="h-4 w-4 shrink-0" />
          <span>Activitate</span>
        </button>
      </div>

      {/* TAB 1: Award points */}
      {tab === 'earn' && (
        <div key="pos-earn" className="animate-tab-enter space-y-4">
          {purchaseResult && (
            <div className="flex items-start justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-3 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              <span>✓ {purchaseResult}</span>
              <button
                type="button"
                onClick={() => setPurchaseResult(null)}
                className="shrink-0 text-xs underline opacity-80 hover:opacity-100"
              >
                Închide
              </button>
            </div>
          )}

          {/* Scanner Card Client în stil Forest + Laser Gold */}
          <div className="relative overflow-hidden rounded-3xl border border-[#143B26] bg-[#091A11] p-4 text-white shadow-xl">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#EAB308]">
                <Camera className="h-3.5 w-3.5" />
                <span>1. Identifică oaspetele</span>
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                Scanner QR
              </span>
            </div>

            {/* Laser QR Frame */}
            <button
              type="button"
              onClick={() => {
                setPurchaseResult(null);
                setFullScannerOpen(true);
              }}
              className="group relative flex h-40 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-stone-900 via-[#091A11] to-stone-900 transition hover:border-[#EAB308]/50 active:scale-[0.99]"
            >
              <div
                className="pointer-events-none absolute inset-0 opacity-15"
                style={{
                  backgroundImage: 'radial-gradient(#D4AF37 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                }}
              />
              <div className="relative h-24 w-24">
                <div className="absolute left-0 top-0 h-5 w-5 rounded-tl-lg border-l-4 border-t-4 border-[#EAB308]" />
                <div className="absolute right-0 top-0 h-5 w-5 rounded-tr-lg border-r-4 border-t-4 border-[#EAB308]" />
                <div className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 border-[#EAB308]" />
                <div className="absolute bottom-0 right-0 h-5 w-5 rounded-br-lg border-b-4 border-r-4 border-[#EAB308]" />
                <div className="flex h-full w-full items-center justify-center opacity-35 group-hover:opacity-55 transition">
                  <QrCode className="h-14 w-14 text-[#FDE08D]" />
                </div>
                <div className="scanner-laser absolute left-1 right-1 h-0.5 bg-gradient-to-r from-transparent via-[#EAB308] to-transparent shadow-[0_0_12px_#EAB308]" />
              </div>
              <p className="mt-2 text-[11px] font-medium text-emerald-100/80">
                Apasă aici pentru a deschide camera QR
              </p>
            </button>

            <div className="mt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setPurchaseResult(null);
                  setFullScannerOpen(true);
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#EAB308] px-5 py-3 text-sm font-extrabold text-[#091A11] shadow-lg transition hover:brightness-105 active:scale-[0.98]"
              >
                <Camera className="h-5 w-5" />
                <span>Scanează Card QR</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  phoneInputRef.current?.focus();
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-[#FDE08D] hover:bg-white/15 transition"
              >
                <Phone className="h-4 w-4" />
                <span>Caută după telefon / nume / cod</span>
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runGuestLookup(lookupQuery);
                }}
                className="flex gap-2"
              >
                <input
                  ref={phoneInputRef}
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Telefon, nume sau PW2-G-..."
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#0D291A] px-3 text-sm text-white placeholder:text-emerald-200/45 focus:border-[#EAB308] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#143B26] hover:bg-[#1C5135] border border-white/15 px-4 text-xs font-extrabold text-[#FDE08D] transition"
                >
                  <Search className="h-4 w-4" />
                  <span>Caută</span>
                </button>
              </form>
            </div>

            {lookupError && (
              <p className="mt-2 text-xs text-[var(--color-danger-text)]">{lookupError}</p>
            )}

            {foundGuests.length > 1 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-xs font-medium text-[var(--color-text-muted)]">
                  Verifică numele oaspetelui și selectează:
                </p>
                {foundGuests.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGuest(g)}
                    className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs ${
                      selectedGuest?.id === g.id
                        ? 'border-[var(--color-brand)] bg-[var(--color-accent-soft)]'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    <span className="font-semibold">
                      {g.name} ({g.phone})
                    </span>
                    <span>
                      {g.tier} ({g.discountPercent}% reducere) · {g.spendableBalance} pct
                    </span>
                  </button>
                ))}
              </div>
            )}

            {selectedGuest && !awardModalOpen && (
              <div className="mt-4 rounded-xl border-2 border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-black text-base text-[var(--color-text)]">{selectedGuest.name}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Tel: {selectedGuest.phone} · Sold: <strong className="text-emerald-700 dark:text-emerald-300 font-bold">{selectedGuest.spendableBalance} pct</strong>
                    </p>
                    <span className="mt-1 inline-block rounded-full bg-white dark:bg-neutral-800 border border-[var(--color-border)] px-2.5 py-0.5 text-[11px] font-bold text-neutral-900 dark:text-neutral-100 shadow-sm">
                      Nivel {selectedGuest.tier}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAwardModalOpen(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white shadow-md hover:bg-emerald-800 active:scale-95 transition"
                    >
                      <Coins className="h-4 w-4" />
                      <span>Continuă Acordarea</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedGuest(null)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-semibold text-[var(--color-text-muted)] hover:text-red-600 transition"
                      title="Anulează selecția oaspetelui"
                    >
                      Anulează
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Voucher Redemption */}
      {tab === 'voucher' && (
        <div key="pos-voucher" className="animate-tab-enter space-y-4">
          {voucherError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 p-3 text-xs font-semibold text-red-800 dark:text-red-200"
            >
              {voucherError}
            </div>
          )}

          {voucherResult && (
            <div className="rounded-2xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/60 p-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              ✓ {voucherResult}
            </div>
          )}

          {/* Scanner Voucher QR în stil Forest + Laser Gold */}
          <div className="relative overflow-hidden rounded-3xl border border-[#143B26] bg-[#091A11] p-4 text-white shadow-xl">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#EAB308]">
                <TicketCheck className="h-3.5 w-3.5" />
                <span>Validare voucher oaspete</span>
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                Scanner QR
              </span>
            </div>

            <button
              type="button"
              onClick={() => setVoucherScannerOpen(true)}
              className="group relative flex h-40 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-stone-900 via-[#091A11] to-stone-900 transition hover:border-[#EAB308]/50 active:scale-[0.99]"
            >
              <div
                className="pointer-events-none absolute inset-0 opacity-15"
                style={{
                  backgroundImage: 'radial-gradient(#D4AF37 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                }}
              />
              <div className="relative h-24 w-24">
                <div className="absolute left-0 top-0 h-5 w-5 rounded-tl-lg border-l-4 border-t-4 border-[#EAB308]" />
                <div className="absolute right-0 top-0 h-5 w-5 rounded-tr-lg border-r-4 border-t-4 border-[#EAB308]" />
                <div className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 border-[#EAB308]" />
                <div className="absolute bottom-0 right-0 h-5 w-5 rounded-br-lg border-b-4 border-r-4 border-[#EAB308]" />
                <div className="flex h-full w-full items-center justify-center opacity-35 group-hover:opacity-55 transition">
                  <QrCode className="h-14 w-14 text-[#FDE08D]" />
                </div>
                <div className="scanner-laser absolute left-1 right-1 h-0.5 bg-gradient-to-r from-transparent via-[#EAB308] to-transparent shadow-[0_0_12px_#EAB308]" />
              </div>
              <p className="mt-2 text-[11px] font-medium text-emerald-100/80">
                Apasă aici pentru a scana QR-ul voucherului
              </p>
            </button>

            <div className="mt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => setVoucherScannerOpen(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#EAB308] px-5 py-3 text-sm font-extrabold text-[#091A11] shadow-lg transition hover:brightness-105 active:scale-[0.98]"
              >
                <Camera className="h-5 w-5" />
                <span>Scanează Voucher QR</span>
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVoucherRedeem();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder="Cod voucher manual (ex: PW2-...)"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#0D291A] px-3 text-sm uppercase text-white placeholder:text-emerald-200/45 focus:border-[#EAB308] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={redeemingVoucher || !voucherCode.trim()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#143B26] hover:bg-[#1C5135] border border-white/15 px-4 text-xs font-extrabold text-[#FDE08D] transition disabled:opacity-50"
                >
                  <span>{redeemingVoucher ? 'Se verifică...' : 'Validează'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Location-only Activity */}
      {tab === 'activity' && (
        <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Activitate recentă în această locație</h2>
            <button
              type="button"
              onClick={loadActivity}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs"
            >
              Reîncarcă
            </button>
          </div>
          {!activity ? (
            <p className="text-sm text-[var(--color-text-muted)]">Se încarcă...</p>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <h3 className="mb-2 font-semibold text-[var(--color-text-muted)]">
                  Puncte acordate ({activity.transactions.length})
                </h3>
                <div className="divide-y divide-[var(--color-border)]">
                  {activity.transactions.map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold">
                          {t.guest.name} · {t.eligibleAmount} lei ({t.serviceType})
                        </p>
                        <p className="text-[var(--color-text-muted)]">
                          {new Date(t.createdAt).toLocaleString('ro-RO')} · Angajat: {t.staff.name}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{t.pointsCalculated} pct</p>
                        <p className="text-[11px]">{t.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 font-semibold text-[var(--color-text-muted)]">
                  Vouchere validate aici ({activity.vouchers.length})
                </h3>
                <div className="divide-y divide-[var(--color-border)]">
                  {activity.vouchers.map((v) => (
                    <div key={v.id} className="flex items-center justify-between py-2">
                      <span>
                        <strong>{v.reward.title}</strong> ({v.code}) — {v.guest.name}
                      </span>
                      <span className="text-[var(--color-text-muted)]">
                        {new Date(v.usedAt).toLocaleString('ro-RO')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </div>

      {/* MODAL SCANNER FULLSCREEN CU X */}
      <FullScreenQrScannerModal
        isOpen={fullScannerOpen}
        onClose={() => setFullScannerOpen(false)}
        onScan={handleFastScan}
      />

      {/* MODAL SCANNER VOUCHER FULLSCREEN CU X */}
      <FullScreenQrScannerModal
        isOpen={voucherScannerOpen}
        onClose={() => setVoucherScannerOpen(false)}
        onScan={(code) => {
          setVoucherScannerOpen(false);
          setVoucherCode(code);
          handleVoucherRedeem(code);
        }}
      />

      {/* MODAL ACORDARE PUNCTE INSTANT (CU SELECTOR POIANA AVRIGULUI / GREEN GARDEN) */}
      <AwardPointsModal
        isOpen={awardModalOpen}
        guest={selectedGuest}
        locations={locations}
        defaultLocationId={selectedLocationId}
        lockedLocationId={user.role === 'STAFF' ? user.locationId : null}
        onClose={() => {
          setAwardModalOpen(false);
          setSelectedGuest(null);
        }}
        onScanAnother={() => {
          setAwardModalOpen(false);
          setSelectedGuest(null);
          setFullScannerOpen(true);
        }}
        onSuccessRefresh={(result) => {
          setAwardModalOpen(false);
          setSelectedGuest(null);
          setFoundGuests([]);
          setLookupQuery('');
          if (result) {
            setPurchaseResult(
              result.requiresApproval
                ? `Tranzacție trimisă la aprobare (${result.receiptRef}).`
                : `+${result.pointsAwarded} puncte acordate (${result.receiptRef}). Sold nou: ${result.newBalance} puncte.`
            );
          }
          if (tab === 'activity') {
            loadActivity();
          }
        }}
      />
    </div>
  );
}
