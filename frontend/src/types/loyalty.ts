export type Role = 'GUEST' | 'STAFF' | 'MANAGER' | 'OWNER';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  qrToken: string;
  avatarUrl?: string | null;
  locationId: string | null;
  locationName?: string | null;
}

export interface LocationItem {
  id: string;
  code: 'POIANA_AVRIGULUI' | 'GREEN_GARDEN';
  name: string;
  description?: string | null;
}

export interface TierInfo {
  earnedLast12Months: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD';
  discountPercent: number;
  nextTier: 'SILVER' | 'GOLD' | null;
  pointsToNext: number;
}

export interface PointLotItem {
  id: string;
  sourceType: string;
  originalPoints: number;
  remainingPoints: number;
  earnedAt: string;
  expiresAt: string;
}

export interface LedgerItem {
  id: string;
  eventType: string;
  pointsDelta: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
  location?: { name: string } | null;
}

export interface RewardItem {
  id: string;
  code: string;
  title: string;
  description: string;
  pointsCost: number;
  discountAmount: number | null;
  imageUrl?: string | null;
}

export interface VoucherItem {
  id: string;
  code: string;
  pointsSpent: number;
  status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'INVALIDATED';
  issuedAt: string;
  expiresAt: string;
  usedAt?: string | null;
  invalidatedReason?: string | null;
  reward: RewardItem;
  usedLocation?: { name: string } | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
}

export interface GuestSummaryResponse {
  guest: {
    id: string;
    name: string;
    email: string;
    phone: string;
    qrToken: string;
    debtPoints: number;
  };
  spendableBalance: number;
  tier: TierInfo;
  expiringSoonLots: PointLotItem[];
  activeLots: PointLotItem[];
  ledger: LedgerItem[];
  vouchers: VoucherItem[];
  notifications: NotificationItem[];
}
