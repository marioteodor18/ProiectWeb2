import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Coins, Phone, QrCode, Search, Sparkles, TicketCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AuthUser, LocationItem } from '../types/loyalty';
import { QrScannerBox } from './QrScannerBox';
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
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-5">
      {/* Location banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div>
          <p className="text-xs text-[var(--color-text-muted)]">Punct de încasare activ</p>
          <p className="font-bold">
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
            className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5">
        <button
          type="button"
          onClick={() => setTab('earn')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 text-xs font-medium sm:text-sm ${
            tab === 'earn'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <Coins className="h-4 w-4" />
          <span>Acordă puncte</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('voucher')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 text-xs font-medium sm:text-sm ${
            tab === 'voucher'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <TicketCheck className="h-4 w-4" />
          <span>Validează voucher</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 text-xs font-medium sm:text-sm ${
            tab === 'activity'
              ? 'bg-[var(--color-brand)] text-[var(--color-brand-fg)]'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Activitate locație</span>
        </button>
      </div>

      {/* TAB 1: Award points */}
      {tab === 'earn' && (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
            <h2 className="mb-3 text-base font-bold">1. Identifică oaspetele</h2>

            {/* Fast Fullscreen Scanner Button (Cerință principală) */}
            <button
              type="button"
              onClick={() => setFullScannerOpen(true)}
              className="flex min-h-[58px] w-full items-center justify-center gap-3 rounded-xl bg-emerald-700 px-6 py-3.5 text-base font-black text-white shadow-lg transition-all hover:bg-emerald-800 active:scale-[0.98] ring-4 ring-emerald-500/20"
            >
              <Camera className="h-6 w-6 text-emerald-200" />
              <span>📷 Scanează Card QR (Ecran Complet cu X)</span>
            </button>

            {/* Demo Feedback (Page 13): Dedicated "Caută după telefon" button directly below QR camera */}
            <button
              type="button"
              onClick={() => {
                phoneInputRef.current?.focus();
              }}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border-2 border-[var(--color-brand)] bg-[var(--color-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--color-brand)] hover:opacity-90"
            >
              <Phone className="h-4 w-4" />
              <span>Caută după telefon (oaspete fără telefon la el)</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runGuestLookup(lookupQuery);
              }}
              className="mt-3 flex gap-2"
            >
              <input
                ref={phoneInputRef}
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Număr de telefon, nume sau cod PW2-G-..."
                className="min-h-[44px] flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-[var(--color-brand)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 text-sm font-medium text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)]"
              >
                <Search className="h-4 w-4" />
                <span>Caută</span>
              </button>
            </form>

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

            {selectedGuest && (
              <div className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3.5 text-sm text-[var(--color-success-text)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-base">{selectedGuest.name}</p>
                    <p className="text-xs">
                      Tel: {selectedGuest.phone} · Sold: <strong>{selectedGuest.spendableBalance} pct</strong>
                    </p>
                    <span className="mt-1 inline-block rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-neutral-900">
                      Nivel {selectedGuest.tier} · {selectedGuest.discountPercent}% reducere
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAwardModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-black text-white shadow-md hover:bg-emerald-800 active:scale-95"
                  >
                    <Coins className="h-4 w-4" />
                    <span>Deschide Acordare Puncte</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {selectedGuest && (
            <form
              onSubmit={handlePurchaseSubmit}
              className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]"
            >
              <h2 className="text-base font-bold">2. Introdu suma de pe bon</h2>

              {purchaseError && (
                <div className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger-text)]">
                  {purchaseError}
                </div>
              )}
              {purchaseResult && (
                <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-xs text-[var(--color-success-text)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{purchaseResult}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="gross-amount">
                    Sumă totală bon (lei)
                  </label>
                  <input
                    id="gross-amount"
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={grossAmount}
                    onChange={(e) => setGrossAmount(e.target.value)}
                    placeholder="ex. 487"
                    className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="excluded-amount">
                    Taxe turistice / tarif special exclus (lei)
                  </label>
                  <input
                    id="excluded-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={excludedAmount}
                    onChange={(e) => setExcludedAmount(e.target.value)}
                    className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="service-type">
                    Serviciu
                  </label>
                  <select
                    id="service-type"
                    value={serviceType}
                    onChange={(e) =>
                      setServiceType(
                        e.target.value as 'ACCOMMODATION' | 'RESTAURANT' | 'BAR' | 'OTHER'
                      )
                    }
                    className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  >
                    <option value="ACCOMMODATION">Cazare (inclusiv online)</option>
                    <option value="RESTAURANT">Restaurant</option>
                    <option value="BAR">Bar / Terasă</option>
                    <option value="OTHER">Alt serviciu</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold" htmlFor="receipt-ref">
                      Nr. bon / notă plată:
                    </label>
                    <span className="text-[10px] font-black text-red-600 bg-red-100 px-1.5 py-0.5 rounded">
                      * Obligatoriu
                    </span>
                  </div>
                  <input
                    id="receipt-ref"
                    type="text"
                    required
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    placeholder="ex. BON-1042 / BF-045"
                    className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] p-3 text-xs">
                <p>
                  Sumă eligibilă: <strong>{eligiblePreview.toFixed(2)} lei</strong> → Calcul automat
                  bază: <strong>{previewPoints} puncte</strong> (1 pct / 10 lei, rotunjire în jos;
                  eventualele campanii 2x se aplică automat).
                </p>
                {eligiblePreview > 1000 && (
                  <p className="mt-1 font-semibold text-[var(--color-warning-text)]">
                    Atenție: suma depășește 1.000 lei și va necesita aprobarea managerului din
                    aplicație.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingPurchase || eligiblePreview <= 0}
                className="min-h-[44px] w-full rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm font-semibold text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
              >
                {submittingPurchase ? 'Se înregistrează...' : 'Confirmă și calculează puncte'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: Voucher Redemption */}
      {tab === 'voucher' && (
        <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-bold">Validare voucher oaspete</h2>

          <QrScannerBox
            label="Scanează codul QR de pe voucher"
            onScan={(code) => {
              setVoucherCode(code);
              handleVoucherRedeem(code);
            }}
          />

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
              placeholder="Cod voucher (ex. PW2-ABCD-1234)"
              className="min-h-[44px] flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm uppercase"
            />
            <button
              type="submit"
              disabled={redeemingVoucher || !voucherCode.trim()}
              className="min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 text-sm font-semibold text-[var(--color-brand-fg)] hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
            >
              {redeemingVoucher ? 'Se verifică...' : 'Validează'}
            </button>
          </form>

          {voucherError && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-3 text-sm font-medium text-[var(--color-danger-text)]"
            >
              {voucherError}
            </div>
          )}

          {voucherResult && (
            <div className="rounded-[var(--radius-sm)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-sm font-medium text-[var(--color-success-text)]">
              {voucherResult}
            </div>
          )}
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

      {/* MODAL SCANNER FULLSCREEN CU X */}
      <FullScreenQrScannerModal
        isOpen={fullScannerOpen}
        onClose={() => setFullScannerOpen(false)}
        onScan={handleFastScan}
      />

      {/* MODAL ACORDARE PUNCTE INSTANT (CU SELECTOR POIANA AVRIGULUI / GREEN GARDEN) */}
      <AwardPointsModal
        isOpen={awardModalOpen}
        guest={selectedGuest}
        locations={locations}
        defaultLocationId={selectedLocationId}
        onClose={() => setAwardModalOpen(false)}
        onScanAnother={() => {
          setAwardModalOpen(false);
          setFullScannerOpen(true);
        }}
        onSuccessRefresh={() => {
          if (selectedGuest) {
            runGuestLookup(selectedGuest.qrToken);
          }
          if (tab === 'activity') {
            loadActivity();
          }
        }}
      />
    </div>
  );
}
