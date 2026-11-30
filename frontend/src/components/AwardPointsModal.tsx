import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Coins,
  FileText,
  Lock,
  MapPin,
  Receipt,
  RefreshCw,
  Sparkles,
  TreePine,
  Trees,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { LocationItem } from '../types/loyalty';

export interface ScannedGuest {
  id: string;
  name: string;
  phone: string;
  email: string;
  qrToken: string;
  spendableBalance: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD';
  discountPercent: number;
}

interface AwardPointsModalProps {
  isOpen: boolean;
  guest: ScannedGuest | null;
  locations: LocationItem[];
  defaultLocationId?: string;
  lockedLocationId?: string | null;
  onClose: () => void;
  onScanAnother: () => void;
  onSuccessRefresh?: () => void;
}

export function AwardPointsModal({
  isOpen,
  guest,
  locations,
  defaultLocationId,
  lockedLocationId,
  onClose,
  onScanAnother,
  onSuccessRefresh,
}: AwardPointsModalProps) {
  const isLocationLocked = Boolean(lockedLocationId);
  // Ensure we find Poiana Avrigului and Green Garden
  const poianaLoc = locations.find((l) => l.code === 'POIANA_AVRIGULUI') || locations[0];
  const greenLoc = locations.find((l) => l.code === 'GREEN_GARDEN') || locations[1] || locations[0];

  const [selectedLocId, setSelectedLocId] = useState<string>(
    defaultLocationId || poianaLoc?.id || ''
  );
  const [grossAmount, setGrossAmount] = useState('');
  const [excludedAmount, setExcludedAmount] = useState('0');
  const [serviceType, setServiceType] = useState<'RESTAURANT' | 'ACCOMMODATION' | 'BAR'>('RESTAURANT');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    pointsAwarded: number;
    newBalance: number;
    requiresApproval: boolean;
    receiptRef: string;
    locationName: string;
  } | null>(null);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  // When opened with a guest, reset form and auto-focus amount
  useEffect(() => {
    if (isOpen && guest) {
      setError(null);
      setSuccessData(null);
      setGrossAmount('');
      setExcludedAmount('0');
      setReceiptNumber('');
      setBillNumber('');
      if (lockedLocationId) {
        setSelectedLocId(lockedLocationId);
      } else if (defaultLocationId) {
        setSelectedLocId(defaultLocationId);
      } else if (poianaLoc?.id) {
        setSelectedLocId(poianaLoc.id);
      }
      setTimeout(() => {
        amountInputRef.current?.focus();
      }, 150);
    }
  }, [isOpen, guest, defaultLocationId, lockedLocationId, poianaLoc]);

  if (!isOpen || !guest) return null;

  const currentLoc = locations.find((l) => l.id === selectedLocId) || poianaLoc;
  const numAmount = Number(grossAmount || 0);
  const numExcluded = Number(excludedAmount || 0);
  const eligibleAmount = Math.max(0, numAmount - numExcluded);
  const calculatedPoints = Math.floor(eligibleAmount / 10);

  const cleanBon = receiptNumber.trim();
  const cleanNota = billNumber.trim();
  const hasDocNumber = cleanBon.length > 0 || cleanNota.length > 0;
  const docSummary = cleanBon && cleanNota ? `BF #${cleanBon} · Notă #${cleanNota}` : cleanBon ? `BF #${cleanBon}` : cleanNota ? `Notă #${cleanNota}` : '';

  function addQuickAmount(delta: number) {
    const current = Number(grossAmount || 0);
    setGrossAmount(String(current + delta));
    amountInputRef.current?.focus();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!guest || numAmount <= 0) return;

    if (!hasDocNumber) {
      setError('⚠️ Introdu numărul de bon fiscal SAU numărul notei de plată (angajatul trece doar numărul).');
      receiptInputRef.current?.focus();
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{
        requiresManagerApproval: boolean;
        transaction: { pointsCalculated: number };
        guestBalance: number;
      }>('/api/staff/purchases', {
        method: 'POST',
        body: JSON.stringify({
          guestId: guest.id,
          locationId: selectedLocId,
          serviceType,
          grossAmount: numAmount,
          excludedAmount: numExcluded,
          receiptRef: docSummary,
        }),
      });

      setSuccessData({
        pointsAwarded: res.transaction.pointsCalculated,
        newBalance: res.guestBalance,
        requiresApproval: res.requiresManagerApproval,
        receiptRef: docSummary,
        locationName: currentLoc?.name || 'Locație',
      });

      if (onSuccessRefresh) {
        onSuccessRefresh();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eroare la acordarea punctelor.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-gradient-to-r from-emerald-800 to-emerald-950 p-4 text-white">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-bold">Acordare Puncte Oaspete</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 active:scale-95"
            aria-label="Închide"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[85vh] overflow-y-auto p-5">
          {successData ? (
            /* ============================================================ */
            /* SUCCESS VIEW                                                 */
            /* ============================================================ */
            <div className="space-y-5 text-center py-4">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600">
                <CheckCircle2 className="h-12 w-12" />
              </div>

              <div>
                <h3 className="text-xl font-black text-[var(--color-text)]">
                  {successData.requiresApproval
                    ? 'Tranzacție Trimisă la Aprobare!'
                    : 'Puncte Acordate cu Succes!'}
                </h3>
                <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                  Pentru oaspetele <strong>{guest.name}</strong> la{' '}
                  <strong>{successData.locationName}</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                  Puncte acordate pe bon
                </p>
                <p className="text-4xl font-black text-emerald-600">
                  +{successData.pointsAwarded} pct
                </p>
                <div className="inline-block rounded-md bg-white/80 dark:bg-neutral-800 px-3 py-1 text-xs font-mono font-bold text-neutral-800 dark:text-neutral-200 border border-[var(--color-border)]">
                  Bon fiscal înregistrat: <strong>{successData.receiptRef}</strong>
                </div>
                <div className="flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)] pt-1">
                  <span>Nou sold oaspete:</span>
                  <strong className="text-sm font-bold text-[var(--color-text)]">
                    {successData.newBalance} puncte
                  </strong>
                </div>
              </div>

              <div className="grid gap-2 pt-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onScanAnother}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 active:scale-95 shadow-md"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Scanează alt oaspete</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  Finalizează
                </button>
              </div>
            </div>
          ) : (
            /* ============================================================ */
            /* AWARD FORM                                                   */
            /* ============================================================ */
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Card Oaspete Scanat */}
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white font-black text-lg">
                    {guest.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-extrabold text-sm sm:text-base leading-tight">
                      {guest.name}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">{guest.phone}</p>
                    <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                      {guest.qrToken}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/50 px-2.5 py-0.5 text-xs font-black text-amber-800 dark:text-amber-200 shadow-sm">
                    <Award className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>NIVEL {guest.tier}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[var(--color-text)]">
                    Sold: <strong className="text-emerald-600">{guest.spendableBalance}</strong> pct
                  </p>
                </div>
              </div>

              {/* 1. SELECTARE LOCAȚIE */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                  {isLocationLocked ? (
                    <Lock className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  <span>
                    {isLocationLocked
                      ? 'Locație alocată contului tău:'
                      : 'Selectează Locația pentru Puncte:'}
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  {/* Card 1: Poiana Avrigului */}
                  <button
                    type="button"
                    disabled={isLocationLocked && poianaLoc?.id !== lockedLocationId}
                    onClick={() => {
                      if (!isLocationLocked && poianaLoc) setSelectedLocId(poianaLoc.id);
                    }}
                    className={`relative flex flex-col items-center justify-center rounded-xl border-2 p-3 text-center transition-all ${
                      selectedLocId === poianaLoc?.id
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-md ring-2 ring-emerald-500/20'
                        : isLocationLocked
                        ? 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 text-[var(--color-text-muted)] opacity-40 cursor-not-allowed'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-neutral-300'
                    }`}
                  >
                    <TreePine
                      className={`h-6 w-6 mb-1 ${
                        selectedLocId === poianaLoc?.id ? 'text-emerald-600' : 'text-neutral-400'
                      }`}
                    />
                    <span className="text-xs font-extrabold leading-tight">
                      Pensiunea Poiana Avrigului
                    </span>
                    <span className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                      11 camere + Restaurant
                    </span>
                    {selectedLocId === poianaLoc?.id && (
                      <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px]">
                        ✓
                      </span>
                    )}
                  </button>

                  {/* Card 2: Green Garden */}
                  <button
                    type="button"
                    disabled={isLocationLocked && greenLoc?.id !== lockedLocationId}
                    onClick={() => {
                      if (!isLocationLocked && greenLoc) setSelectedLocId(greenLoc.id);
                    }}
                    className={`relative flex flex-col items-center justify-center rounded-xl border-2 p-3 text-center transition-all ${
                      selectedLocId === greenLoc?.id
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-md ring-2 ring-emerald-500/20'
                        : isLocationLocked
                        ? 'border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 text-[var(--color-text-muted)] opacity-40 cursor-not-allowed'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-neutral-300'
                    }`}
                  >
                    <Trees
                      className={`h-6 w-6 mb-1 ${
                        selectedLocId === greenLoc?.id ? 'text-emerald-600' : 'text-neutral-400'
                      }`}
                    />
                    <span className="text-xs font-extrabold leading-tight">
                      Green Garden Avrig
                    </span>
                    <span className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                      5 camere + Grădină
                    </span>
                    {selectedLocId === greenLoc?.id && (
                      <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px]">
                        ✓
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* 2. SUMĂ BON */}
              <div>
                <label
                  htmlFor="award-amount"
                  className="mb-1 block text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider"
                >
                  Suma totală de pe bon (lei):
                </label>
                <div className="flex items-center rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-surface)] px-4 focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-500/10">
                  <input
                    ref={amountInputRef}
                    id="award-amount"
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    inputMode="decimal"
                    placeholder="0"
                    value={grossAmount}
                    onChange={(e) => setGrossAmount(e.target.value)}
                    className="min-h-[56px] w-full text-center text-3xl font-black tracking-tight text-[var(--color-text)] bg-transparent outline-none border-none p-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="shrink-0 rounded-lg bg-[var(--color-surface-muted)] px-3 py-1.5 text-xs font-black tracking-wider text-[var(--color-text-muted)] border border-[var(--color-border)] select-none">
                    LEI
                  </span>
                </div>

                {/* Butoane rapide de adăugat sumă */}
                <div className="mt-2 flex flex-wrap gap-1.5 justify-center">
                  {[50, 100, 200, 500].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => addQuickAmount(val)}
                      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-1 text-xs font-semibold hover:border-emerald-500 hover:text-emerald-700 active:scale-95"
                    >
                      +{val} lei
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setGrossAmount('')}
                    className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/20 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100"
                  >
                    Șterge
                  </button>
                </div>
              </div>

              {/* 3. CÂMPURI SEPARATE: NUMĂR BON SAU NUMĂR NOTĂ DE PLATĂ */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                    Document Încasare:
                  </span>
                  <span className="text-[10px] font-black tracking-wider uppercase text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-950/60 px-2 py-0.5 rounded-full border border-red-300 dark:border-red-800">
                    * Obligatoriu (minim unul)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Câmp 1 separat: Număr Bon Fiscal */}
                  <div className={`rounded-xl border-2 p-2.5 transition-all ${
                    cleanBon ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                  }`}>
                    <label htmlFor="bon-number-input" className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)] mb-1">
                      <Receipt className="h-4 w-4 text-emerald-600" />
                      <span>Număr Bon Fiscal:</span>
                    </label>
                    <div className="flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden focus-within:border-emerald-600">
                      <span className="shrink-0 bg-[var(--color-surface-muted)] px-2.5 py-1.5 text-xs font-mono font-bold text-[var(--color-text-muted)] border-r border-[var(--color-border)]">
                        BF #
                      </span>
                      <input
                        ref={receiptInputRef}
                        id="bon-number-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="număr bon fiscal"
                        value={receiptNumber}
                        onChange={(e) => setReceiptNumber(e.target.value)}
                        className="min-h-[40px] w-full px-2.5 text-sm font-bold text-[var(--color-text)] bg-transparent outline-none placeholder:font-normal placeholder:text-[var(--color-text-muted)]/50"
                      />
                    </div>
                  </div>

                  {/* Câmp 2 separat: Număr Notă de Plată */}
                  <div className={`rounded-xl border-2 p-2.5 transition-all ${
                    cleanNota ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20' : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                  }`}>
                    <label htmlFor="nota-number-input" className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)] mb-1">
                      <FileText className="h-4 w-4 text-blue-600" />
                      <span>Număr Notă de Plată:</span>
                    </label>
                    <div className="flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden focus-within:border-blue-600">
                      <span className="shrink-0 bg-[var(--color-surface-muted)] px-2.5 py-1.5 text-xs font-mono font-bold text-[var(--color-text-muted)] border-r border-[var(--color-border)]">
                        NOTĂ #
                      </span>
                      <input
                        id="nota-number-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="număr notă de plată"
                        value={billNumber}
                        onChange={(e) => setBillNumber(e.target.value)}
                        className="min-h-[40px] w-full px-2.5 text-sm font-bold text-[var(--color-text)] bg-transparent outline-none placeholder:font-normal placeholder:text-[var(--color-text-muted)]/50"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[var(--color-text-muted)]">
                  💡 Angajatul trece doar cifrele din numărul de bon sau de pe nota de plată.
                </p>
              </div>

              {/* 4. TIP SERVICIU */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                  Serviciu prestat:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setServiceType('RESTAURANT')}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold transition-all ${
                      serviceType === 'RESTAURANT'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    🍽️ Restaurant
                  </button>
                  <button
                    type="button"
                    onClick={() => setServiceType('ACCOMMODATION')}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold transition-all ${
                      serviceType === 'ACCOMMODATION'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    🏡 Cazare
                  </button>
                  <button
                    type="button"
                    onClick={() => setServiceType('BAR')}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold transition-all ${
                      serviceType === 'BAR'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    🍹 Bar / Terasă
                  </button>
                </div>
              </div>

              {/* 5. TAXE EXCLUSE (OPȚIONAL) */}
              <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 p-2.5">
                <label
                  htmlFor="excluded-amount-input"
                  className="text-xs font-semibold text-[var(--color-text-muted)]"
                >
                  Taxă turistică exclusă de la puncte (lei):
                </label>
                <input
                  id="excluded-amount-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={excludedAmount}
                  onChange={(e) => setExcludedAmount(e.target.value)}
                  className="w-24 text-right rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-sm font-bold text-[var(--color-text)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>

              {/* 6. PREVIEW PUNCTE CALCULATE INSTANT */}
              <div className="flex items-center justify-between rounded-xl bg-neutral-100 dark:bg-neutral-900/60 p-3 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  Puncte generate (1 pct / 10 lei):
                </span>
                <span className="text-xl font-black text-emerald-600">
                  +{calculatedPoints} puncte
                </span>
              </div>

              {numAmount > 1000 && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    Suma depășește 1.000 lei și va necesita aprobarea managerului din sistem.
                  </span>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 p-3 text-xs font-bold text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* BUTON MARE VERDE DE CONFIRMARE */}
              <button
                type="submit"
                disabled={submitting || numAmount <= 0 || !hasDocNumber}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-base font-extrabold text-white shadow-lg transition-all hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
              >
                {submitting ? (
                  <span>Se înregistrează...</span>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5 text-amber-300" />
                    <span>
                      Acordă {calculatedPoints} puncte ({docSummary ? docSummary : 'introdu nr. bon sau notă'})
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
